import { computed, shallowRef, toRaw } from "vue";
import { defineStore } from "pinia";
import type { Exercise } from "../../domain/schema";
import { saveNote } from "./api";
import { exercisePath } from "./catalogue";
import { LIVE_SAVE_MS, LIVE_TOAST_MS, useSeanceDrafts, type SaveStatus } from "./seance-drafts";
import { useStudioStore } from "./store";
import { COMMENTS_MESSAGE } from "./useNoteEditor";

/** Texte touché sur la page Exercice : le nom, ou une consigne par son rang. */
export type TextField = "name" | number;
/** Seulement ce qui a été corrigé : le reste de la note est repris tel quel à l'écriture. */
type TextPatch = { name?: string; cues?: string[] };
type ExerciseDraft = {
  patch: TextPatch;
  /** Version de la note à la première correction. */
  base: string | null;
  saving: boolean;
  error: string | null;
  conflict: boolean;
};

const undoKey = (slug: string, field: TextField): string => `exercice:${slug}:${field}`;

/** Corrections de la page Exercice : elles s'écrivent seules, et ne vivent qu'en attendant. */
export const useExerciseDrafts = defineStore("studio-exercise-drafts", () => {
  const store = useStudioStore();
  const messages = useSeanceDrafts();
  const entries = shallowRef<Record<string, ExerciseDraft>>({});
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const stopTimer = (slug: string): void => {
    clearTimeout(timers.get(slug));
    timers.delete(slug);
  };

  const written = (slug: string): Exercise | undefined =>
    store.state ? toRaw(store.state).studio.exercises.find((e) => e.slug === slug) : undefined;
  const versionOf = (e: Exercise): string | null => store.version(exercisePath(e.slug, e.private));
  const get = (slug: string): ExerciseDraft | null => entries.value[slug] ?? null;
  const put = (slug: string, d: ExerciseDraft): void => {
    entries.value = { ...entries.value, [slug]: d };
  };
  function forget(slug: string): void {
    stopTimer(slug);
    const { [slug]: _gone, ...rest } = entries.value;
    entries.value = rest;
  }
  /** Ce qui diffère encore de la note écrite. */
  function pending(e: Exercise, { name, cues }: TextPatch): TextPatch | null {
    const patch = {
      ...(name !== undefined && name !== e.name ? { name } : {}),
      ...(cues && cues.join("\n") !== e.cues.join("\n") ? { cues } : {}),
    };
    return Object.keys(patch).length ? patch : null;
  }

  /** L'exercice avec ses corrections en attente. */
  function text(slug: string): { name: string; cues: string[] } | null {
    const e = written(slug);
    return e ? { name: e.name, cues: e.cues, ...get(slug)?.patch } : null;
  }

  function set(slug: string, field: TextField, value: string): void {
    const e = written(slug);
    const now = text(slug);
    if (!e || !now) return;
    const old = get(slug);
    const patch: TextPatch = {
      ...old?.patch,
      ...(field === "name"
        ? { name: value }
        : { cues: now.cues.map((c, i) => (i === field ? value : c)) }),
    };
    if (!old?.saving && !old?.conflict && !pending(e, patch)) return forget(slug);
    put(slug, {
      base: versionOf(e),
      saving: false,
      conflict: false,
      ...old,
      patch,
      error: null,
    });
    schedule(slug);
  }

  /** Texte d'avant la suite de frappes en cours, par champ : ce que rend « Annuler ». */
  const before = new Map<string, string>();
  function edit(slug: string, field: TextField, value: string): void {
    const now = text(slug);
    const was = field === "name" ? now?.name : now?.cues[field];
    if (was === undefined || was === value) return;
    const key = undoKey(slug, field);
    if (messages.toast?.key !== key) before.set(key, was);
    set(slug, field, value);
    messages.notifyUndo(
      field === "name" ? "Nom corrigé." : "Consigne corrigée.",
      key,
      () => set(slug, field, before.get(key)!),
      LIVE_TOAST_MS,
    );
  }
  /** Ctrl+Z hors d'un texte : la dernière correction, tant que son message est là. */
  function undo(slug: string): boolean {
    if (!messages.toast?.key?.startsWith(`exercice:${slug}:`)) return false;
    messages.undoToast();
    return true;
  }

  function schedule(slug: string): void {
    stopTimer(slug);
    timers.set(
      slug,
      setTimeout(() => void save(slug), LIVE_SAVE_MS),
    );
  }

  async function save(slug: string): Promise<boolean> {
    stopTimer(slug);
    const d = get(slug);
    if (!d) return true;
    // Une écriture en cours enverra elle-même la suite.
    if (d.saving || d.conflict) return false;
    const e = written(slug);
    const sent = e && pending(e, d.patch);
    if (!e || !sent) {
      forget(slug);
      return !!e;
    }
    if (store.state?.comments[exercisePath(slug, e.private)] && !window.confirm(COMMENTS_MESSAGE)) {
      forget(slug);
      if (messages.toast?.key?.startsWith(`exercice:${slug}:`)) messages.toast = null;
      return false;
    }
    put(slug, { ...d, saving: true, error: null });
    const { slug: _slug, cues, notes, ...data } = e;
    const res = await saveNote({
      kind: "exercise",
      slug,
      base: d.base,
      data: { ...data, name: sent.name ?? e.name },
      cues: sent.cues ?? cues,
      notes,
    });
    const now = get(slug)!;
    if (!res.ok) {
      const conflict = res.status === 409;
      const error = conflict ? null : [res.error, ...(res.errors ?? [])].join(" · ");
      put(slug, { ...now, saving: false, conflict, error });
      if (conflict) await store.load();
      return false;
    }
    store.apply(res.data);
    const next = written(slug);
    // Sans frappe depuis l'envoi, c'est écrit : une note rendue autrement ne repart pas en boucle.
    const rest = next && now.patch !== d.patch && pending(next, now.patch);
    if (!next || !rest) {
      forget(slug);
      return true;
    }
    // Corrigé pendant l'écriture : part à son délai, ou tout de suite s'il est passé.
    put(slug, { ...now, patch: rest, base: versionOf(next), saving: false });
    return timers.has(slug) ? true : save(slug);
  }

  /** Conflit : la note écrite l'emporte. */
  async function reload(slug: string): Promise<void> {
    forget(slug);
    await store.load();
  }
  /** Conflit : les textes corrigés ici l'emportent, le reste vient de la note actuelle. */
  async function keepMine(slug: string): Promise<void> {
    await store.load();
    const d = get(slug);
    const e = written(slug);
    if (!d || !e) return;
    put(slug, { ...d, base: versionOf(e), conflict: false });
    await save(slug);
  }

  const allDirty = computed(() => Object.keys(entries.value));
  const status = (slug: string): SaveStatus => {
    const d = get(slug);
    return !d ? "saved" : d.conflict || d.error ? "error" : "saving";
  };
  /** Fermeture de l'onglet : pas de question possible, ce qui en demande une attend. */
  function flushQuietly(): void {
    for (const slug of allDirty.value) {
      const e = written(slug);
      if (e && !store.state?.comments[exercisePath(slug, e.private)]) void save(slug);
    }
  }

  return { get, text, edit, undo, save, reload, keepMine, allDirty, status, flushQuietly };
});
