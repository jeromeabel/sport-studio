import { z } from "zod";
import { Pain } from "./journal.ts";

/**
 * Une seule échelle partout : 0 à 10, dite « numérique ». Les mots sont ceux du tableau de la HAS
 * (0 aucune, 1 à 3 faible, 4 et 5 modérée, 6 et 7 intense, 8 à 10 insupportable).
 */
export const PAIN_WORDS = ["Aucune", "Faible", "Modérée", "Intense", "Insupportable"] as const;
export type PainBand = 0 | 1 | 2 | 3 | 4;

/** Une vieille note dit parfois « petites » ou « fortes » : un mot, jamais un chiffre inventé. */
const LEVELS = ["faible", "moderee", "intense"] as const;
export const Intensity = z.union([Pain, z.enum(LEVELS)]);
export type Intensity = z.infer<typeof Intensity>;

export function painBand(i: Intensity): PainBand {
  if (typeof i === "string") return (LEVELS.indexOf(i) + 1) as PainBand;
  return i === 0 ? 0 : i <= 3 ? 1 : i <= 5 ? 2 : i <= 7 ? 3 : 4;
}
export const painWord = (i: Intensity): string => PAIN_WORDS[painBand(i)];
export const intensityText = (i: Intensity): string =>
  typeof i === "string" ? painWord(i) : `${painWord(i)}, ${i} sur 10`;
