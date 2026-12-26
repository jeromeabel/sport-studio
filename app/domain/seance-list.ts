import { hasTests } from "./bilan-days.ts";
import { estimateMinutes } from "./minutes.ts";
import { planName, sorteOf, weekMinutes, type PlanContext, type Sorte } from "./plan-grid.ts";
import { resolveSchedule, type ResolvedWeek } from "./programme.ts";
import {
  DAYS,
  type Day,
  type DayItem,
  type Exercise,
  type Programme,
  type Seance,
} from "./schema.ts";

/** Sans plan en cours, toutes les séances sont « hors du plan ». */
export type ListContext = { programme: Programme | null; seances: Seance[]; exercises: Exercise[] };
export type ListEntry = {
  /** `null` : une activité (vélo, course), qui n'a pas de note de séance. */
  slug: string | null;
  item: DayItem;
  name: string;
  /** `null` aussi pour un bilan : il mesure, il n'entraîne pas. */
  sorte: Sorte | null;
  tests: boolean;
  minutes: string | null;
  /** « Lundi, jeudi, semaines 2 à 6 » ; `null` hors du plan. */
  when: string | null;
  /** Son premier jour dans le plan ; `null` pour une séance quotidienne ou hors du plan. */
  first: { week: number; day: Day } | null;
};

const FULL: Record<Day, string> = {
  lun: "lundi",
  mar: "mardi",
  mer: "mercredi",
  jeu: "jeudi",
  ven: "vendredi",
  sam: "samedi",
  dim: "dimanche",
};
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const keyOf = (i: DayItem): string => ("seance" in i ? `s:${i.seance}` : `a:${i.activity}`);

export function weeksText(weeks: number[], total: number): string {
  if (weeks.length >= total) return "";
  if (weeks.length === 1) return `, semaine ${weeks[0]}`;
  const last = weeks.at(-1)!;
  const follow = last - weeks[0]! === weeks.length - 1;
  return follow
    ? `, semaines ${weeks[0]} à ${last}`
    : `, semaines ${weeks.slice(0, -1).join(", ")} et ${last}`;
}

/** L'ordre et la durée viennent du programme résolu, donc des ajouts et exceptions compris. */
export function seanceList(c: ListContext): { inPlan: ListEntry[]; outside: ListEntry[] } {
  const base: PlanContext = { ...c, programme: c.programme as Programme };
  const weeks = c.programme ? resolveSchedule(c.programme, c.seances).weeks : [];
  const seen = new Map<
    string,
    { item: DayItem; days: Set<Day>; weeks: Set<number>; at: ResolvedWeek }
  >();
  for (const day of DAYS)
    for (const w of weeks)
      for (const item of w.days[day]?.items ?? []) {
        const known = seen.get(keyOf(item));
        if (!known)
          seen.set(keyOf(item), { item, days: new Set([day]), weeks: new Set([w.week]), at: w });
        else {
          known.days.add(day);
          known.weeks.add(w.week);
          if (w.week < known.at.week) known.at = w;
        }
      }

  const seanceBy = new Map(c.seances.map((s) => [s.slug, s]));
  const inPlan: ListEntry[] = [];
  const daily: ListEntry[] = [];
  const entry = (
    s: Seance,
    minutes: number,
    when: string | null,
    first: ListEntry["first"] = null,
  ): ListEntry => {
    const item: DayItem = { seance: s.slug };
    const tests = hasTests(s);
    return {
      slug: s.slug,
      item,
      name: planName(s),
      sorte: tests ? null : sorteOf(item, base),
      tests,
      minutes: `${minutes} min`,
      when,
      first,
    };
  };
  for (const { item, days, weeks: on, at } of seen.values()) {
    const ordered = DAYS.filter((d) => days.has(d));
    const when =
      capital(ordered.map((d) => FULL[d]).join(", ")) +
      weeksText(
        [...on].sort((a, b) => a - b),
        weeks.length,
      );
    const first = {
      week: at.week,
      day: DAYS.find((d) => at.days[d]?.items.includes(item)) ?? ordered[0]!,
    };
    if (!("seance" in item)) {
      const [min, max] = item.minutes ?? [];
      const minutes = min === undefined ? null : min === max ? `${min} min` : `${min} à ${max} min`;
      inPlan.push({
        slug: null,
        item,
        name: item.label,
        sorte: sorteOf(item, base),
        tests: false,
        minutes,
        when,
        first,
      });
      continue;
    }
    const s = seanceBy.get(item.seance);
    if (s && !s.daily) inPlan.push(entry(s, weekMinutes(s, at, ordered[0]!), when, first));
  }
  if (c.programme)
    for (const s of c.seances) if (s.daily) daily.push(entry(s, estimateMinutes(s), "Chaque jour"));

  const placed = new Set([...inPlan, ...daily].map((x) => x.slug));
  return {
    inPlan: [...inPlan, ...daily],
    outside: c.seances
      .filter((s) => !placed.has(s.slug))
      .map((s) => entry(s, estimateMinutes(s), null)),
  };
}

/** Semaine dont on montre les doses : celle en cours si elle porte la séance, sinon la première. */
export function weekShown(c: ListContext, slug: string, current: number | null): number | null {
  if (!c.programme) return null;
  const weeks = resolveSchedule(c.programme, c.seances).weeks;
  const on = c.seances.find((s) => s.slug === slug)?.daily
    ? weeks
    : weeks.filter((w) =>
        DAYS.some((d) => w.days[d]?.items?.some((i) => "seance" in i && i.seance === slug)),
      );
  return (on.find((w) => w.week === current) ?? on[0])?.week ?? null;
}
