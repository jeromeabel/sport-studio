import type { Exercise, Joint, Movement, Muscle } from "./schema.ts";

/** Libellés français des gestes de renfo (`movement`). */
export const MOVEMENT_LABELS: Record<Movement, string> = {
  pousser: "Pousser",
  tirer: "Tirer",
  cuisses: "Cuisses",
  "arriere-hanches": "Arrière des hanches",
  "tronc-face": "Tronc de face",
  "tronc-cote": "Tronc de côté",
  "tronc-rotation": "Tronc en rotation",
  mollets: "Mollets",
  "cotes-hanches": "Côtés des hanches",
  "rotation-epaule": "Rotation d'épaule",
};

export const MUSCLE_LABELS: Record<Muscle, string> = {
  poitrine: "poitrine",
  "haut-du-dos": "haut du dos",
  epaules: "épaules",
  bras: "bras",
  ventre: "ventre",
  flancs: "flancs",
  "bas-du-dos": "bas du dos",
  fessiers: "fessiers",
  "avant-cuisses": "avant des cuisses",
  ischios: "ischios",
  adducteurs: "adducteurs",
  "flechisseurs-hanche": "fléchisseurs de hanche",
  mollets: "mollets",
  nuque: "nuque",
};

export const JOINT_LABELS: Record<Joint, string> = {
  nuque: "nuque",
  epaules: "épaules",
  coudes: "coudes",
  poignets: "poignets",
  colonne: "colonne",
  hanches: "hanches",
  genoux: "genoux",
  chevilles: "chevilles",
};

/** Geste, muscles et articulations tels qu'ils partent au bundle : une clé absente le reste. */
export const bodyFields = (
  e: Pick<Exercise, "movement" | "muscles" | "joints">,
): Pick<Exercise, "movement" | "muscles" | "joints"> => ({
  ...(e.movement !== undefined && { movement: e.movement }),
  ...(e.muscles !== undefined && { muscles: e.muscles }),
  ...(e.joints?.length && { joints: e.joints }),
});
