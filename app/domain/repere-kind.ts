export const REPERE_KINDS = ["nombre", "temps", "distance", "poids", "palier"] as const;
export type RepereKind = (typeof REPERE_KINDS)[number];
