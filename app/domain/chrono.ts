import { PREP_SECONDS } from "./player.ts";

export type ChronoAt = { phase: "prep"; remaining: number } | { phase: "run"; elapsed: number };

/**
 * Chrono d'un test (lot 20) : la préparation du lecteur pour se mettre en place, puis le temps
 * tenu, compté vers le haut jusqu'à l'arrêt. `elapsed` : secondes entières tenues.
 */
export function chronoAt(a: { startedAt: number; now: number }): ChronoAt {
  const since = (a.now - a.startedAt) / 1000;
  return since < PREP_SECONDS
    ? { phase: "prep", remaining: Math.ceil(PREP_SECONDS - since) }
    : { phase: "run", elapsed: Math.floor(since - PREP_SECONDS) };
}

/** « 0:37 », « 1:05 » : un temps qui monte garde ses minutes, la largeur ne saute pas à la minute. */
export const formatElapsed = (s: number): string =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
