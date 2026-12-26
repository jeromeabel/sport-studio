import { DAYS, type Block, type Change, type Day, type DayPlan, type Dose } from "./schema.ts";
import type { ProgrammeFrontmatter, ProgrammeTest, RoundChange } from "./schema.ts";

/**
 * Un programme vu comme « une semaine type × une durée, plus quelques exceptions ». Les notes
 * gardent leurs blocs : `toWeekType` les lit, `fromWeekType` les réécrit.
 */
export type Exception = { week: number; day: Day; plan: DayPlan };
/** Dose fixée par le programme dès la semaine `week` (2 ou plus), jusqu'au changement suivant. */
export type DoseChange = Change & { week: number };
/** Tours fixés dès la semaine `week`, jusqu'au changement suivant. */
export type RoundsFrom = RoundChange & { week: number };
export type WeekType = {
  weeks: number;
  type: Block["days"];
  /** Triées par semaine puis par jour ; jamais égales à la semaine type. */
  exceptions: Exception[];
  changes: DoseChange[];
  rounds: RoundsFrom[];
  tests: ProgrammeTest[];
};

const EMPTY: DayPlan = { items: [] };
const planKey = (p: DayPlan | undefined): string =>
  JSON.stringify([
    p?.note ?? "",
    (p?.items ?? []).map((i) =>
      "seance" in i ? [i.seance, !!i.main] : [i.activity, i.label, !!i.main, i.minutes ?? null],
    ),
  ]);
export const samePlan = (a: DayPlan | undefined, b: DayPlan | undefined): boolean =>
  planKey(a) === planKey(b);

const byDate = (a: { week: number; day: Day }, b: { week: number; day: Day }): number =>
  a.week - b.week || DAYS.indexOf(a.day) - DAYS.indexOf(b.day);

/** Le plan qui revient le plus ; à égalité, celui qui vient en premier. */
function usual(plans: (DayPlan | undefined)[]): DayPlan | undefined {
  const count = new Map<string, number>();
  for (const p of plans) count.set(planKey(p), (count.get(planKey(p)) ?? 0) + 1);
  const max = Math.max(...count.values());
  return plans.find((p) => count.get(planKey(p)) === max);
}

export function toWeekType(p: ProgrammeFrontmatter): WeekType {
  const weeks = p.blocks.flatMap((b) => Array.from({ length: b.weeks }, () => b.days));
  const type: Block["days"] = {};
  const exceptions: Exception[] = [];
  for (const day of DAYS) {
    const plan = usual(weeks.map((w) => w[day]));
    if (plan && !samePlan(plan, EMPTY)) type[day] = plan;
    weeks.forEach((w, i) => {
      if (!samePlan(w[day], plan)) exceptions.push({ week: i + 1, day, plan: w[day] ?? EMPTY });
    });
  }
  let start = 1;
  const changes: DoseChange[] = [];
  const rounds: RoundsFrom[] = [];
  for (const b of p.blocks) {
    const week = start;
    changes.push(...b.changes.map((c) => ({ ...c, week })));
    rounds.push(...(b.rounds ?? []).map((r) => ({ ...r, week })));
    start += b.weeks;
  }
  return {
    weeks: weeks.length,
    type,
    exceptions: exceptions.sort(byDate),
    changes,
    rounds,
    tests: p.tests ?? [],
  };
}

/** Les jours d'une semaine : la semaine type, exceptions posées dessus. */
export function daysOfWeek(w: WeekType, week: number): Block["days"] {
  const out: Block["days"] = { ...w.type };
  for (const e of w.exceptions) if (e.week === week) out[e.day] = e.plan;
  return Object.fromEntries(
    DAYS.flatMap((d) => (samePlan(out[d], EMPTY) ? [] : [[d, out[d]!]])),
  ) as Block["days"];
}

const sameDays = (a: Block["days"], b: Block["days"]): boolean =>
  DAYS.every((d) => samePlan(a[d], b[d]));

