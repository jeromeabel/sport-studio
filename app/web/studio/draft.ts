import { toRaw } from "vue";
import type { SeanceForm } from "./seance";

/**
 * Brouillon d'une séance pendant le détour vers la fiche d'un exercice : en mémoire seulement
 * (perdu au rechargement), une entrée par clé (« seance:<slug> » | « proposition:<slug> »).
 */
const drafts = new Map<string, { form: SeanceForm; base: string | null }>();

/** Copie hors proxy, comme `current()` de l'éditeur : Vue range les valeurs brutes sous le proxy. */
const copy = (form: SeanceForm): SeanceForm =>
  structuredClone({ ...toRaw(form), phases: toRaw(form.phases) });

export function keepSeanceDraft(key: string, form: SeanceForm, base: string | null): void {
  drafts.set(key, { form: copy(form), base });
}

/** Rend le brouillon et l'oublie ; `null` si aucun ou si la note a changé depuis (`base`). */
export function takeSeanceDraft(key: string, base: string | null): SeanceForm | null {
  const draft = drafts.get(key);
  drafts.delete(key);
  return draft && draft.base === base ? copy(draft.form) : null;
}

export const hasSeanceDraft = (key: string): boolean => drafts.has(key);

export function dropSeanceDraft(key: string): void {
  drafts.delete(key);
}
