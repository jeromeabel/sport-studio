/** Texte sans diacritiques (é → e), casse conservée. */
export const stripAccents = (s: string): string => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

/** `AAAA-MM-JJ` → `JJ/MM/AAAA`. */
export const ddmmyyyy = (iso: string): string =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
