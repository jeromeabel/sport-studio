import { isLive, type JournalEntry, type ReleveEntry } from "./journal.ts";
import { isOldMeasure, reperePart, valueText, type Repere } from "./reperes.ts";

/**
 * Bilan de départ (lot 18) : les repères marqués `depart`, jamais ceux en pause. Tri par `order`,
 * puis ordre du fichier (tri stable).
 */
export const departReperes = (reperes: readonly Repere[]): Repere[] =>
  reperes
    .filter((r) => r.depart === true && r.status !== "paused")
    .sort((a, b) => a.order - b.order);

const liveReleves = (entries: readonly JournalEntry[]): ReleveEntry[] =>
  entries.filter((e): e is ReleveEntry => e.kind === "releve" && isLive(e));

/** Repères du départ sans aucun relevé vivant (tout `mode`, ancienne mesure comprise). */
export function departMissing(
  reperes: readonly Repere[],
  entries: readonly JournalEntry[],
): Repere[] {
  const noted = new Set(liveReleves(entries).map((e) => e.repere));
  return departReperes(reperes).filter((r) => !noted.has(r.slug));
}

export const departDone = (reperes: readonly Repere[], entries: readonly JournalEntry[]): boolean =>
  departMissing(reperes, entries).length === 0;

/** Partie 1 (« ce que tu fais d'habitude », déclaré) et partie 2 (essais guidés). */
export function departParts(missing: Repere[]): { declare: Repere[]; essai: Repere[] } {
  const declare = missing.filter((r) => ["force", "geste"].includes(reperePart(r)));
  return { declare, essai: missing.filter((r) => !declare.includes(r)) };
}

export type Level = { repere: Repere; releve: ReleveEntry; text: string; declared: boolean };

/** Niveau courant : dernier relevé vivant de chaque repère du bundle, hors ancienne mesure. */
export function levels(reperes: readonly Repere[], entries: readonly JournalEntry[]): Level[] {
  const all = liveReleves(entries);
  return reperes.flatMap((repere) => {
    const releve = all
      .filter((e) => e.repere === repere.slug && !isOldMeasure(repere, e))
      .sort((a, b) => a.date.localeCompare(b.date))
      .at(-1);
    return releve
      ? [
          {
            repere,
            releve,
            text: valueText(repere, releve.value, releve.amount),
            declared: releve.mode === "declare",
          },
        ]
      : [];
  });
}
