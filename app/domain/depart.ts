import type { Bundle } from "./bundle.ts";
import { buildPlan, buildSegments, type PlanStep } from "./player.ts";
import type { Day } from "./schema.ts";
import { isLive, type JournalEntry, type ReleveEntry } from "./journal.ts";
import {
  departMissing,
  departReperes,
  isOldMeasure,
  reperePart,
  valueText,
  type Repere,
} from "./reperes.ts";

export { departMissing, departReperes };

/** Libellé et durée annoncée du bilan de départ, à l'accueil (rangée et carte). */
export const DEPART_LABEL = "Bilan de départ";
export const DEPART_MINUTES = 25;

const liveReleves = (entries: readonly JournalEntry[]): ReleveEntry[] =>
  entries.filter((e): e is ReleveEntry => e.kind === "releve" && isLive(e));

export const departDone = (reperes: readonly Repere[], entries: readonly JournalEntry[]): boolean =>
  departMissing(reperes, entries).length === 0;

/** Partie 1 (« ce que tu fais d'habitude », déclaré) et partie 2 (essais guidés). */
export function departParts(missing: Repere[]): { declare: Repere[]; essai: Repere[] } {
  const declare = missing.filter((r) => ["force", "geste"].includes(reperePart(r)));
  return { declare, essai: missing.filter((r) => !declare.includes(r)) };
}

export type Level = { repere: Repere; releve: ReleveEntry; text: string; declared: boolean };

/**
 * Niveau courant : dernier relevé vivant de chaque repère du bundle, hors ancienne mesure.
 * `before` : seulement les relevés d'un jour antérieur (référence d'un bilan en cours).
 */
export function levels(
  reperes: readonly Repere[],
  entries: readonly JournalEntry[],
  before?: string,
): Level[] {
  const all = liveReleves(entries).filter((e) => before === undefined || e.date < before);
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
            // Un mode à 0 (« Je ne sais pas », « Passé ») garde son propre texte.
            text:
              releve.mode && releve.value === 0
                ? releve.text
                : valueText(repere, releve.value, releve.amount),
            declared: releve.mode === "declare",
          },
        ]
      : [];
  });
}

/**
 * Plan de la partie 2 (lot 18) : l'échauffement de la séance `depart` du bundle, puis une étape de
 * test par repère à essayer qui n'a encore aucun relevé. Une étape de la séance qui vise ce repère
 * donne sa dose (chrono) et son statut ; sinon l'étape est faite ici, avec l'avertissement « Passer
 * à la moindre douleur » (rien n'est connu du test). `[]` sans séance `depart` ni test à faire.
 */
export function departPlan(a: {
  bundle: Bundle;
  entries: readonly JournalEntry[];
  day: Day;
}): PlanStep[] {
  const seance = a.bundle.seances.find((s) => s.depart);
  const { essai } = departParts(departMissing(a.bundle.reperes ?? [], a.entries));
  if (!seance || essai.length === 0) return [];
  const all = buildPlan({
    bundle: a.bundle,
    seance: seance.slug,
    day: a.day,
    week: null,
    adjustments: [],
  });
  const warmUp = all.filter((p) => p.step.repere === undefined);
  const tests = essai.map(
    (repere): PlanStep =>
      all.find((p) => p.step.repere === repere.slug) ?? {
        step: { id: `depart-${repere.slug}`, repere: repere.slug, label: repere.label },
        phase: "Tests",
        repere,
        adjusted: false,
        caution: true,
        segments: buildSegments(undefined),
      },
  );
  return [...warmUp, ...tests];
}
