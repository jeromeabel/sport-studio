import type { Bundle } from "./bundle.ts";
import type { JournalEntry, ReleveEntry } from "./journal.ts";
import { releveCurve, type Curve } from "./releve-curve.ts";
import { isOldMeasure, isSided, palierText, relevesOf, valueText, type Repere } from "./reperes.ts";

export type KeyTile = {
  repere: Repere;
  /** « 59,4 kg », « 3,2 km », « Niveau 3 / 4 » ; `null` : jamais noté. */
  value: string | null;
  curve: Curve | null;
  /** « −0,6 depuis le départ », libellé du niveau, « côté le moins haut », ou `null`. */
  line: string | null;
};

const NBSP = "\u00a0";

/** Résultats comparables : ceux de `releveCurve`, sans les réponses de départ déclarées. */
const kept = (r: Repere, releves: readonly ReleveEntry[]): ReleveEntry[] =>
  releves.filter(
    (e) =>
      !e.removed &&
      !isOldMeasure(r, e) &&
      e.mode !== "inconnu" &&
      e.mode !== "passe" &&
      e.mode !== "declare",
  );

/**
 * Écart depuis le premier résultat daté de `start` ou après ; `null` avec moins de deux résultats
 * depuis `start`. Sans unité ni mot qui juge.
 */
export function gapText(r: Repere, releves: readonly ReleveEntry[], start: string): string | null {
  const since = kept(r, releves).filter((e) => e.date >= start);
  if (since.length < 2) return null;
  // Dixièmes entiers : 59,4 − 60 doit valoir −0,6.
  const diff = Math.round(since.at(-1)!.value * 10) - Math.round(since[0]!.value * 10);
  if (diff === 0) return "Comme au départ";
  const abs = Math.abs(diff) / 10;
  const body =
    r.kind === "poids" || r.kind === "distance" || r.kind === "longueur"
      ? abs.toFixed(1).replace(".", ",")
      : String(Math.round(abs));
  return `${diff < 0 ? "\u2212" : "+"}${body}${NBSP}depuis le départ`;
}

export function keyTiles(a: {
  bundle: Bundle | null;
  entries: readonly JournalEntry[];
}): KeyTile[] {
  const { bundle } = a;
  const keys = bundle?.programme?.keys;
  if (!bundle || !keys) return [];
  const start = bundle.programme?.start ?? null;
  return keys.flatMap((slug): KeyTile[] => {
    const r = bundle.reperes?.find((x) => x.slug === slug);
    if (!r) return [];
    const results = kept(r, relevesOf(a.entries, slug));
    const last = results.at(-1);
    if (!last) return [{ repere: r, value: null, curve: null, line: null }];
    const value =
      r.kind === "palier" ? `Niveau ${last.value} / ${r.paliers.length}` : valueText(r, last.value);
    const line =
      r.kind === "palier"
        ? isSided(r)
          ? "côté le moins haut"
          : palierText(r, last.value - 1) || null
        : start
          ? gapText(r, results, start)
          : null;
    return [{ repere: r, value, curve: releveCurve(r, results), line }];
  });
}
