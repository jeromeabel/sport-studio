import { computed, getCurrentScope, onScopeDispose, ref, shallowRef, watch, type Ref } from "vue";
import { answerTest as answerTestOf } from "../../domain/bilan";
import {
  createPlayer,
  isAtEnd,
  reducePlayer,
  remainingSeconds,
  type PlanStep,
  type PlayerEvent,
  type PlayerState,
} from "../../domain/player";
import type { Sides } from "../../domain/journal";
import type { SessionRow, SportDb } from "../db";
import { useAppStore } from "../stores/app";

/** Au-delà, un retour après absence met le lecteur en pause là où on l'a quitté. */
export const ABSENCE_LIMIT_MS = 120_000;
/** « Passer » le dernier exercice : la fin attend ce délai, le temps d'« Annuler ». */
export const SKIP_END_GRACE_MS = 5_000;
const LOOP_MS = 250;
const HEARTBEAT_MS = 5_000;

/** Événement du lecteur sans horodatage : l'horloge ajoute `now`. */
export type PlayerInput = PlayerEvent extends infer E
  ? E extends unknown
    ? Omit<E, "now">
    : never
  : never;

export type SessionStart = {
  seance: string;
  plan: PlanStep[];
  date: string;
  week: number | null;
  programme?: string;
  replaces?: string;
  depart?: true;
};

const running = (s: PlayerState): boolean =>
  s.pausedAt === null && s.timer !== null && "endsAt" in s.timer;

/** Instantané sans proxy ni référence partagée : le plan ne bouge plus jusqu'à la fin. */
const snapshot = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/**
 * Séance en cours : la base (`db.session`) et `useAppStore().session` suivent chaque changement.
 * Le domaine reste pur ; ici vivent l'horloge, la boucle, la persistance et la règle d'absence.
 */
