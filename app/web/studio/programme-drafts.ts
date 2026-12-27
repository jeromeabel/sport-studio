import { PAST_MAX, stepBack, stepForward, type Past } from "./history";
import { computed, ref, shallowRef, toRaw, watch } from "vue";
import { defineStore } from "pinia";
import type { Day, DayItem, DayPlan, ProgrammeFrontmatter } from "../../domain/schema";
import { fromWeekType, setException, setTypeDay, toWeekType } from "../../domain/week-type";
import type { WeekType } from "../../domain/week-type";
import { principalItem } from "../../domain/week";
import { deleteNote, saveNote, saveProgrammeDraft } from "./api";
import {
  ideaSlug,
  isIdea,
  openIdea,
  proposedProgramme,
  propositionPath,
  suiteFrom,
  suiteOf,
  withCited,
} from "./ideas";
import {
  programmeForm,
  programmeFrontmatter,
  programmePath,
  programmePayload,
  sameProgrammeForm,
  splitProgrammeErrors,
  studioClock,
  type ProgrammeForm,
} from "./programme";
import {
  LIVE_SAVE_MS,
  LIVE_TOAST_MS,
  useSeanceDrafts,
  type EditOptions,
  type SaveStatus,
} from "./seance-drafts";
import { useStudioStore } from "./store";
import { COMMENTS_MESSAGE } from "./useNoteEditor";

/** Un programme en cours de modification : une semaine type, sa durée et ce qui en diffère. */
export type ProgrammeDraft = Pick<ProgrammeForm, "name" | "start" | "goal" | "rules" | "body"> & {
  cles?: string[];
  objectifs?: ProgrammeForm["objectifs"];
  voulu?: string[];
  plan: WeekType;
};
export type ProgrammeEntry = {
  slug: string;
  /** Version de la note à l'ouverture ; `null` = pas encore écrite. */
  base: string | null;
  saved: ProgrammeDraft | null;
  draft: ProgrammeDraft;
  past: Past<ProgrammeDraft>[];
  /** Gestes annulés, à refaire ; un nouveau geste les oublie. */
  future: ProgrammeDraft[];
  saving: boolean;
  conflict: boolean;
  error: string | null;
  /** Page Plan : perte des commentaires de la note déjà acceptée, on ne la redemande pas. */
  commentsOk?: boolean;
};

export function programmeDraft(p: ProgrammeFrontmatter, body: string): ProgrammeDraft {
  const f = programmeForm(p, body);
  return {
    name: f.name,
    start: f.start,
    goal: f.goal,
    rules: f.rules,
    ...(f.cles && { cles: f.cles }),
    ...(f.objectifs && { objectifs: f.objectifs }),
    ...(f.voulu && { voulu: f.voulu }),
    body,
    plan: toWeekType({ ...p, blocks: f.blocks, tests: f.tests }),
  };
}

/** Le même programme, en blocs : la forme de la note. */
export function draftForm(d: ProgrammeDraft): ProgrammeForm {
  const { blocks, tests } = fromWeekType(d.plan);
  return {
    name: d.name,
    start: d.start,
    goal: d.goal,
    // Une ligne laissée vide n'est ni une règle, ni un changement.
    rules: d.rules
      .map((r) => ({ title: r.title.trim(), items: r.items.filter((i) => i.trim() !== "") }))
      .filter((r) => r.title || r.items.length > 0),
    blocks,
    ...(tests && { tests }),
    ...(d.cles && { cles: d.cles }),
    ...(d.objectifs && { objectifs: d.objectifs }),
    ...(d.voulu && { voulu: d.voulu }),
    body: d.body,
  };
}

/** Note derrière une clé : le programme, ou la proposition du coach qui le porte. */
const pathOf = (key: string): string =>
  isIdea(key) ? propositionPath(ideaSlug(key)) : programmePath(key);

