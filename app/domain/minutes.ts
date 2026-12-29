import { splitRest } from "./player.ts";
import type { Range, SeanceFrontmatter, Step } from "./schema.ts";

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
  for (const { rounds, steps } of seance.phases) {
    const played = steps.filter((step) => step.status !== "paused");
    const efforts = played.map(stepSeconds);
    const sum = efforts.reduce((a, b) => a + b, 0);
    if (!rounds) total += sum + played.length * STEP_CHANGE_SEC;
    else if (played.length > 0) {
      const round = sum + (played.length - 1) * rounds.between;
      total += rounds.count * round + (rounds.count - 1) * rounds.rest + STEP_CHANGE_SEC;
    }
  }
  return Math.max(1, Math.ceil(total / 60));
}

/** Secondes d'une étape, repos entre séries compris, sans le changement d'étape. */
function stepSeconds(step: Pick<Step, "dose">): number {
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
  // Un tenu se prépare sur la fin du repos (comme `buildSegments`) : un repos très court s'allonge.
  const timed = d.reps === undefined && (d.hold !== undefined || d.duration !== undefined);
  const split = timed && d.rest !== undefined ? splitRest(d.rest) : null;
  const pause = split ? split.rest + split.place : (d.rest ?? 0);
  return sets * sides * effort + (sets - 1) * pause;
}
