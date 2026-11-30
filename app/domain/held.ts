import type { Bundle } from "./bundle.ts";
import type { JournalEntry } from "./journal.ts";
import { dayOf, dayStatus, programmeWeek, weekDates } from "./week.ts";

/**
 * Jour tenu : élément principal effectif fait (séance, séance légère `replaces`, activité cochée)
 * ou repos santé (`dayStatus` à `done`). Jour sans élément principal (repos, avant le début du
 * programme, pas de programme) : tenu si une séance ou une activité y est enregistrée.
 */
export function isHeldDay(date: string, entries: JournalEntry[], bundle: Bundle | null): boolean {
  const p = bundle?.programme ?? null;
  const plan = p && date >= p.start ? programmeWeek(p, date).plan.days[dayOf(date)] : undefined;
  const status = dayStatus({ date, today: date, start: null, plan, entries, bundle });
  if (status === "rest")
    return entries.some((e) => e.date === date && (e.kind === "seance" || e.kind === "activity"));
  return status === "done";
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
  const count = (dates: string[]) =>
    dates.filter((d) => isHeldDay(d, a.entries, a.bundle)).length;
  return {
    week: count(weekDates(a.today).filter((d) => d <= a.today)),
    month: count(datesBetween(`${a.today.slice(0, 8)}01`, a.today)),
  };
}

/** « 3 jours tenus cette semaine, 11 ce mois » : un fait, sans comparaison ; rien si tout est à 0. */
export function heldLine(c: HeldCounts): string | null {
  if (c.week === 0 && c.month === 0) return null;
  const days = c.week > 1 ? "jours tenus" : "jour tenu";
  return `${c.week} ${days} cette semaine, ${c.month} ce mois`;
}
