import type { Bundle } from "./bundle.ts";
import { phaseRounds } from "./programme.ts";
import type { Dose, Range, Rounds, Step } from "./schema.ts";

/** Ajustement fait sur le téléphone : valable tant que la dose résolue de l'étape est `basedOn`. */
/** `date` présent = « Cette fois » : valable ce jour-là seulement. */
export type Adjustment = {
  seance: string;
  step: string;
  basedOn: Dose | null;
  dose: Dose;
  date?: string;
};

/** Ajustement d'une étape pour `today` : celui du jour l'emporte sur le durable. */
export function pickAdjustment(
  adjs: Adjustment[],
  seance: string,
  step: string,
  today: string | undefined,
): Adjustment | undefined {
  const mine = adjs.filter((a) => a.seance === seance && a.step === step);
  return (
    (today === undefined ? undefined : mine.find((a) => a.date === today)) ??
    mine.find((a) => a.date === undefined)
  );
}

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

/** Tours prévus d'une phase : ceux de la semaine s'ils sont fixés, sinon ceux de la séance. */
export function plannedRounds(
  bundle: Bundle,
  seance: string,
  phase: { rounds?: Rounds | undefined; steps: Pick<Step, "id">[] },
  week: number | null,
): Rounds | undefined {
  const planned =
    week === null ? undefined : bundle.programme?.schedule[week - 1]?.rounds?.[seance];
  return phaseRounds(phase, planned);
}

/** « 35–40 min », « 30 min » si les deux bornes sont égales. */
export const minutesText = ([min, max]: [number, number]): string =>
  `${min === max ? min : `${min}–${max}`} min`;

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

/**
 * Abandonne les ajustements dont l'étape a disparu, dont la dose prévue a changé, ou datés d'un
 * autre jour que `today`.
 */
export function pruneAdjustments(
  adjs: Adjustment[],
  bundle: Bundle,
  week: number | null,
  today: string,
): Adjustment[] {
  return adjs.filter(
    (a) =>
      (a.date === undefined || a.date === today) &&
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
