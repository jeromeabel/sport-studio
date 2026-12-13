/**
 * Écarts de forme dans une note d'exercice : « Dos rond · Fesses décollées · un mot ». Ce sont des
 * mots de la note, rien de plus : le journal ne change pas de format, et la revue les cite.
 */
const SEPARATOR = " · ";

const parts = (note: string): string[] =>
  note
    .split(SEPARATOR)
    .map((p) => p.trim())
    .filter((p) => p !== "");

export const hasGap = (note: string, gap: string): boolean => parts(note).includes(gap);

/** Ajoute l'écart en tête de la note, ou l'en retire ; le reste de la note ne bouge pas. */
export function toggleGap(note: string, gap: string): string {
  const rest = parts(note);
  return (rest.includes(gap) ? rest.filter((p) => p !== gap) : [gap, ...rest]).join(SEPARATOR);
}
