import { computed, shallowRef, toRaw, watch } from "vue";
import { defineStore } from "pinia";
import { MATERIEL_PATH } from "../../domain/materiel";
import type { SeanceFrontmatter } from "../../domain/schema";
import { saveSeance, saveSeanceDraft, type StudioState } from "./api";
import { ideaSlug, isIdea, openIdea, propositionPath } from "./ideas";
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
type Past = { draft: SeanceDraft; merge?: string };
export type DeskEntry = {
  slug: string;
  /** Version de la note au moment de l'ouverture ; `null` = pas encore écrite. */
  base: string | null;
  saved: SeanceDraft | null;
  draft: SeanceDraft;
  past: Past[];
  saving: boolean;
  conflict: boolean;
  error: string | null;
  fields: FieldErrors | null;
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
const PAST_MAX = 200;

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

  const get = (slug: string): DeskEntry | null => entries.value[slug] ?? null;
  const put = (e: DeskEntry): void => {
    entries.value = { ...entries.value, [e.slug]: e };
  };
  const patch = (slug: string, change: Partial<DeskEntry>): void => {
    const e = get(slug);
    if (e) put({ ...e, ...change });
  };
  function forget(slug: string): void {
    const { [slug]: _gone, ...rest } = entries.value;
    entries.value = rest;
    if (toast.value?.slug === slug) toast.value = null;
  }

  function show(t: Toast, ms = TOAST_MS): void {
    clearTimeout(timer);
    toast.value = t;
    timer = setTimeout(() => (toast.value = null), ms);
  }
  const notify = (text: string, slug: string | null = null, undoable = false): void =>
    show({ text, slug, undo: undoable });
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
    const merged = o.merge !== undefined && last?.merge === o.merge;
    const past = merged
      ? e.past
      : [...e.past, { draft: e.draft, ...(o.merge ? { merge: o.merge } : {}) }].slice(-PAST_MAX);
    put({ ...e, draft, past, error: null, fields: null });
    if (o.toast) notify(o.toast, slug, true);
    // « Annuler » du message ne doit jamais défaire un geste plus récent que lui.
    else if (toast.value?.slug === slug && toast.value.undo) toast.value = null;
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

  function undo(slug: string): boolean {
    const e = get(slug);
    const last = e?.past.at(-1);
    if (!e || !last) return false;
    put({ ...e, draft: last.draft, past: e.past.slice(0, -1), error: null, fields: null });
    if (toast.value?.slug === slug) toast.value = null;
    return true;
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

  /** `force` : réécrit même sans changement (une idée dont la note porte des erreurs corrigées ailleurs). */
  async function save(slug: string, force = false): Promise<boolean> {
    const e = get(slug);
    if (!e || !store.state || e.saving || e.conflict) return false;
    if (!entryDirty(e) && !force) return true;
    if (e.base !== null && store.state.comments[pathOf(slug)] && !window.confirm(COMMENTS_MESSAGE))
      return false;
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
      patch(slug, {
        saving: false,
        conflict: res.status === 409 && !elsewhere,
        error: elsewhere
          ? "Une autre note a changé entre-temps. Enregistre de nouveau."
          : res.status === 409
            ? null
            : [res.error, ...(res.errors ?? [])].join(" · "),
        fields: res.fields ? splitFieldErrors(res.fields, sent.form.phases) : null,
      });
      if (elsewhere) await store.load();
      return false;
    }
    // Saisi pendant l'enregistrement : reste en attente, avec son propre historique.
    put({
      ...now,
      base: res.data.state.versions[pathOf(slug)] ?? null,
      saved: sent,
      past: now.draft === sent ? [] : now.past.slice(steps),
      saving: false,
      conflict: false,
      error: null,
      fields: null,
    });
    store.apply(res.data.state);
    if (toast.value?.slug === slug) toast.value = null;
    const text = droppedText(res.data.dropped);
    if (text) notify(text);
    return true;
  }

  async function saveAll(): Promise<boolean> {
    for (const slug of [...dirty.value]) if (!(await save(slug))) return false;
    return true;
  }

  /** Conflit : la note écrite l'emporte, le brouillon est abandonné. */
  async function reload(slug: string): Promise<void> {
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
    });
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
