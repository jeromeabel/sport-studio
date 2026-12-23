import { formatDose } from "../../../../domain/dose-view";
import { fold } from "../../../../domain/exercise-filter";
import type { Dose, Range } from "../../../../domain/schema";

/** Dose d'une rangée, à lire d'un coup d'œil : « 3 × 12 · repos 60 s », « 10 rép. ». */
export function rowDose(dose: Dose | undefined): string {
  if (!dose) return "";
  const { sets, rest, ...main } = dose;
  const many = sets !== undefined && sets !== 1;
  const text = formatDose({ ...main, ...(many ? { sets } : {}), ...(rest ? { rest } : {}) });
  return many ? text.replace(" rép.", "") : text;
}

const NUMBER = String.raw`(\d+(?:-\d+)?)`;
const SECONDS = String.raw`s|sec\.?|secondes?`;
const MINUTES = String.raw`min\.?|minutes?`;
const DETAIL = new RegExp(
  `^(?:${NUMBER} ?(?:x|series? (?:de )?) ?)?` +
    `${NUMBER} ?(reps?\\.?|repetitions?|${SECONDS}|${MINUTES})?(?: tenue?s?)?` +
    `( ?(?:/|par|de chaque|chaque) ?cotes?)?` +
    `(?: (?:de )?repos ${NUMBER} ?(${SECONDS}|${MINUTES})?)?$`,
);

const same = (text: string, value: Range | undefined, factor = 1): boolean => {
  if (value === undefined) return false;
  const [a, b = a] = text.split("-").map((n) => Number(n) * factor);
  const [low, high] = typeof value === "number" ? [value, value] : value;
  return a === low && b === high;
};
const factorOf = (unit: string | undefined): number => (unit?.startsWith("min") ? 60 : 1);

/** Le texte écrit à la main ne dit-il rien de plus que la dose ? Au moindre doute : non. */
export function repeatsDose(detail: string, dose: Dose | undefined): boolean {
  if (!dose) return false;
  const text = fold(detail)
    .replaceAll("×", "x")
    .replace(/(\d)\s*(?:[-–—]|a)\s*(?=\d)/g, "$1-")
    .replace(/[·,;()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const m = DETAIL.exec(text);
  if (!m) return false;
  const [, sets, value, unit, side, rest, restUnit] = m;
  if (sets && !same(sets, dose.sets ?? 1)) return false;
  if (side && !dose.side) return false;
  if (rest && !same(rest, dose.rest, factorOf(restUnit))) return false;
  if (!unit) return sets !== undefined && same(value!, dose.reps);
  if (unit.startsWith("rep")) return same(value!, dose.reps);
  return same(value!, dose.hold ?? dose.duration, factorOf(unit));
}

/** Ce que le détail dit de plus que la dose : « 3 × 12, dos droit » → « dos droit » ; sinon rien. */
export function extraDetail(detail: string | undefined, dose: Dose | undefined): string {
  const whole = detail?.trim() ?? "";
  if (!whole || repeatsDose(whole, dose)) return "";
  // Morceaux et séparateurs alternés : on ôte ceux qui redisent la dose, le reste est gardé tel quel.
  const parts = whole.split(/(\s*[·;]\s*|,\s+)/);
  let out = "";
  for (let i = 0; i < parts.length; i += 2) {
    if (!parts[i] || repeatsDose(parts[i]!, dose)) continue;
    out += (out ? (parts[i - 1] ?? "") : "") + parts[i];
  }
  return out;
}
