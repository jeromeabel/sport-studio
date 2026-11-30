import type { SeanceEntry } from "./journal.ts";
import {
  hasProgress,
  reducePlayer,
  toSeanceEntry,
  type PlanStep,
  type PlayerState,
} from "./player.ts";

/** Ce que `settle` lit d'une séance en cours (ligne `session` de la base). */
export type SessionLike = {
  seance: string;
  date: string;
  week: number | null;
  programme?: string;
  replaces?: string;
  plan: PlanStep[];
  state: PlayerState;
};

/** Id stable d'une séance : un nouvel essai, une reprise après arrêt, écrasent la même entrée. */
export const entryIdOf = (row: SessionLike): string => `${row.seance}-${row.state.startedAt}`;

const args = (row: SessionLike, now: number) => ({
  id: entryIdOf(row),
  seance: row.seance,
  date: row.date,
  ...(row.programme !== undefined && { programme: row.programme }),
  ...(row.week !== null && { week: row.week }),
  ...(row.replaces !== undefined && { replaces: row.replaces }),
  now,
});

/** Séance finie : toutes les étapes, sans douleur ni note de séance. */
export const finishedEntry = (row: SessionLike, now: number): SeanceEntry =>
  toSeanceEntry(row.plan, row.state, args(row, now));

/** Séance arrêtée : étapes atteintes seulement ; `null` si rien n'a été fait. */
export const stoppedEntry = (row: SessionLike, now: number): SeanceEntry | null =>
  hasProgress(row.state)
    ? toSeanceEntry(row.plan, row.state, { ...args(row, now), stopped: true })
    : null;

const isDone = (row: SessionLike): boolean =>
  row.state.finished || row.state.stepIndex >= row.plan.length;

/**
 * Que faire d'une séance trouvée en base : finie → écrite et jetée ; d'un jour passé → écrite
 * arrêtée (si progrès) et jetée ; sinon on la garde telle quelle.
 */
export function settle(
  row: SessionLike,
  today: string,
  now: number,
): { entry: SeanceEntry | null; discard: boolean } {
  // Appli tuée pendant un minuteur : les segments minutés écoulés depuis sont rattrapés (un
  // segment manuel arrête le rattrapage), une séance qui finissait là est finie.
  const ticked =
    row.state.pausedAt === null
      ? { ...row, state: reducePlayer(row.plan, row.state, { type: "tick", now }) }
      : row;
  if (isDone(ticked)) return { entry: finishedEntry(ticked, now), discard: true };
  if (row.date < today) return { entry: stoppedEntry(row, now), discard: true };
  return { entry: null, discard: false };
}
