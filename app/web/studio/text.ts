/** Texte sans diacritiques (é → e), casse conservée. */
export const stripAccents = (s: string): string => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

/** `AAAA-MM-JJ` → `JJ/MM/AAAA`. */
export const ddmmyyyy = (iso: string): string =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Erreurs de `checkStudio` qui nomment la note : chemin entier, borné (début ou espace avant ;
 * espace, `:`, `,` ou fin après). `catalogue/abc.md` ne compte pas pour `catalogue/ab.md`, ni
 * `data/catalogue/ab.md` pour `catalogue/ab.md` ; « en double : A et B » compte pour A et B.
 */
export const errorsFor = (errors: readonly string[], path: string): string[] => {
  const re = new RegExp(`(?:^|\\s)${escapeRe(path)}(?=[\\s:,]|$)`);
  return errors.filter((e) => re.test(e));
};
