import type { Rounds, SeanceFrontmatter, Step } from "./schema.ts";

type Phase = SeanceFrontmatter["phases"][number];

export const ROUNDS_START: Rounds = { count: 3, between: 15, rest: 60 };
const TIMED = 30;

const STEPS: Record<keyof Rounds, { step: number; min: number; max: number }> = {
  count: { step: 1, min: 1, max: 20 },
  between: { step: 5, min: 0, max: 600 },
  rest: { step: 15, min: 0, max: 600 },
};

/** Pourquoi cette phase ne peut pas passer en tours ; `null` = elle peut. */
export const roundsBlocker = (p: Phase): string | null =>
  p.steps.some((s) => s.repere !== undefined)
    ? "Cette phase contient un test : un test ne se fait pas en tours."
    : null;

/** Étape acceptée dans une phase en tours : du temps, sans séries. */
export function timedStep(s: Step): Step {
  const timed = s.dose?.hold !== undefined || s.dose?.duration !== undefined;
  if (timed && s.dose?.sets === undefined && s.dose?.reps === undefined) return s;
  const { detail, ...rest } = s;
  const { sets: _s, reps: _r, rest: _rest, ...dose } = s.dose ?? {};
  const out: Step = { ...rest, dose: timed ? dose : { ...dose, hold: TIMED } };
  if (!s.slug && detail !== undefined) out.detail = detail;
  return out;
}

/** `changed` : des doses ont été réécrites, à dire à l'écran. */
export function toRounds(p: Phase): { phase: Phase; changed: boolean } {
  const steps = p.steps.map(timedStep);
  const changed = steps.some((s, i) => s !== p.steps[i]);
  return { phase: { ...p, rounds: { ...ROUNDS_START }, steps }, changed };
}

export function fromRounds(p: Phase): Phase {
  const { rounds: _r, ...rest } = p;
  return rest;
}

export function bumpRounds(r: Rounds, field: keyof Rounds, dir: 1 | -1): Rounds {
  const { step, min, max } = STEPS[field];
  return { ...r, [field]: Math.min(max, Math.max(min, r[field] + dir * step)) };
}
