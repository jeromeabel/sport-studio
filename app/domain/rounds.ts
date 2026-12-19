import type { PlanStep, PlayerState } from "./player.ts";
import type { Rounds } from "./schema.ts";

/** Vue d'une phase en tours (lot 20). */
export type RoundView = {
  /** Tour en cours, sur `of`. */
  n: number;
  of: number;
  /** Exercices du tour en cours ; `at` : place dans le plan déroulé. */
  items: { at: number; item: PlanStep; state: "done" | "now" | "todo"; skipped: boolean }[];
};

const seconds = (n: number): string => (n >= 60 && n % 60 === 0 ? `${n / 60} min` : `${n} s`);

/** « 6 tours · 15 s entre deux exercices · 1 min entre deux tours » ; vide sans tours. */
export function roundsText(r: Rounds | undefined): string {
  if (!r) return "";
  return [
    r.count === 1 ? "1 tour" : `${r.count} tours`,
    ...(r.between > 0 ? [`${seconds(r.between)} entre deux exercices`] : []),
    ...(r.rest > 0 && r.count > 1 ? [`${seconds(r.rest)} entre deux tours`] : []),
  ].join(" · ");
}

/** Temps d'un passage : « 30 s », « 2 × 30 s » pour les deux côtés. */
export function workText(p: PlanStep): string {
  const works = p.segments.filter((g) => g.kind === "work");
  const first = works[0];
  if (!first || !("seconds" in first)) return "";
  return works.length > 1 ? `${works.length} × ${seconds(first.seconds)}` : seconds(first.seconds);
}

/** Tour en cours ; `null` hors d'une phase en tours. */
export function roundView(plan: PlanStep[], s: PlayerState): RoundView | null {
  const round = plan[s.stepIndex]?.round;
  if (!round) return null;
  const from = s.stepIndex - round.index;
  return {
    n: round.n,
    of: round.of,
    items: plan.slice(from, from + round.size).map((item, i) => ({
      at: from + i,
      item,
      state: i < round.index ? "done" : i === round.index ? "now" : "todo",
      skipped: !!s.skipped[from + i],
    })),
  };
}

/** Secondes jusqu'à la fin de la phase en tours, pauses comprises ; `remaining` : segment en cours. */
export function roundsLeft(plan: PlanStep[], s: PlayerState, remaining: number | null): number {
  const round = plan[s.stepIndex]?.round;
  if (!round) return 0;
  const end = s.stepIndex + (round.of - round.n) * round.size + (round.size - round.index);
  const length = (g: PlanStep["segments"][number]) => ("seconds" in g ? g.seconds : 0);
  let total = 0;
  for (let i = s.stepIndex; i < end; i++) {
    plan[i]!.segments.forEach((g, k) => {
      if (i > s.stepIndex || k > s.segmentIndex) total += length(g);
      else if (k === s.segmentIndex) total += remaining ?? length(g);
    });
  }
  return total;
}

/** « reste 31 min » ; « moins d'une minute » à la fin. */
export const leftText = (sec: number): string =>
  sec < 60 ? "moins d'une minute" : `reste ${Math.ceil(sec / 60)} min`;
