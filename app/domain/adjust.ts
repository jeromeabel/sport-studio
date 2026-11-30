import { deepEqualDose, formatDose } from "./dose-view.ts";
import { low } from "./journal.ts";
export { adjustStep } from "./player.ts";
import type { Dose, Range } from "./schema.ts";

export const ADJUST_KEYS = ["sets", "reps", "hold", "duration", "rest"] as const;
export type AdjustKey = (typeof ADJUST_KEYS)[number];

export type AdjustField = {
  key: AdjustKey;
  label: string;
  step: number;
  min: number;
  value: number;
};

const META: Record<AdjustKey, { label: string; step: number; min: number }> = {
  sets: { label: "Séries", step: 1, min: 1 },
  reps: { label: "Répétitions", step: 1, min: 1 },
  hold: { label: "Tenu (s)", step: 5, min: 5 },
  duration: { label: "Durée (s)", step: 30, min: 30 },
  rest: { label: "Repos (s)", step: 5, min: 5 },
};

/** Un champ réglable par valeur présente dans la dose ; borne basse pour un intervalle. */
export function adjustFields(dose: Dose | undefined): AdjustField[] {
  if (!dose) return [];
  return ADJUST_KEYS.flatMap((key) => {
    const v = dose[key] as Range | undefined;
    return v === undefined ? [] : [{ key, ...META[key], value: low(v) }];
  });
}

/**
 * Dose ajustée : un champ resté à la borne basse prévue garde sa valeur prévue (intervalle
 * conservé) ; un champ changé devient un nombre.
 */
export function applyValues(planned: Dose, values: Partial<Record<AdjustKey, number>>): Dose {
  const out: Dose = { ...planned };
  for (const key of ADJUST_KEYS) {
    const v = values[key];
    const p = planned[key] as Range | undefined;
    if (v === undefined || p === undefined || v === low(p)) continue;
    (out as Record<AdjustKey, number>)[key] = v;
  }
  return out;
}

/** « Prévu : 3 × 10 rép. → Ajusté : 2 × 10 rép. ». */
export const adjustPreview = (planned: Dose, adjusted: Dose): string =>
  `Prévu : ${formatDose(planned)} → Ajusté : ${formatDose(adjusted)}`;

/** Un ajustement qui redonne la dose prévue n'est pas un ajustement. */
export const isNoChange = (planned: Dose, adjusted: Dose): boolean =>
  deepEqualDose(planned, adjusted);
