import type { Bundle } from "./bundle.ts";
import type { ConseilAnchor, ConseilSource } from "./conseil.ts";

export type ConseilPrefs = { all: boolean; moi: boolean; soignant: boolean; coach: boolean };
export type ConseilLine = { id: string; prefix: string; text: string };

const ORDER: Record<ConseilSource, number> = { soignant: 0, moi: 1, coach: 2 };

const sameAnchor = (a: ConseilAnchor, b: ConseilAnchor): boolean =>
  "exercice" in a
    ? "exercice" in b && a.exercice === b.exercice
    : "seance" in b && a.seance === b.seance;

const prefixOf = (c: Bundle["conseils"][number]): string =>
  c.source === "soignant"
    ? `Soignant · ${c.date.slice(8, 10)}/${c.date.slice(5, 7)}`
    : c.source === "moi"
      ? "Moi"
      : "Coach";

/**
 * Conseils à afficher à une ancre : ancre exacte, puis réglages, puis (étape en prudence) sans
 * `coach`, triés soignant > moi > coach puis du plus récent au plus ancien, coupés à `max`.
 */
export function conseilLines(
  conseils: Bundle["conseils"],
  anchor: ConseilAnchor,
  prefs: ConseilPrefs,
  opts: { caution?: boolean; max: number },
): ConseilLine[] {
  if (!prefs.all) return [];
  return conseils
    .filter((c) => sameAnchor(c.anchor, anchor))
    .filter((c) => prefs[c.source])
    .filter((c) => !(opts.caution && c.source === "coach"))
    .toSorted((a, b) => ORDER[a.source] - ORDER[b.source] || b.date.localeCompare(a.date))
    .slice(0, opts.max)
    .map((c) => ({ id: c.id, prefix: prefixOf(c), text: c.text }));
}
