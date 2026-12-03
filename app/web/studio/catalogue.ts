import type { EXERCISE_TYPES } from "../../domain/schema";

/** Même règle que `notePath` côté serveur (app/node/studio-state.ts). */
export const exercisePath = (slug: string, priv: boolean): string =>
  `${priv ? "data/catalogue" : "catalogue"}/${slug}.md`;

export const TYPE_LABELS: Record<(typeof EXERCISE_TYPES)[number], string> = {
  renfo: "Renfo",
  mobilite: "Mobilité",
  souplesse: "Souplesse",
  bureau: "Bureau",
  kine: "Kiné",
  cardio: "Cardio",
  equilibre: "Équilibre",
};
