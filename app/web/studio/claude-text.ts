/** Exercices cités par Claude : `[Nom](exercice:identifiant)`. */
const LINK = /\[([^\]]+)\]\(exercice:([a-z0-9-]+)\)/g;
/** Lien encore en train d'arriver, en fin de texte. */
const HALF = /\[([^\]]*)(?:\](?:\([^)]*)?)?$/;

/** Réponse à montrer (noms en gras) et exercices connus qu'elle cite, sans doublon. */
export function citedAnswer(
  text: string,
  known: (slug: string) => boolean,
): { body: string; slugs: string[] } {
  const slugs = [...text.matchAll(LINK)].map((m) => m[2]!).filter(known);
  return {
    body: text.replace(LINK, "**$1**").replace(HALF, "$1").trim(),
    slugs: [...new Set(slugs)],
  };
}

/** Texte à copier : les noms, sans la syntaxe des liens. */
export const plainAnswer = (text: string): string => text.replace(LINK, "$1").trim();
