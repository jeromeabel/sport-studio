import { PREP_SECONDS } from "./player.ts";

/**
 * Chrono d'un test (lot 17b) : la préparation du lecteur, puis le tenu compté à rebours. Il ne
 * mesure rien et ne remplit aucune valeur. `null` : fini.
 */
export function chronoAt(a: {
  startedAt: number;
  hold: number;
  now: number;
}): { phase: "prep" | "hold"; remaining: number } | null {
  const elapsed = (a.now - a.startedAt) / 1000;
  if (elapsed < PREP_SECONDS)
    return { phase: "prep", remaining: Math.ceil(PREP_SECONDS - elapsed) };
  const left = PREP_SECONDS + a.hold - elapsed;
  return left > 0 ? { phase: "hold", remaining: Math.ceil(left) } : null;
}