const sameDraft = (a: ProgrammeDraft, b: ProgrammeDraft): boolean =>
  a === b || sameProgrammeForm(draftForm(a), draftForm(b));

/** Pose un élément sur un jour : à la place du principal (`main`), ou « en plus ». */
export function placeItem(plan: DayPlan | undefined, item: DayItem, main: boolean): DayPlan {
  const all = plan?.items ?? [];
  // Une séance n'est pas deux fois le même jour : « en plus » puis principale, elle change de place.
  const again = "seance" in item && all.find((i) => "seance" in i && i.seance === item.seance);
  if (again && !main) return plan!;
  const items =
    again && principalItem({ items: all }) !== again ? all.filter((i) => i !== again) : all;
  const key = principalItem({ items });
  if (!main) {
    const { main: _main, ...extra } = item;
    return { ...plan, items: [...items, extra] };
  }
  const next: DayItem = { ...item, main: true };
  return {
    ...plan,
    items: key ? items.map((i) => (i === key ? next : i)) : [next, ...items],
  };
}

/** Brouillons des programmes, en mémoire, sur le modèle de ceux des séances. */
export const useProgrammeDrafts = defineStore("studio-programme-drafts", () => {
  const store = useStudioStore();
  const messages = useSeanceDrafts();
  const entries = shallowRef<Record<string, ProgrammeEntry>>({});
  /** Programme au centre. */
  const slug = ref<string | null>(null);
  /** Semaine montrée ; `null` = la semaine type. */
  const week = ref<number | null>(null);
  /** « Nouveau programme » ouvert ; `from` = programme dont on prépare la suite. */
  const creating = ref<{ from: string | null } | null>(null);
  /** Élément tenu : choisi à droite ou tiré, en attente d'un jour. */
  const held = shallowRef<DayItem | null>(null);
  /** Page Plan : chaque geste s'écrit tout de suite, « Annuler » écrit aussi. */
  const live = ref(false);
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const flights = new Map<string, Promise<boolean>>();

  const get = (s: string): ProgrammeEntry | null => entries.value[s] ?? null;
  const put = (e: ProgrammeEntry): void => {
    entries.value = { ...entries.value, [e.slug]: e };
  };
  const patch = (s: string, change: Partial<ProgrammeEntry>): void => {
    const e = get(s);
    if (e) put({ ...e, ...change });
  };
  function stopTimer(s: string): void {
    clearTimeout(timers.get(s));
    timers.delete(s);
  }
  function forget(s: string): void {
    stopTimer(s);
    const { [s]: _gone, ...rest } = entries.value;
    entries.value = rest;
    messages.dropUndo(`programme:${s}`);
  }

  const entry = computed(() => (slug.value ? get(slug.value) : null));

  function read(s: string): ProgrammeDraft | null {
    if (isIdea(s)) {
      const state = store.state ? toRaw(store.state) : null;
      const p = openIdea(state, s);
      if (!state || p?.kind !== "programme") return null;
      const r = proposedProgramme(p, state.studio, studioClock.today());
      return r.ok ? programmeDraft(r.programme, "") : null;
    }
    const p = store.state ? toRaw(store.state).studio.programmes.find((x) => x.slug === s) : null;
    return p ? programmeDraft(p, p.notes) : null;
  }
  /** Ce qui est à l'écran ou dans la note, sans rien ouvrir. */
  const peek = (s: string): ProgrammeDraft | null => get(s)?.draft ?? read(s);
  const fresh = (s: string, draft: ProgrammeDraft): ProgrammeEntry => ({
    slug: s,
    base: store.version(pathOf(s)),
    saved: draft,
    draft,
    past: [],
    future: [],
    saving: false,
    conflict: false,
    error: null,
  });
  const entryDirty = (e: ProgrammeEntry): boolean => !e.saved || !sameDraft(e.saved, e.draft);
  const allDirty = computed(() =>
    Object.values(entries.value)
      .filter(entryDirty)
      .map((e) => e.slug),
  );
  /** Programmes à enregistrer ; une idée retouchée n'est pas une note du studio. */
  const dirty = computed(() => allDirty.value.filter((k) => !isIdea(k)));
  const isDirty = (s: string): boolean => allDirty.value.includes(s);

  /** Idée au centre, si c'en est une ; `fromWeek` = première semaine qu'une suite écrit. */
  const idea = computed(() => {
    const state = store.state ? toRaw(store.state) : null;
    const p = slug.value && isIdea(slug.value) ? openIdea(state, slug.value) : null;
    if (!state || p?.kind !== "programme") return null;
    return {
      proposition: p,
      suite: !p.complet,
      fromWeek: p.complet ? 1 : suiteFrom(p, state.studio, studioClock.today()),
    };
  });
  /** Le studio vu par le programme au centre : avec les séances que l'idée apporte. */
  const studio = computed(() => {
    const state = store.state ? toRaw(store.state) : null;
    if (!state) return null;
    return idea.value
      ? withCited(idea.value.proposition, state.propositions, state.studio)
      : state.studio;
  });

  function open(s: string | null): ProgrammeEntry | null {
    if (slug.value !== s) {
      week.value = null;
      held.value = null;
    }
    slug.value = s;
    if (!s) return null;
    if (!get(s)) {
      const draft = read(s);
      if (draft) put(fresh(s, draft));
    }
    return get(s);
  }

  /** Nouveau programme, écrit seulement à l'enregistrement. */
  function create(s: string, p: ProgrammeFrontmatter, body = ""): void {
    put({ ...fresh(s, programmeDraft(p, body)), base: null, saved: null });
  }

  function edit(fn: (d: ProgrammeDraft) => ProgrammeDraft, o: EditOptions = {}): void {
    const e = entry.value;
    if (!e) return;
    const draft = fn(e.draft);
    if (draft === e.draft) return;
    const last = e.past.at(-1);
    const at = Date.now();
    // Deux gestes éloignés sur le même réglage s'annulent chacun à leur tour.
    const merged =
      last?.at !== undefined &&
      last.merge === o.merge &&
      at - last.at < LIVE_TOAST_MS &&
      !e.future.length;
    const past = merged
      ? [...e.past.slice(0, -1), { ...last, at }]
      : [...e.past, { draft: e.draft, ...(o.merge ? { merge: o.merge, at } : {}) }].slice(
          -PAST_MAX,
        );
    put({ ...e, draft, past, future: [], error: null });
    if (week.value !== null && week.value > draft.plan.weeks) week.value = null;
    messages.dropUndo(`programme:${e.slug}`);
    if (o.toast)
      messages.notifyUndo(
        o.toast,
        `programme:${e.slug}`,
        () => undo(e.slug),
        o.toastMs ?? (isLive(e.slug) ? LIVE_TOAST_MS : undefined),
      );
    schedule(e.slug);
  }
  const editPlan = (fn: (w: WeekType) => WeekType, o?: EditOptions): void =>
    edit((d) => {
      const plan = fn(d.plan);
      return plan === d.plan ? d : { ...d, plan };
    }, o);

  function move(s: string, step: typeof stepBack<ProgrammeDraft>): boolean {
    const e = get(s);
    const next = e && !e.conflict && step(e);
    if (!next) return false;
    put({ ...e, ...next, error: null });
    if (week.value !== null && week.value > next.draft.plan.weeks) week.value = null;
    messages.dropUndo(`programme:${s}`);
    schedule(s);
    return true;
  }
  const undo = (s: string): boolean => move(s, stepBack);
  const redo = (s: string): boolean => move(s, stepForward);
  const canUndo = (s: string): boolean => !get(s)?.conflict && !!get(s)?.past.length;
  const canRedo = (s: string): boolean => !get(s)?.conflict && !!get(s)?.future.length;

  /** Une idée du coach n'est pas une note du studio : elle ne s'écrit jamais toute seule. */
  const isLive = (s: string): boolean => live.value && !isIdea(s);
  function schedule(s: string): void {
    if (!isLive(s)) return;
    stopTimer(s);
    timers.set(
      s,
      setTimeout(() => {
        timers.delete(s);
        // Une écriture en cours enverra elle-même ce qui a changé depuis.
        if (!flights.has(s)) void start(s, false, true);
      }, LIVE_SAVE_MS),
    );
  }

  /** Première semaine qui peut changer : une suite garde les semaines déjà commencées. */
  const firstWeek = computed(() => (idea.value?.suite ? idea.value.fromWeek : 1));

  /** Change un jour de ce qui est montré : la semaine type, ou la seule semaine choisie. */
  function setDay(day: Day, plan: DayPlan, o?: EditOptions): void {
    const at = week.value;
    if (at !== null && at < firstWeek.value) return;
    editPlan(
      (w) =>
        at === null ? setTypeDay(w, day, plan, firstWeek.value) : setException(w, at, day, plan),
      o,
    );
  }

  function send(s: string, e: ProgrammeEntry) {
    const form = draftForm(e.draft);
    if (!isIdea(s))
      return saveNote({ kind: "programme", slug: s, base: e.base, ...programmePayload(form) });
    const state = toRaw(store.state!);
    const p = openIdea(state, s);
    const suite = p?.kind === "programme" && !p.complet;
    return saveProgrammeDraft(ideaSlug(s), {
      base: e.base ?? "",
      ...(suite
        ? suiteOf(e.draft.plan, suiteFrom(p, state.studio, studioClock.today()))
        : { complet: programmeFrontmatter(form) }),
    });
  }

  /** Commentaires refusés : les gestes pas encore écrits sont défaits. */
  function backToSaved(s: string): void {
    const e = get(s);
    if (!e?.saved) return;
    const at = e.past.findLastIndex((p) => p.draft === e.saved);
    put({ ...e, draft: e.saved, past: e.past.slice(0, Math.max(at, 0)), future: [], error: null });
    if (week.value !== null && week.value > e.saved.plan.weeks) week.value = null;
    messages.dropUndo(`programme:${s}`);
  }

  /** `force` : réécrit même sans changement (idée dont la note porte encore ses erreurs). */
  const save = (s: string, force = false): Promise<boolean> => start(s, force, isLive(s));

  function start(s: string, force: boolean, auto: boolean): Promise<boolean> {
    const flight = flights.get(s);
    if (flight) return auto ? flush(s) : Promise.resolve(false);
    stopTimer(s);
    const next = write(s, force, auto).finally(() => flights.delete(s));
    flights.set(s, next);
    return next;
  }

  /** Écrit ce qui attend, sans délai ; vrai si tout est écrit. */
  async function flush(s: string): Promise<boolean> {
    await flights.get(s);
    const e = get(s);
    if (!e || !entryDirty(e)) {
      stopTimer(s);
      return !e?.conflict;
    }
    return save(s);
  }
  /** Fermeture de l'onglet : pas de question possible, ce qui en demande une attend. */
  function flushQuietly(): void {
    if (!live.value) return;
    for (const s of dirty.value) {
      const e = get(s)!;
      const asks = e.base !== null && store.state?.comments[pathOf(s)] && !e.commentsOk;
      if (asks) continue;
      // Sans attendre : l'onglet peut se fermer juste après.
      void (flights.has(s) ? flush(s) : start(s, false, true));
    }
  }
  const status = (s: string): SaveStatus => {
    const e = get(s);
    if (e?.conflict || e?.error) return "error";
    return e && (e.saving || isDirty(s)) ? "saving" : "saved";
  };

  /** `auto` (page Plan) : l'historique et « Annuler » survivent à l'écriture. */
  async function write(s: string, force: boolean, auto: boolean): Promise<boolean> {
    const e = get(s);
    if (!e || !store.state || e.saving || e.conflict) return false;
    if (!entryDirty(e) && !force) return true;
    if (!e.draft.name.trim()) {
      patch(s, { error: "Donne un nom au programme." });
      return false;
    }
    const path = pathOf(s);
    if (e.base !== null && store.state.comments[path] && !(auto && e.commentsOk)) {
      if (!window.confirm(COMMENTS_MESSAGE)) {
        if (auto) backToSaved(s);
        return false;
      }
      if (auto) patch(s, { commentsOk: true });
    }
    const sent = e.draft;
    const steps = e.past.length;
    patch(s, { saving: true, error: null });
    const res = await send(s, e);
    const now = get(s);
    if (!now) {
      if (res.ok) store.apply(res.data);
      return res.ok;
    }
    if (!res.ok) {
      const f = res.fields ? splitProgrammeErrors(res.fields) : null;
      const details = f
        ? [
            ...Object.values(f.fields),
            ...Object.values(f.blocks).flat(),
            ...f.other.map(([, message]) => message),
          ]
        : [];
      patch(s, {
        saving: false,
        conflict: res.status === 409,
        error:
          res.status === 409
            ? null
            : [res.error, ...(res.errors ?? []), ...details].filter(Boolean).join(" · "),
      });
      return false;
    }
    put({
      ...now,
      base: res.data.versions[path] ?? null,
      saved: sent,
      past: auto ? now.past : now.draft === sent ? [] : now.past.slice(steps),
      future: auto ? now.future : [],
      saving: false,
      conflict: false,
      error: null,
    });
    if (!auto) messages.dropUndo(`programme:${s}`);
    store.apply(res.data);
    const after = get(s);
    // Un geste fait pendant l'écriture : son délai est passé, il part maintenant.
    if (auto && after && entryDirty(after) && !timers.has(s)) return write(s, false, true);
    return true;
  }

  /** Supprime la note ; rend la raison d'un refus, `null` si c'est fait. */
  async function remove(s: string): Promise<string | null> {
    stopTimer(s);
    await flights.get(s);
    const e = get(s);
    if (e && e.base === null) {
      forget(s);
      return null;
    }
    const base = e?.base ?? store.version(programmePath(s));
    if (!base) return "Programme introuvable.";
    const res = await deleteNote({ kind: "programme", slug: s, base });
    if (!res.ok) return [res.error, ...(res.errors ?? [])].join(" · ");
    forget(s);
    store.apply(res.data);
    return null;
  }

  async function reload(s: string): Promise<void> {
    stopTimer(s);
    await store.load();
    const draft = read(s);
    if (draft) put(fresh(s, draft));
    else forget(s);
  }
  async function keepMine(s: string): Promise<void> {
    await store.load();
    patch(s, {
      base: store.version(pathOf(s)),
      saved: read(s),
      conflict: false,
      error: null,
      commentsOk: false,
    });
    schedule(s);
  }

  watch(
    () => store.state,
    () => {
      for (const e of Object.values(entries.value)) {
        if (e.saving || e.base === null) continue;
        const version = store.version(pathOf(e.slug));
        if (version === e.base) continue;
        const draft = read(e.slug);
        if (entryDirty(e)) patch(e.slug, { conflict: true });
        else if (draft) put(fresh(e.slug, draft));
        else forget(e.slug);
      }
    },
    { flush: "sync" },
  );

  return {
    entries,
    slug,
    week,
    held,
    creating,
    entry,
    dirty,
    allDirty,
    isDirty,
    idea,
    firstWeek,
    studio,
    get,
    peek,
    open,
    create,
    edit,
    editPlan,
    setDay,
    undo,
    redo,
    canUndo,
    canRedo,
    save,
    live,
    flush,
    flushQuietly,
    status,
    remove,
    reload,
    keepMine,
    forget,
  };
});
