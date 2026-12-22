import type { ProgrammeProposition } from "../../domain/proposition";

const MONTHS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

const dayMonth = (day: number, month: number): string =>
  `${day === 1 ? "1er" : day} ${MONTHS[month]}`;

/** `AAAA-MM-JJ` → « 2 décembre », « 1er décembre ». */
export const longDate = (iso: string): string =>
  dayMonth(Number(iso.slice(8, 10)), Number(iso.slice(5, 7)) - 1);

const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/**
 * « Programme proposé · 2 décembre · 6 semaines » (complet) ou « Bloc suivant proposé · … » (suite ;
 * semaines des blocs proposés seulement).
 */
export function programmePropositionLine(p: ProgrammeProposition): string {
  const blocks = p.complet?.blocks ?? p.suite?.blocks ?? [];
  const weeks = blocks.reduce((n, b) => n + b.weeks, 0);
  const what = p.complet ? "Programme proposé" : "Bloc suivant proposé";
  return `${what} · ${longDate(p.date)} · ${plural(weeks, "semaine", "semaines")}`;
}
