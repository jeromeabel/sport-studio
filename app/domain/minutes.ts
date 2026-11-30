import type { Range, SeanceFrontmatter } from "./schema.ts";

/** Secondes par répétition, changement d'étape, et forfait d'une étape sans dose. */
export const SEC_PER_REP = 3;
export const STEP_CHANGE_SEC = 15;
export const NO_DOSE_SEC = 30;

/** Borne basse d'un intervalle, ou le nombre lui-même. */
const bas = (r: Range): number => (typeof r === "number" ? r : r[0]);

/**
 * Durée estimée d'une séance en minutes entières, jamais moins de 1. Doses de la note de séance
 * (base), sans filtre par jour ; étapes `paused` ignorées ; bornes basses des intervalles.
 */
export function estimateMinutes(seance: Pick<SeanceFrontmatter, "phases">): number {
  let total = 0;
  for (const step of seance.phases.flatMap((p) => p.steps)) {
    if (step.status === "paused") continue;
    const d = step.dose ?? {};
    const sets = d.sets === undefined ? 1 : bas(d.sets);
    const sides = d.side ? 2 : 1;
    const effort =
      d.hold !== undefined
        ? bas(d.hold)
        : d.reps !== undefined
          ? bas(d.reps) * SEC_PER_REP
          : d.duration !== undefined
            ? bas(d.duration)
            : NO_DOSE_SEC;
    total += sets * sides * effort + (sets - 1) * (d.rest ?? 0) + STEP_CHANGE_SEC;
  }
  return Math.max(1, Math.ceil(total / 60));
}
