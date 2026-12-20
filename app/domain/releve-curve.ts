import type { ReleveEntry } from "./journal.ts";
import { isOldMeasure, type Repere } from "./reperes.ts";

/** Au plus cinq points : au-delà, les dates se touchent sur un téléphone ; la liste garde le reste. */
export const CURVE_MAX = 5;

export type CurvePoint = {
  id: string;
  date: string;
  /** Valeur courte, sans unité (la légende la dit). */
  text: string;
  /** Place de gauche à droite, de 0 à 1 ; pas égaux, quel que soit l'écart entre les dates. */
  x: number;
  /** Hauteur, de 0 (bas) à 1 (haut). */
  height: number;
};
export type Curve = { points: CurvePoint[]; caption: string };

const UNITS = {
  nombre: "En nombre de fois.",
  temps: "En secondes.",
  distance: "En kilomètres.",
  poids: "En kilos.",
} as const;

/**
 * Courbe des derniers résultats d'un test (`releves` du plus ancien au plus récent) ; `null` avec
 * moins de deux résultats comparables. Niveaux : hauteur sur toute l'échelle, pour que le niveau se
 * lise. Nombres : du plus bas au plus haut résultat montré, sinon les petits écarts disparaissent.
 */
export function releveCurve(r: Repere, releves: readonly ReleveEntry[]): Curve | null {
  const shown = releves
    .filter((e) => !isOldMeasure(r, e) && e.mode !== "inconnu" && e.mode !== "passe")
    .slice(-CURVE_MAX);
  if (shown.length < 2) return null;

  const values = shown.map((e) => e.value);
  const steps = r.kind === "palier";
  const low = steps ? Math.min(1, ...values) : Math.min(...values);
  const high = steps ? Math.max(r.paliers.length, ...values) : Math.max(...values);
  return {
    points: shown.map((e, i) => ({
      id: e.id,
      date: e.date,
      text: String(Math.round(e.value * 10) / 10).replace(".", ","),
      x: i / (shown.length - 1),
      height: high === low ? 0.5 : (e.value - low) / (high - low),
    })),
    caption: steps ? `Hauteur = niveau, de ${low} à ${high}.` : UNITS[r.kind],
  };
}
