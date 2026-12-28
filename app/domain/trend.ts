/** Un endroit du corps par rapport à la fois d'avant, dit par l'utilisateur, jamais calculé. */
export const TRENDS = ["moins-bien", "pareil", "mieux"] as const;
export type Trend = (typeof TRENDS)[number];
export const TREND_TEXT: Record<Trend, string> = {
  "moins-bien": "Moins bien",
  pareil: "Pareil",
  mieux: "Mieux",
};
