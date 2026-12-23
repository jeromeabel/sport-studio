import { addWeeks } from "./programme.ts";
import type { Programme, Seance } from "./schema.ts";

/**
 * `programme` : dans un programme en cours ou à venir, ou séance de tous les jours ;
 * `never` : jamais programmée ; `past` : seulement dans des programmes finis.
 */
export type SeanceUse = "programme" | "never" | "past";

const cites = (p: Pick<Programme, "blocks">, slug: string): boolean =>
  p.blocks.some((b) =>
    Object.values(b.days).some((d) => d?.items.some((i) => "seance" in i && i.seance === slug)),
  );

/** À quoi sert une séance aujourd'hui, pour ranger la liste. */
export function seanceUse(
  s: Pick<Seance, "slug" | "quick" | "daily" | "depart">,
  programmes: readonly Pick<Programme, "start" | "weeks" | "blocks">[],
  today: string,
): SeanceUse {
  if (s.quick || s.daily) return "programme";
  if (s.depart) return "never";
  const mine = programmes.filter((p) => cites(p, s.slug));
  if (mine.length === 0) return "never";
  return mine.some((p) => today < addWeeks(p.start, p.weeks)) ? "programme" : "past";
}
