// Familles d'activité physique des repères de santé publique (OMS, Santé publique France, NHS) :
// endurance, renforcement musculaire, souplesse, équilibre. Le type d'un exercice est plus fin
// (la souplesse active, `mobilite`, se fait avant l'effort ; la passive, `souplesse`, après) ; la
// famille s'en déduit, elle n'est jamais saisie.
import type { ExerciseType } from "./schema.ts";

export const FAMILLES = ["endurance", "renforcement", "souplesse", "equilibre"] as const;
export type Famille = (typeof FAMILLES)[number];

const FAMILLE_OF: Record<ExerciseType, Famille> = {
  cardio: "endurance",
  renfo: "renforcement",
  mobilite: "souplesse",
  souplesse: "souplesse",
  equilibre: "equilibre",
};

export const familleOf = (type: ExerciseType): Famille => FAMILLE_OF[type];

export const FAMILLE_LABEL: Record<Famille, string> = {
  endurance: "Endurance",
  renforcement: "Renforcement",
  souplesse: "Souplesse",
  equilibre: "Équilibre",
};
