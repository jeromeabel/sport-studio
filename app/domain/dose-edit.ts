import type { Dose, Exercise, Range, Step } from "./schema.ts";

/** Ce que compte une dose ; une seule unité à la fois dans l'éditeur. */
export type DoseUnit = "reps" | "hold" | "duration";
export type DoseField = "sets" | DoseUnit | "rest";

/** Pas et minimum des boutons − / +. */
export type DoseSteps = Record<DoseField, { step: number; min: number }>;
export const DOSE_STEPS: DoseSteps = {
  sets: { step: 1, min: 1 },
  reps: { step: 1, min: 1 },
  hold: { step: 5, min: 5 },
  duration: { step: 10, min: 10 },
  rest: { step: 15, min: 0 },
};

/** Valeur de départ quand on change d'unité. */
const UNIT_START: Record<DoseUnit, number> = { reps: 10, hold: 30, duration: 60 };
export const DEFAULT_REST = 45;

export function unitOf(d: Dose | undefined): DoseUnit | null {
  if (d?.reps !== undefined) return "reps";
  if (d?.hold !== undefined) return "hold";
  if (d?.duration !== undefined) return "duration";
  return null;
}

const low = (r: Range): number => (typeof r === "number" ? r : r[0]);
const high = (r: Range): number => (typeof r === "number" ? r : r[1]);

/** Une valeur de plus ou de moins ; une fourchette glisse en gardant son écart. */
export function bumpDose(d: Dose, field: DoseField, dir: 1 | -1, steps = DOSE_STEPS): Dose {
  const { step, min } = steps[field];
  if (field === "rest") {
    const rest = Math.max(min, (d.rest ?? 0) + dir * step);
    const { rest: _old, ...others } = d;
    return rest === 0 ? others : { ...d, rest };
  }
  const now = d[field] ?? (field === "sets" ? 1 : undefined);
  if (now === undefined) return d;
  // Une valeur sous le minimum des boutons (écrite à la main) ne remonte jamais avec « − ».
  if (dir === -1 && low(now) - step < min) {
    return low(now) <= min || typeof now !== "number" ? d : { ...d, [field]: min };
  }
  const next: Range =
    typeof now === "number" ? now + dir * step : [now[0] + dir * step, now[1] + dir * step];
  const out: Dose = { ...d, [field]: next };
  if (field === "sets" && high(now) === 1 && out.rest === undefined) out.rest = DEFAULT_REST;
  return out;
}

export function setUnit(d: Dose | undefined, unit: DoseUnit): Dose {
  if (d && unitOf(d) === unit) return d;
  const { reps: _r, hold: _h, duration: _d, ...others } = d ?? {};
  return { ...others, [unit]: UNIT_START[unit] };
}

/** Dose de départ d'un exercice ajouté : bas des fourchettes, repos dès deux séries. */
export function lowDose(d: Dose | undefined): Dose {
  const out: Dose = {};
  for (const f of ["sets", "reps", "hold", "duration"] as const) {
    const v = d?.[f];
    if (v !== undefined) out[f] = low(v);
  }
  if (d?.side !== undefined) out.side = d.side;
  if (d?.rest !== undefined) out.rest = d.rest;
  else if (low(out.sets ?? 1) > 1) out.rest = DEFAULT_REST;
  return out;
}

/** Dose changée : le texte affiché à sa place s'efface, sinon le changement ne se verrait pas. */
export function withDose(s: Step, dose: Dose | undefined): Step {
  const { dose: _old, detail, ...rest } = s;
  const out: Step = { ...rest };
  if (!s.slug && detail !== undefined) out.detail = detail;
  if (dose && Object.keys(dose).length > 0) out.dose = dose;
  return out;
}

export const doseOfExercise = (e: Exercise): Dose | undefined =>
  e.dose ? lowDose(e.dose) : undefined;
