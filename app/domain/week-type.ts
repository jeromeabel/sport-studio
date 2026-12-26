import { sameDose } from "./programme-edit.ts";
import { DAYS, type Block, type Change, type Day, type DayPlan, type Dose } from "./schema.ts";
import type { ProgrammeFrontmatter, ProgrammeTest, RoundChange } from "./schema.ts";

/**
 * Un programme vu comme « une semaine type × une durée, plus quelques exceptions ». Les notes
 * gardent leurs blocs : `toWeekType` les lit, `fromWeekType` les réécrit.
 */
export type Exception = { week: number; day: Day; plan: DayPlan };
/** Dose fixée par le programme dès la semaine `week`, la première comprise, jusqu'au changement suivant. */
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

/** La semaine type (le jour qui revient le plus) et ce qui s'en écarte. */
function fromDays(weeks: Block["days"][]): Pick<WeekType, "type" | "exceptions"> {
  const type: Block["days"] = {};
  const exceptions: Exception[] = [];
  for (const day of DAYS) {
    const plan = usual(weeks.map((w) => w[day]));
    if (plan && !samePlan(plan, EMPTY)) type[day] = plan;
    weeks.forEach((w, i) => {
      if (!samePlan(w[day], plan)) exceptions.push({ week: i + 1, day, plan: w[day] ?? EMPTY });
    });
  }
  return { type, exceptions: exceptions.sort(byDate) };
}

export function toWeekType(p: ProgrammeFrontmatter): WeekType {
  const weeks = p.blocks.flatMap((b) => Array.from({ length: b.weeks }, () => b.days));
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
    ...fromDays(weeks),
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

/** Des semaines qui se suivent, bornes comprises. */
export type Span = { from: number; to: number };
const within = (s: Span, week: number): boolean => week >= s.from && week <= s.to;
const everyWeek = (w: WeekType): number[] => Array.from({ length: w.weeks }, (_, i) => i + 1);

/** Change un jour des semaines visées ; la semaine type est recalculée. */
export const setDaySpan = (w: WeekType, day: Day, span: Span, plan: DayPlan): WeekType => ({
  ...w,
  ...fromDays(
    everyWeek(w).map((week) => ({
      ...daysOfWeek(w, week),
      ...(within(span, week) && { [day]: plan }),
    })),
  ),
});

type StepRef = { seance: string; step: string };
type From = StepRef & { week: number };
const sameStep = (a: StepRef, b: StepRef): boolean => a.seance === b.seance && a.step === b.step;

/**
 * Valeur d'une étape sur des semaines visées, les autres semaines gardant la leur. Les entrées
 * valent jusqu'à la suivante : on déroule chaque semaine, puis on n'écrit que celles qui diffèrent
 * de la précédente (avant la semaine 1 : `base`, la valeur de la séance).
 */
function setSpan<E extends From, V>(
  w: WeekType,
  entries: E[],
  t: StepRef,
  span: Span,
  value: V,
  base: V | undefined,
  io: { read: (e: E) => V; write: (week: number, v: V) => E; same: (a: V, b: V) => boolean },
): E[] {
  const own = entries.filter((e) => sameStep(e, t));
  let before = base;
  let written = base;
  const next: E[] = [];
  for (const week of everyWeek(w)) {
    const at = own.findLast((e) => e.week === week);
    if (at) before = io.read(at);
    const now = within(span, week) ? value : before;
    if (now === undefined || (written !== undefined && io.same(now, written))) continue;
    next.push(io.write(week, now));
    written = now;
  }
  return [...entries.filter((e) => !sameStep(e, t)), ...next].sort((a, b) => a.week - b.week);
}

/** Dose d'une étape sur les semaines visées ; `base` = sa dose dans la séance. */
export const setDoseSpan = (
  w: WeekType,
  t: StepRef,
  span: Span,
  dose: Dose,
  base: Dose | undefined,
): WeekType => ({
  ...w,
  changes: setSpan(w, w.changes, t, span, dose, base, {
    read: (c) => c.dose,
    write: (week, d) => ({ week, seance: t.seance, step: t.step, dose: d }),
    same: sameDose,
  }),
});

/** Tours d'une phase (visée par une de ses étapes) ; `base` = ses tours dans la séance. */
export const setRoundsSpan = (
  w: WeekType,
  t: StepRef,
  span: Span,
  count: number,
  base: number,
): WeekType => ({
  ...w,
  rounds: setSpan(w, w.rounds, t, span, count, base, {
    read: (r) => r.count,
    write: (week, n) => ({ week, seance: t.seance, step: t.step, count: n }),
    same: (a, b) => a === b,
  }),
});

export const MIN_WEEKS = 3;
export const MAX_WEEKS = 8;

/** Une semaine de plus, copie de l'avant-dernière ; la dernière reste la dernière, avec ses tests. */
export function addWeek(w: WeekType): WeekType {
  if (w.weeks >= MAX_WEEKS) return w;
  const last = w.weeks;
  const move = <T extends { week: number }>(x: T): T =>
    x.week === last ? { ...x, week: last + 1 } : x;
  const copied = w.exceptions.filter((e) => e.week === last - 1).map((e) => ({ ...e, week: last }));
  return {
    ...w,
    weeks: last + 1,
    exceptions: [...w.exceptions.map(move), ...copied].sort(byDate),
    changes: w.changes.map(move),
    rounds: w.rounds.map(move),
    tests: w.tests.map(move),
  };
}

/** Une semaine de moins : l'avant-dernière part ; la dernière garde ses jours, doses et tours. */
export function removeWeek(w: WeekType): { plan: WeekType; lostTests: ProgrammeTest[] } {
  if (w.weeks <= MIN_WEEKS) return { plan: w, lostTests: [] };
  const gone = w.weeks - 1;
  const move = <T extends { week: number }>(x: T): T =>
    x.week === w.weeks ? { ...x, week: gone } : x;
  const others = <T extends { week: number }>(xs: T[]): T[] =>
    xs.filter((x) => x.week !== gone).map(move);
  /** Un changement de la semaine retirée passe à la dernière, sauf si elle a déjà le sien. */
  const kept = <T extends From>(xs: T[]): T[] =>
    xs
      .filter((x) => x.week !== gone || !xs.some((y) => y.week === w.weeks && sameStep(x, y)))
      .map(move);
  return {
    plan: {
      ...w,
      weeks: gone,
      exceptions: others(w.exceptions),
      changes: kept(w.changes),
      rounds: kept(w.rounds),
      tests: others(w.tests),
    },
    lostTests: w.tests.filter((t) => t.week === gone),
  };
}
