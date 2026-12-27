import { computed, ref, shallowRef, toRaw, watch } from "vue";
import { defineStore } from "pinia";
import { MATERIEL_PATH } from "../../domain/materiel";
import type { SeanceFrontmatter } from "../../domain/schema";
import { dropDoses, staleSteps } from "../../domain/programme-follow";
import { saveNote, saveSeance, saveSeanceDraft, type StudioState } from "./api";
import { PAST_MAX, stepBack, stepForward, type Past } from "./history";
import { ideaSlug, isIdea, openIdea, propositionPath } from "./ideas";
import { programmeForm, programmePath, programmePayload } from "./programme";
import {
  sameSeanceForm,
  seanceForm,
  seancePath,
  seancePayload,
  splitFieldErrors,
  type FieldErrors,
  type SeanceForm,
} from "./seance";
import { useStudioStore } from "./store";
import { COMMENTS_MESSAGE } from "./useNoteEditor";

/** Une séance en cours de modification ; jamais modifiée sur place, chaque geste en rend une neuve. */
export type SeanceDraft = { form: SeanceForm; dehors: boolean };
export type EditOptions = {
  /** Message de 6 s avec « Annuler ». */
  toast?: string;
  /** Durée du message, quand ce n'est pas 6 s. */
  toastMs?: number;
  /** Même clé de suite (frappe dans un champ) : un seul pas d'annulation. */
  merge?: string;
};
/** Doses du plan parties avec une étape : de quoi les rendre si l'étape revient. */
type Loss = {
  form: SeanceForm;
  programme: StudioState["studio"]["programmes"][number];
  /** Versions du programme avant et après : modifié depuis, il n'est pas touché. */
  before: string;
  after: string;
};
export type DeskEntry = {
  slug: string;
  /** Version de la note au moment de l'ouverture ; `null` = pas encore écrite. */
  base: string | null;
  saved: SeanceDraft | null;
  draft: SeanceDraft;
  past: Past<SeanceDraft>[];
  /** Gestes annulés, à refaire ; un nouveau geste les oublie. */
  future: SeanceDraft[];
  losses?: Loss[];
  saving: boolean;
  conflict: boolean;
  error: string | null;
  fields: FieldErrors | null;
  /** Perte des commentaires déjà acceptée : l'enregistrement direct ne la redemande pas. */
  commentsOk?: boolean;
};
export type Toast = {
  text: string;
  slug: string | null;
  undo: boolean;
  /** Geste d'un autre écran : sa clé, et ce que fait « Annuler ». */
  key?: string;
  run?: () => void;
};

export const TOAST_MS = 6000;
/** Pages à enregistrement direct (Plan, Séance) : délai après le dernier geste. */
export const LIVE_SAVE_MS = 600;
export const LIVE_TOAST_MS = 8000;
export type SaveStatus = "saving" | "saved" | "error";

/** Note derrière une clé : la séance, ou la proposition du coach qui la porte. */
const pathOf = (key: string): string =>
  isIdea(key) ? propositionPath(ideaSlug(key)) : seancePath(key);

const sameDraft = (a: SeanceDraft, b: SeanceDraft): boolean =>
  a.dehors === b.dehors && sameSeanceForm(a.form, b.form);

