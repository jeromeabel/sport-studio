import { computed, shallowRef, toRaw, watch } from "vue";
import { defineStore } from "pinia";
import { MATERIEL_PATH } from "../../domain/materiel";
import type { SeanceFrontmatter } from "../../domain/schema";
import { saveSeance, type StudioState } from "./api";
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

/** Une séance en cours de modification ; jamais modifiée sur place, chaque geste en rend une neuve. */
export type SeanceDraft = { form: SeanceForm; dehors: boolean };
export type EditOptions = {
  /** Message de 6 s avec « Annuler ». */
  toast?: string;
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

  function show(t: Toast): void {
    clearTimeout(timer);
    toast.value = t;
    timer = setTimeout(() => (toast.value = null), TOAST_MS);
  }
  const notify = (text: string, slug: string | null = null, undoable = false): void =>
    show({ text, slug, undo: undoable });
  /** Même message pour un geste d'un autre écran ; `key` dit lequel, `run` le défait. */
  const notifyUndo = (text: string, key: string, run: () => void): void =>
    show({ text, slug: null, undo: true, key, run });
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
    const s = state?.studio.seances.find((x) => x.slug === slug);
    if (!state || !s) return null;
    return {
      form: seanceForm(s, s.notes),
      dehors: state.materiel.value?.dehors.includes(slug) ?? false,
    };
  }
  const fresh = (slug: string, draft: SeanceDraft): DeskEntry => ({
    slug,
    base: store.version(seancePath(slug)),
    saved: draft,
    draft,
    past: [],
    saving: false,
    conflict: false,
    error: null,
    fields: null,
  });

  const entryDirty = (e: DeskEntry): boolean => !e.saved || !sameDraft(e.saved, e.draft);
  const dirty = computed(() =>
    Object.values(entries.value)
      .filter(entryDirty)
      .map((e) => e.slug),
  );
  const isDirty = (slug: string): boolean => dirty.value.includes(slug);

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

  async function save(slug: string): Promise<boolean> {
    const e = get(slug);
    if (!e || !store.state || e.saving || e.conflict) return false;
    if (!entryDirty(e)) return true;
    const sent = e.draft;
    const steps = e.past.length;
    patch(slug, { saving: true, error: null, fields: null });
    const wasOut = e.saved?.dehors ?? false;
    const res = await saveSeance(slug, {
      base: e.base,
      ...seancePayload(sent.form),
      ...(sent.dehors !== wasOut ? { dehors: sent.dehors } : {}),
      bases: bases(toRaw(store.state)),
    });
    const now = get(slug);
    if (!now) {
      if (res.ok) store.apply(res.data.state);
      return res.ok;
    }
    if (!res.ok) {
      const elsewhere = res.status === 409 && !!res.path && res.path !== seancePath(slug);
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
      base: res.data.state.versions[seancePath(slug)] ?? null,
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
      base: store.version(seancePath(slug)),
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
        const version = store.version(seancePath(e.slug));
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
