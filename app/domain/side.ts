import { z } from "zod";

export type Side = "G" | "D";

/** Partie du corps qui nomme le côté ; `*` : la place de « gauche » ou « droit ». */
const WORDS = {
  Appui: { text: "appui *", feminine: false },
  Bras: { text: "bras *", feminine: false },
  "Bras du haut": { text: "bras * en haut", feminine: false },
  Genou: { text: "genou *", feminine: false },
  "Genou avant": { text: "genou avant *", feminine: false },
  "Genou au sol": { text: "genou * au sol", feminine: false },
  Jambe: { text: "jambe *", feminine: true },
  "Jambe avant": { text: "jambe avant *", feminine: true },
  "Jambe arrière": { text: "jambe arrière *", feminine: true },
  "Jambe tendue": { text: "jambe * tendue", feminine: true },
} as const;
export type SideWord = keyof typeof WORDS;
export const SIDE_WORDS = Object.keys(WORDS) as [SideWord, ...SideWord[]];

/** Exercice fait d'un côté puis de l'autre : le mot du côté, et le côté que montre la 1re image. */
export const ExerciseSide = z
  .object({
    word: z.enum(SIDE_WORDS).optional(),
    shown: z.enum(["G", "D"]).optional(),
  })
  .strict();
export type ExerciseSide = z.infer<typeof ExerciseSide>;

/** « appui gauche », « jambe arrière droite » ; sans mot, « côté gauche ». */
export function sideLabel(side: Side, word?: SideWord): string {
  const { text, feminine } = word ? WORDS[word] : { text: "côté *", feminine: false };
  return text.replace("*", side === "G" ? "gauche" : feminine ? "droite" : "droit");
}

/** Image à retourner : elle montre un côté connu, et c'est l'autre qui travaille. */
export const isMirrored = (side: Side | null, shown: Side | undefined): boolean =>
  side !== null && shown !== undefined && side !== shown;