/** Un bloc par suite de semaines pareilles ; un changement de dose ou de tours en ouvre un. */
export function fromWeekType(w: WeekType): {
  weeks: number;
  blocks: Block[];
  tests?: ProgrammeTest[];
} {
  const blocks: Block[] = [];
  for (let week = 1; week <= w.weeks; week++) {
    const days = daysOfWeek(w, week);
    const changes = w.changes
      .filter((c) => c.week === week)
      .map(({ seance, step, dose }) => ({ seance, step, dose }));
    const rounds = w.rounds
      .filter((r) => r.week === week)
      .map(({ seance, step, count }) => ({ seance, step, count }));
    const last = blocks.at(-1);
    if (last && changes.length + rounds.length === 0 && sameDays(last.days, days)) last.weeks += 1;
    else blocks.push({ weeks: 1, days, changes, ...(rounds.length > 0 && { rounds }) });
  }
  return { weeks: w.weeks, blocks, ...(w.tests.length > 0 && { tests: w.tests }) };
}

/** Ce qui change une semaine donnée ; une dose n'y est que la semaine où elle commence. */
export const changesOf = (
  w: WeekType,
  week: number,
): { days: Exception[]; doses: DoseChange[]; tests: ProgrammeTest[] } => ({
  days: w.exceptions.filter((e) => e.week === week),
  doses: w.changes.filter((c) => c.week === week),
  tests: w.tests.filter((t) => t.week === week).sort(byDate),
});

/**
 * Change un jour de toutes les semaines, sauf celles qui ont une exception ce jour-là. `from` :
 * première semaine qui peut changer ; les précédentes, déjà commencées, gardent leur jour.
 */
export function setTypeDay(w: WeekType, day: Day, plan: DayPlan, from = 1): WeekType {
  const type = { ...w.type };
  if (samePlan(plan, EMPTY)) delete type[day];
  else type[day] = plan;
  let next: WeekType = {
    ...w,
    type,
    exceptions: w.exceptions.filter((e) => e.day !== day || !samePlan(e.plan, plan)),
  };
  for (let week = 1; week < from; week++) {
    next = setException(next, week, day, daysOfWeek(w, week)[day] ?? EMPTY);
  }
  return next;
}

/** Change un jour d'une seule semaine ; pareil à la semaine type, l'exception disparaît. */
export function setException(w: WeekType, week: number, day: Day, plan: DayPlan): WeekType {
  const rest = w.exceptions.filter((e) => e.week !== week || e.day !== day);
  return {
    ...w,
    exceptions: samePlan(plan, w.type[day]) ? rest : [...rest, { week, day, plan }].sort(byDate),
  };
}

/** Revient à la semaine type : un jour, ou toute la semaine sans `day`. */
export const clearException = (w: WeekType, week: number, day?: Day): WeekType => ({
  ...w,
  exceptions: w.exceptions.filter((e) => e.week !== week || (day !== undefined && e.day !== day)),
});

/** Ce qui tomberait en passant à `weeks` semaines. */
export const beyond = (
  w: WeekType,
  weeks: number,
): Pick<WeekType, "exceptions" | "changes" | "rounds" | "tests"> => ({
  exceptions: w.exceptions.filter((e) => e.week > weeks),
  changes: w.changes.filter((c) => c.week > weeks),
  rounds: w.rounds.filter((r) => r.week > weeks),
  tests: w.tests.filter((t) => t.week > weeks),
});

export const setWeeks = (w: WeekType, weeks: number): WeekType => ({
  ...w,
  weeks,
  exceptions: w.exceptions.filter((e) => e.week <= weeks),
  changes: w.changes.filter((c) => c.week <= weeks),
  rounds: w.rounds.filter((r) => r.week <= weeks),
  tests: w.tests.filter((t) => t.week <= weeks),
});

type Target = { week: number; seance: string; step: string };
const isTarget = (t: Target) => (c: DoseChange) =>
  c.week === t.week && c.seance === t.seance && c.step === t.step;

/** Dose dès la semaine `week` ; la semaine 1 montre celle de la séance, elle ne se fixe pas ici. */
export function setDoseFrom(w: WeekType, target: Target, dose: Dose): WeekType {
  if (target.week < 2 || target.week > w.weeks) return w;
  const same = isTarget(target);
  const next: DoseChange = { ...target, dose };
  return {
    ...w,
    changes: w.changes.some(same)
      ? w.changes.map((c) => (same(c) ? next : c))
      : [...w.changes, next].sort((a, b) => a.week - b.week),
  };
}

export const removeDoseFrom = (w: WeekType, target: Target): WeekType => ({
  ...w,
  changes: w.changes.filter((c) => !isTarget(target)(c)),
});
