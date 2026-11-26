import { Dose, type Range } from "./schema";

const NUM = String.raw`(\d+)(?:\s*(?:–|-|à)\s*(\d+))?`;
const UNIT = String.raw`(s|min)(?![a-zà-ÿ])`;
const SETS_RE = new RegExp(`${NUM}\\s*×\\s*${NUM}(?:\\s*${UNIT})?`, "i");
const UNIT_RE = new RegExp(`${NUM}\\s*${UNIT}`, "i");
const REPS_RE = new RegExp(`${NUM}\\s*rép`, "i");
const SIDE_COUNT_RE = new RegExp(`${NUM}\\s*/\\s*côté`, "i");
const SIDE_RE = /\/\s*côté/i;
const REST_RE = /repos\s+(\d+)\s*s(?![a-zà-ÿ])/i;

const range = (a: string, b: string | undefined, factor = 1): Range => {
  const lo = Number(a) * factor;
  if (b === undefined) return lo;
  const hi = Number(b) * factor;
  return hi > lo ? [lo, hi] : lo;
};

const seconds = (unit: string): number => (unit.toLowerCase() === "min" ? 60 : 1);

const parseSegment = (segment: string): Dose | undefined => {
  const side = SIDE_RE.test(segment);
  const withSide = (dose: Dose): Dose => (side ? { ...dose, side: true } : dose);

  const sets = SETS_RE.exec(segment);
  if (sets) {
    const [, s1, s2, v1, v2, unit] = sets;
    if (unit === undefined) {
      return withSide({ sets: range(s1!, s2), reps: range(v1!, v2) });
    }
    return withSide({ sets: range(s1!, s2), hold: range(v1!, v2, seconds(unit)) });
  }
  const timed = UNIT_RE.exec(segment);
  if (timed) {
    const [, a, b, unit] = timed;
    const value = range(a!, b, seconds(unit!));
    return withSide(unit!.toLowerCase() === "min" ? { duration: value } : { hold: value });
  }
  const reps = REPS_RE.exec(segment);
  if (reps) return withSide({ reps: range(reps[1]!, reps[2]) });
  const perSide = SIDE_COUNT_RE.exec(segment);
  if (perSide) return { reps: range(perSide[1]!, perSide[2]), side: true };
  return undefined;
};

/** Lit un texte de dose libre ; `undefined` si rien n'est reconnu (le minuteur fera « Fait »). */
export const parseDose = (detail: string, phaseSubtitle?: string): Dose | undefined => {
  const dose = detail
    .split(/\s·\s|\sou\s/)
    .map(parseSegment)
    .find((d) => d !== undefined);
  if (!dose) return undefined;
  const rest = phaseSubtitle ? REST_RE.exec(phaseSubtitle) : null;
  const restSeconds = rest ? Number(rest[1]) : 0;
  const full = dose.sets !== undefined && restSeconds > 0 ? { ...dose, rest: restSeconds } : dose;
  return Dose.safeParse(full).success ? full : undefined;
};
