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
/** Ligne de repère : même formule de hauteur que les points ; `label` = libellé de l'utilisateur, `text` = valeur courte. */
export type CurveLine = { height: number; label: string; text: string };
export type Curve = { points: CurvePoint[]; caption: string; lines: CurveLine[] };

const UNITS = {
  nombre: "En nombre de fois.",
  temps: "En secondes.",
  distance: "En kilomètres.",
  poids: "En kilos.",
  longueur: "En centimètres.",
} as const;

const short = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",");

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
  const marks = steps
    ? []
    : ((r as { lignes?: { valeur: number; libelle: string }[] }).lignes ?? []);
  const low = steps ? Math.min(1, ...values) : Math.min(...values, ...marks.map((l) => l.valeur));
  const high = steps
    ? Math.max(r.paliers.length, ...values)
    : Math.max(...values, ...marks.map((l) => l.valeur));
  const heightOf = (v: number) => (high === low ? 0.5 : (v - low) / (high - low));
  return {
    points: shown.map((e, i) => ({
      id: e.id,
      date: e.date,
      text: short(e.value),
      x: i / (shown.length - 1),
      height: heightOf(e.value),
    })),
    lines: marks.map((l) => ({
      height: heightOf(l.valeur),
      label: l.libelle,
      text: short(l.valeur),
    })),
    caption: steps ? `Hauteur = niveau, de ${low} à ${high}.` : UNITS[r.kind],
  };
}