/** « Le programme ne change plus la dose de Pompes et de Squat. » */
export function droppedText(dropped: readonly { label: string }[]): string | null {
  const names = [...new Set(dropped.map((d) => d.label))];
  if (names.length === 0) return null;
  const list =
    names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} et ${names.at(-1)!}`;
  return `Le programme ne change plus la dose de ${list}.`;
}

/** Brouillons des séances : en mémoire, un par note, gardés quand on passe à une autre. */
export const useSeanceDrafts = defineStore("studio-seance-drafts", () => {
  const store = useStudioStore();
  const entries = shallowRef<Record<string, DeskEntry>>({});
  const toast = shallowRef<Toast | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Page Séance ouverte : chaque geste s'écrit seul. L'ancien écran garde « Enregistrer ». */
  const live = ref(false);
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const flights = new Map<string, Promise<boolean>>();
  const stopTimer = (slug: string): void => {
    clearTimeout(timers.get(slug));
    timers.delete(slug);
  };

  const get = (slug: string): DeskEntry | null => entries.value[slug] ?? null;
  const put = (e: DeskEntry): void => {
    entries.value = { ...entries.value, [e.slug]: e };
  };
  const patch = (slug: string, change: Partial<DeskEntry>): void => {
    const e = get(slug);
    if (e) put({ ...e, ...change });
  };
  function forget(slug: string): void {
    stopTimer(slug);
    const { [slug]: _gone, ...rest } = entries.value;
    entries.value = rest;
    if (toast.value?.slug === slug) toast.value = null;
  }

  function show(t: Toast, ms = TOAST_MS): void {
    clearTimeout(timer);
    toast.value = t;
    timer = setTimeout(() => (toast.value = null), ms);
  }
  const notify = (text: string, slug: string | null = null, undoable = false, ms?: number): void =>
    show({ text, slug, undo: undoable }, ms);
  /** Même message pour un geste d'un autre écran ; `key` dit lequel, `run` le défait. */
  const notifyUndo = (text: string, key: string, run: () => void, ms?: number): void =>
    show({ text, slug: null, undo: true, key, run }, ms);
  const dropUndo = (key: string): void => {
    if (toast.value?.key === key) toast.value = null;
  };
  /** « Annuler » du message. */
  function undoToast(): void {
    const t = toast.value;
    if (t?.run) {
      toast.value = null;
      t.run();
    } else if (t?.slug) undo(t.slug);
  }

  /** Séance telle qu'écrite dans l'état ; `null` si absente ou illisible. */
  function read(slug: string): SeanceDraft | null {
    const state = store.state ? toRaw(store.state) : null;
    if (isIdea(slug)) {
      const p = openIdea(state, slug);
      if (p?.kind !== "seance") return null;
      const variant = p.variantOf ? { variantOf: p.variantOf } : {};
      return { form: seanceForm({ ...p.seance, ...variant }, ""), dehors: false };
    }
    const s = state?.studio.seances.find((x) => x.slug === slug);
    if (!state || !s) return null;
    return {
      form: seanceForm(s, s.notes),
      dehors: state.materiel.value?.dehors.includes(slug) ?? false,
    };
  }
  const fresh = (slug: string, draft: SeanceDraft): DeskEntry => ({
    slug,
    base: store.version(pathOf(slug)),
    saved: draft,
    draft,
    past: [],
    future: [],
    saving: false,
    conflict: false,
    error: null,
    fields: null,
  });

  const entryDirty = (e: DeskEntry): boolean => !e.saved || !sameDraft(e.saved, e.draft);
  const allDirty = computed(() =>
    Object.values(entries.value)
      .filter(entryDirty)
      .map((e) => e.slug),
  );
  /** Séances à enregistrer ; une idée retouchée n'est pas une note du studio. */
  const dirty = computed(() => allDirty.value.filter((k) => !isIdea(k)));
  const isDirty = (slug: string): boolean => allDirty.value.includes(slug);

  /** Ouvre une note ; un brouillon en attente est retrouvé tel quel. */
  function open(slug: string): DeskEntry | null {
    const known = get(slug);
    if (known) return known;
    const draft = read(slug);
    if (!draft) return null;
    put(fresh(slug, draft));
    return get(slug);
  }

  /** Nouvelle séance, écrite seulement à l'enregistrement. */
  function create(slug: string, seance: SeanceFrontmatter, body = "", dehors = false): void {
    const draft = { form: seanceForm(seance, body), dehors };
    put({ ...fresh(slug, draft), base: null, saved: null });
  }

  function edit(slug: string, fn: (d: SeanceDraft) => SeanceDraft, o: EditOptions = {}): void {
    const e = open(slug);
    if (!e) return;
    const draft = fn(e.draft);
    if (draft === e.draft) return;
    const last = e.past.at(-1);
    const at = Date.now();
    // En direct, deux gestes éloignés sur le même réglage s'annulent chacun à leur tour.
    const late = isLive(slug) && at - (last?.at ?? 0) >= LIVE_TOAST_MS;
    const merged = o.merge !== undefined && last?.merge === o.merge && !late && !e.future.length;
    const past = merged
      ? [...e.past.slice(0, -1), { ...last!, at }]
      : [...e.past, { draft: e.draft, at, ...(o.merge ? { merge: o.merge } : {}) }].slice(
          -PAST_MAX,
        );
    put({ ...e, draft, past, future: [], error: null, fields: null });
    if (o.toast)
      show({ text: o.toast, slug, undo: true }, isLive(slug) ? LIVE_TOAST_MS : undefined);
    // « Annuler » du message ne doit jamais défaire un geste plus récent que lui.
    else if (toast.value?.slug === slug && toast.value.undo) toast.value = null;
    schedule(slug);
  }
  const editForm = (slug: string, fn: (f: SeanceForm) => SeanceForm, o?: EditOptions): void =>
    edit(
      slug,
      (d) => {
        const form = fn(d.form);
        return form === d.form ? d : { ...d, form };
      },
      o,
    );

  function move(slug: string, step: typeof stepBack<SeanceDraft>): boolean {
    const e = get(slug);
    const next = e && !e.conflict && step(e);
    if (!next) return false;
    put({ ...e, ...next, error: null, fields: null });
    if (toast.value?.slug === slug) toast.value = null;
    schedule(slug);
    return true;
  }
  const undo = (slug: string): boolean => move(slug, stepBack);
  const redo = (slug: string): boolean => move(slug, stepForward);
  const canUndo = (slug: string): boolean => !get(slug)?.conflict && !!get(slug)?.past.length;
  const canRedo = (slug: string): boolean => !get(slug)?.conflict && !!get(slug)?.future.length;

  /** Une idée du coach n'est pas une note du studio : elle ne s'écrit jamais toute seule. */
  const isLive = (slug: string): boolean => live.value && !isIdea(slug);
  /**
   * Étape retirée ou remplacée : l'écriture efface aussi ses doses dans le programme. On attend
   * que le message soit passé ; annulé plus tard, `giveBack` les rend.
   */
  function losesStep(e: DeskEntry): boolean {
    const ids = new Set(e.draft.form.phases.flatMap((p) => p.steps.map((s) => s.id)));
    return !!e.saved?.form.phases.some((p) => p.steps.some((s) => !ids.has(s.id)));
  }
  function schedule(slug: string): void {
    const e = get(slug);
    if (!e || !isLive(slug)) return;
    stopTimer(slug);
    timers.set(
      slug,
      setTimeout(
        () => {
          timers.delete(slug);
          // Une écriture en cours enverra elle-même ce qui a changé depuis.
          if (!flights.has(slug)) void start(slug, false, true);
        },
        losesStep(e) ? LIVE_TOAST_MS : LIVE_SAVE_MS,
      ),
    );
  }

  /** Versions de ce que l'enregistrement peut toucher en plus de la séance. */
  function bases(state: StudioState): Record<string, string> {
    const paths = [
      ...state.studio.programmes.map((p) => `data/programmes/${p.slug}.md`),
      MATERIEL_PATH,
    ];
    return Object.fromEntries(
      paths.flatMap((p) => {
        const v =
          p === MATERIEL_PATH ? (state.materiel.version ?? state.versions[p]) : state.versions[p];
        return v ? [[p, v] as const] : [];
      }),
    );
  }

  async function send(slug: string, e: DeskEntry) {
    const payload = seancePayload(e.draft.form);
    if (isIdea(slug)) {
      const { variantOf, ...seance } = payload.data;
      const res = await saveSeanceDraft(ideaSlug(slug), {
        base: e.base ?? "",
        seance,
        ...(variantOf ? { variantOf } : {}),
      });
      return res.ok ? { ok: true as const, data: { state: res.data, dropped: [] } } : res;
    }
    const wasOut = e.saved?.dehors ?? false;
    return saveSeance(slug, {
      base: e.base,
      ...payload,
      ...(e.draft.dehors !== wasOut ? { dehors: e.draft.dehors } : {}),
      bases: bases(toRaw(store.state!)),
    });
  }

  /** Commentaires refusés : les gestes pas encore écrits sont défaits. */
  function backToSaved(slug: string): void {
    const e = get(slug);
    if (!e?.saved) return;
    const at = e.past.findLastIndex((p) => p.draft === e.saved);
    put({
      ...e,
      draft: e.saved,
      past: e.past.slice(0, Math.max(at, 0)),
      future: [],
      error: null,
      fields: null,
    });
    if (toast.value?.slug === slug) toast.value = null;
  }

  /** `force` : réécrit même sans changement (une idée dont la note porte des erreurs corrigées ailleurs). */
  const save = (slug: string, force = false): Promise<boolean> => start(slug, force, isLive(slug));

  function start(slug: string, force: boolean, auto: boolean): Promise<boolean> {
    if (flights.has(slug)) return auto ? flush(slug) : Promise.resolve(false);
    stopTimer(slug);
    const next = write(slug, force, auto).finally(() => flights.delete(slug));
    flights.set(slug, next);
    return next;
  }

  /** Écrit ce qui attend, sans délai ; vrai si tout est écrit. */
  async function flush(slug: string): Promise<boolean> {
    await flights.get(slug);
    const e = get(slug);
    if (!e || !entryDirty(e)) {
      stopTimer(slug);
      return !e?.conflict;
    }
    return save(slug);
  }
  /** Fermeture de l'onglet : pas de question possible, ce qui en demande une attend. */
  function flushQuietly(): void {
    if (!live.value) return;
    for (const slug of dirty.value) {
      const e = get(slug)!;
      const asks = e.base !== null && store.state?.comments[pathOf(slug)] && !e.commentsOk;
      // Sans attendre : l'onglet peut se fermer juste après.
      if (!asks) void (flights.has(slug) ? flush(slug) : start(slug, false, true));
    }
  }
  const status = (slug: string): SaveStatus => {
    const e = get(slug);
    if (e?.conflict || e?.error) return "error";
    return e && (e.saving || isDirty(slug)) ? "saving" : "saved";
  };

  /** Programmes dont cette écriture vient de retirer des doses ; un autre changement n'en est pas une. */
  function lossesOf(
    slug: string,
    form: SeanceForm | undefined,
    sent: SeanceForm,
    was: StudioState,
    now: StudioState,
  ): Loss[] {
    const stale = form ? staleSteps(form, sent) : [];
    if (!form || stale.length === 0) return [];
    return was.studio.programmes.flatMap((programme) => {
      const path = programmePath(programme.slug);
      const after = now.versions[path];
      return after && dropDoses(programme, slug, stale)
        ? [{ form, programme, before: was.versions[path] ?? "", after }]
        : [];
    });
  }
  /** Étapes revenues : leurs doses reviennent dans le plan, sauf s'il a changé depuis. */
  async function giveBack(slug: string, form: SeanceForm): Promise<void> {
    let text: string | null = null;
    for (;;) {
      const losses = get(slug)?.losses ?? [];
      const i = losses.findLastIndex((l) => staleSteps(l.form, form).length === 0);
      const loss = losses[i];
      if (!loss) break;
      const path = programmePath(loss.programme.slug);
      const kept = store.version(path) === loss.after && !store.state?.comments[path];
      const { data, body } = programmePayload(programmeForm(loss.programme, loss.programme.notes));
      const res = kept
        ? await saveNote({
            kind: "programme",
            slug: loss.programme.slug,
            base: loss.after,
            data,
            body,
          })
        : null;
      const version = res?.ok ? res.data.versions[path] : undefined;
      patch(slug, {
        losses: (get(slug)?.losses ?? [])
          .filter((l) => l !== loss)
          // Le plan est revenu au texte d'avant : la perte d'avant peut se rendre à son tour.
          .map((l) => (version && l.after === loss.before ? { ...l, after: version } : l)),
      });
      if (res?.ok) store.apply(res.data);
      text = res?.ok
        ? (text ?? "Les doses du plan sont revenues aussi.")
        : "Le plan a changé depuis : ses doses pour cette séance sont à revoir dans Plan.";
    }
    if (text) notify(text);
  }

  /** `auto` : l'historique et « Annuler » survivent à l'écriture. `again` : second essai. */
  async function write(
    slug: string,
    force: boolean,
    auto: boolean,
    again = false,
  ): Promise<boolean> {
    const e = get(slug);
    if (!e || !store.state || e.saving || e.conflict) return false;
    if (!entryDirty(e) && !force) return true;
    if (e.base !== null && store.state.comments[pathOf(slug)] && !(auto && e.commentsOk)) {
      if (!window.confirm(COMMENTS_MESSAGE)) {
        if (auto) backToSaved(slug);
        return false;
      }
      if (auto) patch(slug, { commentsOk: true });
    }
    const sent = e.draft;
    const steps = e.past.length;
    patch(slug, { saving: true, error: null, fields: null });
    const res = await send(slug, e);
    const now = get(slug);
    if (!now) {
      if (res.ok) store.apply(res.data.state);
      return res.ok;
    }
    if (!res.ok) {
      const elsewhere = res.status === 409 && !!res.path && res.path !== pathOf(slug);
      const retry = elsewhere && auto && !again;
      patch(slug, {
        saving: false,
        conflict: res.status === 409 && !elsewhere,
        error: retry
          ? null
          : elsewhere
            ? "Une autre note a changé entre-temps. Enregistre de nouveau."
            : res.status === 409
              ? null
              : [res.error, ...(res.errors ?? [])].join(" · "),
        fields: res.fields ? splitFieldErrors(res.fields, sent.form.phases) : null,
      });
      if (elsewhere) await store.load();
      return retry ? write(slug, force, auto, true) : false;
    }
    const lost = res.data.dropped.length
      ? lossesOf(slug, e.saved?.form, sent.form, toRaw(store.state), res.data.state)
      : [];
    // Saisi pendant l'enregistrement : reste en attente, avec son propre historique.
    put({
      ...now,
      base: res.data.state.versions[pathOf(slug)] ?? null,
      saved: sent,
      past: auto ? now.past : now.draft === sent ? [] : now.past.slice(steps),
      future: auto ? now.future : [],
      losses: auto ? [...(now.losses ?? []), ...lost] : [],
      saving: false,
      conflict: false,
      error: null,
      fields: null,
    });
    store.apply(res.data.state);
    if (!auto && toast.value?.slug === slug) toast.value = null;
    const text = droppedText(res.data.dropped);
    if (text) notify(text);
    if (auto) await giveBack(slug, sent.form);
    const after = get(slug);
    // Un geste fait pendant l'écriture : son délai est passé, il part maintenant.
    if (auto && after && entryDirty(after) && !timers.has(slug)) return write(slug, false, true);
    return true;
  }

  async function saveAll(): Promise<boolean> {
    for (const slug of [...dirty.value]) if (!(await save(slug))) return false;
    return true;
  }

  /** Conflit : la note écrite l'emporte, le brouillon est abandonné. */
  async function reload(slug: string): Promise<void> {
    stopTimer(slug);
    await store.load();
    const draft = read(slug);
    if (draft) put(fresh(slug, draft));
    else forget(slug);
  }
  /** Conflit : le brouillon l'emporte, posé sur la version actuelle de la note. */
  async function keepMine(slug: string): Promise<void> {
    await store.load();
    patch(slug, {
      base: store.version(pathOf(slug)),
      saved: read(slug),
      conflict: false,
      error: null,
      commentsOk: false,
    });
    schedule(slug);
  }

  // Note changée ailleurs : sans brouillon elle se relit seule, avec un brouillon c'est un conflit.
  watch(
    () => store.state,
    () => {
      for (const e of Object.values(entries.value)) {
        if (e.saving || e.base === null) continue;
        const version = store.version(pathOf(e.slug));
        const draft = read(e.slug);
        if (entryDirty(e)) {
          if (version !== e.base) patch(e.slug, { conflict: true });
        } else if (!draft) forget(e.slug);
        else if (version !== e.base || draft.dehors !== e.draft.dehors) put(fresh(e.slug, draft));
      }
    },
    { flush: "sync" },
  );

  return {
    live,
    flush,
    flushQuietly,
    status,
    entries,
    toast,
    dirty,
    allDirty,
    isDirty,
    get,
    open,
    create,
    edit,
    editForm,
    undo,
    redo,
    canUndo,
    canRedo,
    save,
    saveAll,
    reload,
    keepMine,
    forget,
    notify,
    notifyUndo,
    dropUndo,
    undoToast,
  };
});
