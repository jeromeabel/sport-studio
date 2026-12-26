import type { Range } from "./schema.ts";

/** Nom → slug `[a-z0-9-]+` : accents retirés, œ/æ développés, tirets de bord retirés. */
export function slugify(name: string): string {
  return name
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const INT = /^\d+$/;

/** `12` → 12 ; `8-12` / `8–12` → [8, 12] ; vide → absent ; le reste est une erreur de champ. */
export function parseRangeInput(
  text: string,
): { ok: true; value: Range | undefined } | { ok: false; error: string } {
  const t = text.trim();
  if (t === "") return { ok: true, value: undefined };
  const parts = t.split(/\s*[-–]\s*/);
  if (parts.length > 2 || !parts.every((p) => INT.test(p))) {
    return { ok: false, error: "Saisir un entier (12) ou un intervalle (8-12)." };
  }
  const nums = parts.map(Number);
  if (nums.some((n) => n < 1)) return { ok: false, error: "La valeur doit être supérieure à 0." };
  if (nums.length === 1) return { ok: true, value: nums[0] };
  if (nums[0] >= nums[1]) {
    return { ok: false, error: "L'intervalle doit être croissant (8-12, pas 12-8)." };
  }
  return { ok: true, value: [nums[0], nums[1]] };
}

export function formatRangeInput(r: Range | undefined): string {
  if (r === undefined) return "";
  return typeof r === "number" ? String(r) : `${r[0]}-${r[1]}`;
}

/** `slug.png` si libre, sinon `slug-2.png`, `slug-3.png`… */
export function nextImageName(slug: string, taken: string[]): string {
  const used = new Set(taken);
  if (!used.has(`${slug}.png`)) return `${slug}.png`;
  let n = 2;
  while (used.has(`${slug}-${n}.png`)) n++;
  return `${slug}-${n}.png`;
}

/** Un bloc coupé en deux renumérote les suivants : la même erreur y reste la même. */
const errorKey = (e: string): string => e.replace(/ : bloc \d+ : /, " : bloc : ");

/** Erreurs présentes après et absentes avant. */
export function newErrors(before: string[], after: string[]): string[] {
  const known = new Set(before.map(errorKey));
  return after.filter((e) => !known.has(errorKey(e)));
}
