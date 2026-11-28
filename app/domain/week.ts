import type { Bundle } from "./bundle.ts";
import type { JournalEntry } from "./journal.ts";
import { DAYS, type Day, type DayItem, type DayPlan } from "./schema.ts";

export type BundleProgramme = NonNullable<Bundle["programme"]>;
export type WeekPlan = BundleProgramme["schedule"][number];

const DAY_MS = 86_400_000;

/** Jours depuis l'époque, calculés en UTC sur la date civile : insensible au changement d'heure. */
function dayNumber(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round(Date.UTC(y!, m! - 1, d!) / DAY_MS);
}

function fromDayNumber(n: number): string {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

/** Jour de la semaine (L→D) d'une date `AAAA-MM-JJ`. */
export function dayOf(date: string): Day {
  const index = (((dayNumber(date) + 3) % 7) + 7) % 7; // 1970-01-01 = jeudi
  return DAYS[index]!;
}

export function mondayOf(date: string): string {
  const n = dayNumber(date);
  return fromDayNumber(n - DAYS.indexOf(dayOf(date)));
}

/** Les 7 dates de la semaine de `today`, lundi → dimanche. */
export function weekDates(today: string): string[] {
  const monday = dayNumber(mondayOf(today));
  return DAYS.map((_, i) => fromDayNumber(monday + i));
}

/** Semaine du programme à `today`, bornée : avant → 1, après → dernière semaine. */
export function programmeWeek(
  p: BundleProgramme,
  today: string,
): { week: number; of: number; phase: "before" | "during" | "after"; plan: WeekPlan } {
  const elapsed = dayNumber(today) - dayNumber(p.start);
  const raw = Math.floor(elapsed / 7) + 1;
  const week = Math.min(Math.max(raw, 1), p.weeks);
  const phase = raw < 1 ? "before" : raw > p.weeks ? "after" : "during";
  const plan = p.schedule.find((w) => w.week === week) ?? p.schedule[0];
  if (!plan) throw new Error("programme sans semaine");
  return { week, of: p.weeks, phase, plan };
}

/** Élément principal : `main`, sinon le premier. */
export function principalItem(plan: DayPlan): DayItem | undefined {
  return plan.items.find((i) => i.main) ?? plan.items[0];
}

export function isItemDone(item: DayItem, date: string, entries: JournalEntry[]): boolean {
  return entries.some((e) => {
    if (e.date !== date) return false;
    if ("seance" in item) return e.kind === "seance" && e.seance === item.seance;
    return e.kind === "activity" && e.activity === item.activity;
  });
}

export type DayStatus = "rest" | "done" | "missed" | "today" | "upcoming";

/** Un jour avant `start` n'est jamais « manqué » ; `today` reste `today` (Commencer permis). */
export function dayStatus(a: {
  date: string;
  today: string;
  start: string | null;
  plan: DayPlan | undefined;
  entries: JournalEntry[];
}): DayStatus {
  const main = a.plan && principalItem(a.plan);
  if (!main) return "rest";
  if (isItemDone(main, a.date, a.entries)) return "done";
  if (a.date === a.today) return "today";
  if (a.date > a.today || (a.start !== null && a.date < a.start)) return "upcoming";
  return "missed";
}
