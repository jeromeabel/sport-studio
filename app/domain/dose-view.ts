import type { Bundle } from "./bundle.ts";
import type { Dose, Range } from "./schema.ts";

/** Ajustement fait sur le téléphone : valable tant que la dose résolue de l'étape est `basedOn`. */
export type Adjustment = { seance: string; step: string; basedOn: Dose | null; dose: Dose };

const findStep = (bundle: Bundle, seance: string, step: string) =>
  bundle.seances
    .find((s) => s.slug === seance)
    ?.phases.flatMap((p) => p.steps)
    .find((s) => s.id === step);

/**
 * Dose prévue d'une étape : celle de la semaine si un programme et une semaine sont donnés, sinon
 * la dose de base de l'étape. Jamais la `dose` de l'exercice.
 */
export function plannedDose(
  bundle: Bundle,
  seance: string,
  step: string,
  week: number | null,
): Dose | undefined {
  if (week !== null && bundle.programme) {
    return bundle.programme.schedule[week - 1]?.doses[seance]?.[step];
  }
  return findStep(bundle, seance, step)?.dose;
}

const sameRange = (a: Range | undefined, b: Range | undefined): boolean =>
  Array.isArray(a) && Array.isArray(b) ? a[0] === b[0] && a[1] === b[1] : a === b;

const DOSE_KEYS = ["sets", "reps", "hold", "rest", "side", "duration"] as const;

/** Égalité profonde ; `null` et `undefined` = « pas de dose » ; ordre des clés indifférent. */
export function deepEqualDose(a: Dose | null | undefined, b: Dose | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  return DOSE_KEYS.every((k) =>
    k === "rest" || k === "side"
      ? a[k] === b[k]
      : sameRange(a[k] as Range | undefined, b[k] as Range | undefined),
  );
}

/** Dose à utiliser : l'ajustement s'applique ssi sa base est égale à la dose prévue. */
export function effectiveDose(
  planned: Dose | undefined,
  adj: Adjustment | undefined,
): { dose: Dose | undefined; adjusted: boolean } {
  if (adj && deepEqualDose(adj.basedOn, planned)) return { dose: adj.dose, adjusted: true };
  return { dose: planned, adjusted: false };
}

/** Abandonne les ajustements dont l'étape a disparu ou dont la dose prévue a changé. */
export function pruneAdjustments(
  adjs: Adjustment[],
  bundle: Bundle,
  week: number | null,
): Adjustment[] {
  return adjs.filter(
    (a) =>
      findStep(bundle, a.seance, a.step) !== undefined &&
      deepEqualDose(a.basedOn, plannedDose(bundle, a.seance, a.step, week)),
  );
}

const range = (r: Range): string => (Array.isArray(r) ? `${r[0]}–${r[1]}` : String(r));

const durationText = (r: Range): string =>
  !Array.isArray(r) && r % 60 === 0 ? `${r / 60} min` : `${range(r)} s`;

/** Texte d'une dose : `3 × 10 rép. · repos 60 s`. */
export function formatDose(dose: Dose): string {
  const sets = dose.sets !== undefined ? `${range(dose.sets)} × ` : "";
  const main =
    dose.reps !== undefined
      ? `${range(dose.reps)} rép.`
      : dose.hold !== undefined
        ? `${range(dose.hold)} s`
        : dose.duration !== undefined
          ? durationText(dose.duration)
          : "";
  const lead = main === "" ? "" : `${sets}${main}`;
  const parts = [
    `${lead}${dose.side && lead ? " par côté" : ""}`,
    dose.reps !== undefined && dose.hold !== undefined ? `tenu ${range(dose.hold)} s` : "",
    dose.rest !== undefined ? `repos ${dose.rest} s` : "",
  ];
  return parts.filter(Boolean).join(" · ");
}

/**
 * Texte de dose affiché. `detail` (texte de la note) ne décrit que la dose de base de l'étape :
 * ajustée sur le téléphone, ou changée par le programme cette semaine (`dose` ≠ `base`), on
 * affiche la dose réelle, celle du minuteur.
 */
export function doseText(a: {
  detail?: string | undefined;
  dose?: Dose | undefined;
  base?: Dose | undefined;
  adjusted: boolean;
}): string {
  if (a.dose && (a.adjusted || !deepEqualDose(a.dose, a.base))) return formatDose(a.dose);
  return a.detail ?? (a.dose ? formatDose(a.dose) : "");
}
