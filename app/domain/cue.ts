/** Les neuf mots du cadre des consignes, dans l'ordre (skill `catalogue`, « Décrire un exercice »). */
export const CUE_WORDS = [
  "Départ",
  "Pieds",
  "Jambes",
  "Hanches",
  "Dos",
  "Bras",
  "Regard",
  "Geste",
  "Souffle",
] as const;

export type CueWord = (typeof CUE_WORDS)[number];

export type CueParts = { word: CueWord | null; text: string };

/** « Dos : plat » → mot et texte ; toute autre consigne reste entière. */
export function cueParts(cue: string): CueParts {
  const at = cue.indexOf(":");
  const word = CUE_WORDS.find((w) => w === cue.slice(0, at).trim());
  const text = cue.slice(at + 1).trim();
  return at > 0 && word && text ? { word, text } : { word: null, text: cue };
}
