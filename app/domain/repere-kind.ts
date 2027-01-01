export const REPERE_KINDS = ["nombre", "temps", "distance", "poids", "longueur", "palier"] as const;
export type RepereKind = (typeof REPERE_KINDS)[number];
