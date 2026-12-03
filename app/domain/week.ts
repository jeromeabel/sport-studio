import type { Bundle } from "./bundle.ts";
import type { ImprevuEntry, JournalEntry } from "./journal.ts";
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

/** `AAAA-MM-JJ` d'un vrai jour du calendrier. */
export function isDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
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

/** Semaine du programme à `date` ; `null` sans programme ou hors de ses semaines. */
export function weekAt(p: BundleProgramme | null | undefined, date: string): number | null {
  if (!p) return null;
  const w = programmeWeek(p, date);
  return w.phase === "during" ? w.week : null;
}

/** Élément principal : `main`, sinon le premier. */
export function principalItem(plan: DayPlan): DayItem | undefined {
  return plan.items.find((i) => i.main) ?? plan.items[0];
}

/** Imprévu posé sur une séance un jour donné ; s'il y en a plusieurs, le dernier l'emporte. */
export function imprevuFor(
  entries: JournalEntry[],
  date: string,
  seance: string,
): ImprevuEntry | undefined {
  return entries.findLast(
    (e): e is ImprevuEntry => e.kind === "imprevu" && e.date === date && e.seance === seance,
  );
}

/**
 * Séance faite ce jour-là par une séance (elle-même ou une séance à sa place). Une activité
 * `replaces` n'en est pas : après elle, « La mettre <jour> » doit encore décaler la séance (R10).
 */
const seanceDoneOn = (seance: string, date: string, entries: JournalEntry[]): boolean =>
  entries.some(
    (e) => e.kind === "seance" && e.date === date && (e.seance === seance || e.replaces === seance),
  );

/** Élément du jour, éventuellement décalé d'un autre jour (`movedFrom` = date d'origine). */
export type DayItemView = DayItem & { movedFrom?: string };

/**
 * Éléments du programme + séances décalées vers ce jour (imprévus `moved`, séance encore au
 * bundle, pas déjà faite par une séance à son jour d'origine). Sans `main` au programme, la première décalée devient l'élément principal.
 */
export function effectiveItems(
  plan: DayPlan | undefined,
  date: string,
  entries: JournalEntry[],
  bundle: Bundle | null,
): DayItemView[] {
  const items: DayItemView[] = plan?.items ?? [];
  const moved = entries.filter(
    (e): e is ImprevuEntry =>
      e.kind === "imprevu" &&
      e.choice === "moved" &&
      e.to === date &&
      !!bundle?.seances.some((s) => s.slug === e.seance) &&
      !seanceDoneOn(e.seance, e.date, entries),
  );
  if (moved.length === 0) return items;
  const hasMain = items.some((i) => i.main);
  return [
    ...items,
    ...moved.map((e, i) => ({
      seance: e.seance,
      ...(!hasMain && i === 0 && { main: true }),
      movedFrom: e.date,
    })),
  ];
}

/** La séance est l'élément principal effectif (programme ou décalée) de ce jour-là. */
export function isPrincipalSeance(
  bundle: Bundle,
  date: string,
  entries: JournalEntry[],
  seance: string,
): boolean {
  if (!bundle.programme) return false;
  const plan = programmeWeek(bundle.programme, date).plan.days[dayOf(date)];
  const main = principalItem({ items: effectiveItems(plan, date, entries, bundle) });
  return !!main && "seance" in main && main.seance === seance;
}

/**
 * L'entrée vise l'activité de l'élément : même `activity` si l'élément en a une, sinon même
 * libellé (activité libre, sans `activity`).
 */
export function sameActivity(
  e: { activity?: string; label?: string },
  item: { activity?: string; label: string },
): boolean {
  return item.activity !== undefined ? e.activity === item.activity : e.label === item.label;
}

/** Élément : fait ce jour-là, ou remplacé par une séance ou une activité faite (`replaces` = slug de séance ou identifiant d'activité). */
export function isItemDone(item: DayItem, date: string, entries: JournalEntry[]): boolean {
  return entries.some((e) => {
    if (e.date !== date) return false;
    if ("seance" in item)
      return (
        (e.kind === "seance" && e.status !== "stopped" && e.seance === item.seance) ||
        (((e.kind === "seance" && e.status !== "stopped") || e.kind === "activity") &&
          e.replaces === item.seance)
      );
    return (
      (e.kind === "activity" && sameActivity(e, item)) ||
      (e.kind === "seance" && e.status !== "stopped" && e.replaces === item.activity) ||
      (e.kind === "activity" && e.replaces === item.activity)
    );
  });
}

export type DayStatus = "rest" | "done" | "missed" | "today" | "upcoming" | "changed";

/**
 * Un jour avant `start` n'est jamais « manqué » ; `today` reste `today` (Commencer permis).
 * Imprévu sur l'élément principal non fait : toujours `changed` (repos santé compris, ce n'est
 * plus un jour tenu), jamais manqué. Jour sans élément principal : `done` s'il porte une activité
 * ou une séance qui n'est pas `quick` (bundle absent : toute séance compte), sinon `rest`.
 */
export function dayStatus(a: {
  date: string;
  today: string;
  start: string | null;
  plan: DayPlan | undefined;
  entries: JournalEntry[];
  bundle: Bundle | null;
}): DayStatus {
  const main = principalItem({ items: effectiveItems(a.plan, a.date, a.entries, a.bundle) });
  // Jour sans élément principal : tenu s'il porte une activité ou une séance hors accès rapide
  // (une petite séance compte, une pause bureau seule non).
  if (!main) {
    const quick = new Set(a.bundle?.seances.filter((s) => s.quick).map((s) => s.slug));
    return a.entries.some(
      (e) =>
        e.date === a.date &&
        (e.kind === "activity" ||
          (e.kind === "seance" && e.status !== "stopped" && !quick.has(e.seance))),
    )
      ? "done"
      : "rest";
  }
  if (isItemDone(main, a.date, a.entries)) return "done";
  const imprevu = "seance" in main ? imprevuFor(a.entries, a.date, main.seance) : undefined;
  if (imprevu) return "changed";
  if (a.date === a.today) return "today";
  if (a.date > a.today || (a.start !== null && a.date < a.start)) return "upcoming";
  return "missed";
}

/** Clé d'un jour de la semaine : son élément principal effectif. */
export type WeekKey = { date: string; item: DayItemView; done: boolean };

/**
 * « Ce qui compte » : l'élément principal effectif de chaque jour de la semaine de `today`
 * (programme ou séance décalée), à partir du début du programme ; `done` = jour tenu ; les autres éléments sont optionnels (comptés seulement).
 */
export function weekKeys(a: { bundle: Bundle | null; entries: JournalEntry[]; today: string }): {
  keys: WeekKey[];
  optional: number;
} {
  const p = a.bundle?.programme;
  if (!p) return { keys: [], optional: 0 };
  const keys: WeekKey[] = [];
  let optional = 0;
  for (const date of weekDates(a.today)) {
    if (date < p.start) continue; // avant le début du programme : pas de clé
    const plan = programmeWeek(p, date).plan.days[dayOf(date)];
    const items = effectiveItems(plan, date, a.entries, a.bundle);
    const main = principalItem({ items });
    if (!main) continue;
    // Même définition que le jour tenu : élément principal fait, ou séance légère `replaces`.
    const status = dayStatus({
      date,
      today: date,
      start: null,
      plan,
      entries: a.entries,
      bundle: a.bundle,
    });
    keys.push({ date, item: main, done: status === "done" });
    optional += items.length - 1;
  }
  return { keys, optional };
}