export function useSessionPlayer(db: SportDb, now: () => number = Date.now) {
  const store = useAppStore();
  const session = shallowRef<SessionRow | null>(null);
  const nowMs = ref(now());
  /** Dernier « Passer » : reste jusqu'à l'action suivante (bandeau « Passé : … · Annuler »). */
  const lastSkip = ref<{ step: number; label: string } | null>(null);
  /** Nombre de segments minutés finis par le temps (signal de fin de segment). */
  const segmentEnds = ref(0);

  /** État d'avant le dernier « Passer », rétabli par `undoSkip`. */
  let beforeSkip: { state: PlayerState; at: number } | null = null;
  let loop: ReturnType<typeof setInterval> | null = null;
  let lastWrite = 0;
  /** Portée close (écran démonté) : plus aucune boucle ne démarre, rien ne l'arrêterait. */
  let disposed = false;
  let writes: Promise<unknown> = Promise.resolve();

  const remaining = computed<number | null>(() =>
    session.value ? remainingSeconds(session.value.state, nowMs.value) : null,
  );
  const countdown = computed<3 | 2 | 1 | null>(() => {
    const s = session.value?.state;
    const r = remaining.value;
    return s && running(s) && r !== null && r >= 1 && r <= 3 ? (r as 3 | 2 | 1) : null;
  });

  /** Écrit la ligne (dans l'ordre des appels) et la reflète dans le store. */
  function persist(row: SessionRow): Promise<unknown> {
    session.value = row;
    store.session = row;
    lastWrite = row.lastSeenAt;
    writes = writes.then(() => db.session.put(row)).catch(() => undefined);
    return writes;
  }

  function commit(state: PlayerState, at: number): Promise<unknown> {
    const row = session.value;
    if (!row) return Promise.resolve();
    nowMs.value = at;
    return persist({ ...row, state, lastSeenAt: at });
  }

  function clearSkip(): void {
    beforeSkip = null;
    lastSkip.value = null;
  }

  const tickOf = (plan: PlanStep[], s: PlayerState, at: number) =>
    reducePlayer(plan, s, { type: "tick", now: at });

  /** Boucle : rattrape le temps, compte les fins de segment, bat le cœur (`lastSeenAt`). */
  function step(): void {
    const row = session.value;
    const at = now();
    nowMs.value = at;
    if (!row) return;
    const next = tickOf(row.plan, row.state, at);
    if (next !== row.state) {
      segmentEnds.value++;
      void commit(next, at);
    } else if (at - lastWrite >= HEARTBEAT_MS) {
      void commit(row.state, at);
    }
  }

  function startLoop(): void {
    if (loop === null && !disposed) loop = setInterval(step, LOOP_MS);
  }
  function stopLoop(): void {
    if (loop !== null) clearInterval(loop);
    loop = null;
  }

  /**
   * Retour après absence : courte → simple rattrapage ; longue → rattrapage jusqu'au départ puis
   * pause datée de ce départ (le temps d'absence ne compte pas, rien ne finit tout seul).
   */
  function catchUp(row: SessionRow, at: number): PlayerState {
    const s = row.state;
    if (s.finished) return s;
    if (at - row.lastSeenAt <= ABSENCE_LIMIT_MS) return tickOf(row.plan, s, at);
    const left = tickOf(row.plan, s, row.lastSeenAt);
    if (left.pausedAt !== null || isAtEnd(row.plan, left)) return left;
    return reducePlayer(row.plan, left, { type: "pause", now: row.lastSeenAt });
  }

  async function start(a: SessionStart): Promise<void> {
    clearSkip();
    const at = now();
    const plan = snapshot(a.plan);
    nowMs.value = at;
    await persist({
      id: "current",
      seance: a.seance,
      date: a.date,
      week: a.week,
      ...(a.programme !== undefined ? { programme: a.programme } : {}),
      ...(a.replaces !== undefined ? { replaces: a.replaces } : {}),
      ...(a.depart ? { depart: true as const } : {}),
      plan,
      state: createPlayer(plan, at),
      lastSeenAt: at,
    });
    startLoop();
  }

  /** `tick(now)` d'abord : un événement tardif ne tombe jamais sur un segment périmé. */
  async function send(e: PlayerInput): Promise<void> {
    const row = session.value;
    if (!row) return;
    const at = now();
    const ticked = tickOf(row.plan, row.state, at);
    if (ticked !== row.state) segmentEnds.value++;
    const next =
      e.type === "tick" ? ticked : reducePlayer(row.plan, ticked, { ...e, now: at } as PlayerEvent);
    if (e.type !== "tick") clearSkip();
    // Un exercice déjà fait reste fait : pas de « Passé ».
    if (e.type === "skip" && next !== ticked && next.skipped[ticked.stepIndex]) {
      const i = ticked.stepIndex;
      beforeSkip = { state: ticked, at };
      lastSkip.value = { step: i, label: row.plan[i]?.step.label ?? "" };
    }
    if (next !== row.state) await commit(next, at);
  }

  /** Rétablit l'état d'avant le dernier « Passer », minuteur recalé sur son reste d'alors. */
  async function undoSkip(): Promise<void> {
    const saved = beforeSkip;
    clearSkip();
    if (!saved || !session.value) return;
    const at = now();
    const t = saved.state.timer;
    const timer = t && "endsAt" in t ? { endsAt: at + (t.endsAt - saved.at) } : t;
    await commit({ ...saved.state, timer }, at);
  }

  /**
   * « Valider » (valeur) ou « Passer » (`null`) sur l'étape de test en cours : état du lecteur et
   * relevé écrits dans une même transaction, puis journal relu. Pas de bandeau « Annuler » :
   * « Précédent » suffit.
   */
  async function answerTest(value: number | null, amount?: number, sides?: Sides): Promise<void> {
    const row = session.value;
    if (!row) return;
    const at = now();
    const ticked = tickOf(row.plan, row.state, at);
    if (ticked !== row.state) segmentEnds.value++;
    const step = row.plan[ticked.stepIndex];
    if (!step?.repere) return;
    clearSkip();
    const { event, write } = answerTestOf({
      step,
      state: ticked,
      entries: store.journal,
      date: row.date,
      value,
      ...(amount !== undefined && { amount }),
      ...(sides && { sides }),
      ...(row.depart && { depart: true }),
      now: at,
    });
    // Instantané : `before` vient du journal du store (proxy réactif), IndexedDB ne le clone pas.
    const state = snapshot(reducePlayer(row.plan, ticked, event));
    const next = { ...row, state, lastSeenAt: at };
    const entry = write && snapshot(write);
    session.value = next;
    store.session = next;
    lastWrite = at;
    nowMs.value = at;
    const attempt = writes.then(() =>
      db.transaction("rw", db.session, db.journal, async () => {
        await db.session.put(next);
        if (entry) await db.journal.put(entry);
      }),
    );
    writes = attempt.then(
      () => undefined,
      () => undefined,
    );
    try {
      await attempt;
    } catch (error) {
      // Rien n'est écrit : on reste sur l'étape, « Valider » réessaie ; l'appelant le signale.
      session.value = row;
      store.session = row;
      throw error;
    }
    if (entry) await store.refreshJournal(db);
  }

  /** Plan et état remplacés d'un bloc (ajustement en cours d'étape). */
  async function replace(plan: PlanStep[], state: PlayerState): Promise<void> {
    const row = session.value;
    if (!row) return;
    clearSkip();
    const at = now();
    nowMs.value = at;
    await persist({ ...row, plan: snapshot(plan), state, lastSeenAt: at });
  }

  async function resume(): Promise<boolean> {
    const row = (await db.session.get("current")) ?? null;
    if (!row) {
      session.value = null;
      store.session = null;
      return false;
    }
    const at = now();
    session.value = row;
    nowMs.value = at;
    await persist({ ...row, state: catchUp(row, at), lastSeenAt: at });
    startLoop();
    return true;
  }

  /**
   * Quitter l'écran : un minuteur qui tourne ou un segment manuel (sans minuteur) se met en
   * pause ; en pause déjà ou à la fin, on note l'heure. L'écran verrouillé (`onHidden`) ne
   * met rien en pause.
   */
  async function leave(): Promise<void> {
    const row = session.value;
    if (!row) return;
    const { state } = row;
    const manual = state.timer === null && state.pausedAt === null && !isAtEnd(row.plan, state);
    if (running(state) || manual) await send({ type: "pause" });
    else await commit(state, now());
  }

  async function discard(): Promise<void> {
    stopLoop();
    clearSkip();
    session.value = null;
    await writes;
    await store.discard(db);
  }

  function onHidden(): void {
    stopLoop();
    const row = session.value;
    if (row) void commit(row.state, now());
  }

  function onVisible(): void {
    const row = session.value;
    if (!row) return;
    const at = now();
    void commit(catchUp(row, at), at);
    startLoop();
  }

  const onVisibility = () => (document.visibilityState === "hidden" ? onHidden() : onVisible());

  // Séance réglée par le store (jour passé, fin trouvée au chargement) : le lecteur la lâche
  // aussitôt, sinon sa boucle la réécrirait en base.
  watch(
    () => store.session,
    (s) => {
      if (s === null && session.value) {
        stopLoop();
        clearSkip();
        session.value = null;
      }
    },
    { flush: "sync" },
  );

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onHidden);
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true;
      stopLoop();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("pagehide", onHidden);
      }
    });
  }

  return {
    session: session as Readonly<Ref<SessionRow | null>>,
    remaining,
    countdown,
    lastSkip,
    segmentEnds,
    start,
    send,
    answerTest,
    undoSkip,
    replace,
    resume,
    leave,
    discard,
  };
}
