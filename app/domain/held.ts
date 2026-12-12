import type { Bundle } from "./bundle.ts";
import type { JournalEntry } from "./journal.ts";
import { dayOf, dayStatus, programmeWeek, weekDates } from "./week.ts";

/**
 * Jour tenu : élément principal effectif fait (séance, séance légère `replaces`, activité cochée)
 * (`dayStatus` à `done`). Un imprévu, repos santé compris, n'est pas un jour tenu. Jour sans
 * élément principal (repos, avant le début du programme, pas de programme) : tenu si une activité
 * ou une séance hors accès rapide y est enregistrée.
 */
export function isHeldDay(date: string, entries: JournalEntry[], bundle: Bundle | null): boolean {
  const p = bundle?.programme ?? null;
  const pw = p ? programmeWeek(p, date) : null;
  const plan = pw?.phase === "during" ? pw.plan.days[dayOf(date)] : undefined;
  return dayStatus({ date, today: date, start: null, plan, entries, bundle }) === "done";
}

function shift(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Jours de `from` à `to` inclus. */
function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = shift(d, 1)) out.push(d);
  return out;
}

export type HeldCounts = { week: number; month: number };

/** Jours tenus de lundi à aujourd'hui, et du 1er du mois à aujourd'hui ; jamais le futur. */
export function heldCounts(a: {
  bundle: Bundle | null;
  entries: JournalEntry[];
  today: string;
}): HeldCounts {
  const count = (dates: string[]) => dates.filter((d) => isHeldDay(d, a.entries, a.bundle)).length;
  return {
    week: count(weekDates(a.today).filter((d) => d <= a.today)),
    month: count(datesBetween(`${a.today.slice(0, 8)}01`, a.today)),
  };
}

const MONTH_NAMES = [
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
const monthName = (month: string) => MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? "";
const daysHeld = (n: number) => `${n} ${n > 1 ? "jours tenus" : "jour tenu"}`;

/**
 * « 3 jours tenus cette semaine · 11 en décembre » : un fait, sans comparaison ; rien si tout est
 * à 0. `month` (`AAAA-MM`) nomme le mois compté.
 */
export function heldLine(c: HeldCounts, month: string): string | null {
  if (c.week === 0 && c.month === 0) return null;
  return `${daysHeld(c.week)} cette semaine · ${c.month} en ${monthName(month)}`;
}

/**
 * Ligne de régularité du mois affiché au calendrier : le mois courant (ou aucun) → semaine et
 * mois ; un mois passé → ce mois seul (« 5 jours tenus en novembre ») ; un mois à venir → rien.
 */
export function heldLineFor(a: {
  bundle: Bundle | null;
  entries: JournalEntry[];
  today: string;
  month?: string;
}): string | null {
  const current = a.today.slice(0, 7);
  const month = a.month ?? current;
  if (month === current) return heldLine(heldCounts(a), current);
  if (month > current) return null;
  const n = a.entries.length
    ? datesBetween(`${month}-01`, `${month}-31`).filter(
        (d) => d.slice(0, 7) === month && isHeldDay(d, a.entries, a.bundle),
      ).length
    : 0;
  return n === 0 ? null : `${daysHeld(n)} en ${monthName(month)}`;
}

/** « 2 jours tenus sur 4 » : le cap de la semaine, en un fait. */
export const capText = (c: { held: number; planned: number }): string =>
  `${daysHeld(c.held)} sur ${c.planned}`;

/** « Décembre : 5 jours tenus », compté du 1er à aujourd'hui. */
export function heldMonthText(month: number, date: string): string {
  const name = monthName(date.slice(0, 7));
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} : ${daysHeld(month)}`;
}
