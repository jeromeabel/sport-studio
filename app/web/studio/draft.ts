import { toRaw } from "vue";
import type { SeanceForm } from "./seance";

/**
 * Brouillon d'une séance pendant le détour vers la fiche d'un exercice : en mémoire seulement
 * (perdu au rechargement), une entrée par clé (« seance:<slug> » | « proposition:<slug> » ;
 * en création « seance:_nouvelle », ou « seance:_nouvelle:<depuis> » pour une copie).
 */
export type SeanceDraft = {
  form: SeanceForm;
  base: string | null;
  slug: string;
  /** Slug tapé à la main (création) ; absent : déduit (slug différent du titre). */
  slugTouched?: boolean;
  /** Étapes à dose invalide (la dose saisie n'atteint pas le formulaire). */
  invalidDoses: string[];
  /** Texte tapé des doses invalides : id d'étape → champ de dose → texte, rendu au retour. */
  invalidText: Record<string, Record<string, string>>;
};
const drafts = new Map<string, SeanceDraft>();

/** Copie hors proxy, comme `current()` de l'éditeur : Vue range les valeurs brutes sous le proxy. */
const copy = (form: SeanceForm): SeanceForm =>
  structuredClone({ ...toRaw(form), phases: toRaw(form.phases) });

export function keepSeanceDraft(key: string, draft: SeanceDraft): void {
  drafts.set(key, {
    ...draft,
    form: copy(draft.form),
    invalidDoses: [...draft.invalidDoses],
    invalidText: structuredClone(toRaw(draft.invalidText)),
  });
}

/** Rend le brouillon et l'oublie ; `null` si aucun ou si la note a changé depuis (`base`). */
export function takeSeanceDraft(key: string, base: string | null): SeanceDraft | null {
  const draft = drafts.get(key);
  drafts.delete(key);
  return draft && draft.base === base ? { ...draft, form: copy(draft.form) } : null;
}

export const hasSeanceDraft = (key: string): boolean => drafts.has(key);

export function dropSeanceDraft(key: string): void {
  drafts.delete(key);
}
