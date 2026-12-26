import { DOSE_STEPS, type DoseSteps } from "./dose-edit.ts";
import { planAlerts, type Fix } from "./plan-alerts.ts";
import { sorteOf, type PlanContext, type Sorte } from "./plan-grid.ts";
import type { Regle } from "./regles.ts";
import type { Day, DayItem, DayPlan, Dose, Seance } from "./schema.ts";
import { principalItem } from "./week.ts";
import {
  daysOfWeek,
  fromWeekType,
  setDaySpan,
  setDoseSpan,
  setRoundsSpan,
  toWeekType,
  type Span,
  type WeekType,
} from "./week-type.ts";

/** Pas des boutons − / + du plan : ceux de l'éditeur de séance, sauf la durée. */
export const PLAN_STEPS: DoseSteps = { ...DOSE_STEPS, duration: { step: 15, min: 15 } };

type StepRef = { seance: string; step: string };
const CHOICES = 3;

/** La même séance, ou la même activité sous le même nom ; ni `main` ni la durée ne comptent. */
export const sameItem = (a: DayItem, b: DayItem): boolean =>
  "seance" in a
    ? "seance" in b && a.seance === b.seance
    : "activity" in b && a.activity === b.activity && a.label === b.label;

const titleOf = (item: DayItem, c: PlanContext): string =>
  "seance" in item
    ? (c.seances.find((s) => s.slug === item.seance)?.title ?? item.seance)
    : item.label;

/** Retouche un jour, semaine par semaine ; `null` : cette semaine ne change pas. */
const editDays = (
  w: WeekType,
  day: Day,
  span: Span,
  fn: (items: DayItem[], plan: DayPlan | undefined) => DayPlan | null,
): WeekType => {
  let out = w;
  for (let week = span.from; week <= span.to; week++) {
    const plan = daysOfWeek(out, week)[day];
    const next = fn(plan?.items ?? [], plan);
    if (next) out = setDaySpan(out, day, { from: week, to: week }, next);
  }
  return out;
};

/**
 * Met `next` à la place de `old` (`null` : jour de repos ; `next` `null` : retirer). Une semaine
 * visée qui ne porte pas `old` ce jour-là garde ce qu'elle a. Le texte du jour part : il pouvait
 * parler de l'ancienne séance.
 */
export const replaceItem = (
  w: WeekType,
  day: Day,
  span: Span,
  old: DayItem | null,
  next: DayItem | null,
): WeekType =>
  editDays(w, day, span, (items) => {
    if (!old) return items.length === 0 && next ? { items: [next] } : null;
    if (!items.some((i) => sameItem(i, old))) return null;
    const twice = next !== null && items.some((i) => !sameItem(i, old) && sameItem(i, next));
    return {
      items: items.flatMap((i): DayItem[] => {
        if (!sameItem(i, old)) return [i];
        if (!next || twice) return [];
        const { main: _main, ...bare } = next;
        return [i.main ? { ...bare, main: true } : bare];
      }),
    };
  });

/** Une durée d'activité glisse de 5 min en gardant son écart, jamais sous 5 min. */
export function bumpMinutes([min, max]: [number, number], dir: 1 | -1): [number, number] {
  const shift = dir === 1 ? 5 : Math.min(0, Math.max(5, min - 5) - min);
  return [min + shift, max + shift];
}

/** Durée d'une activité, les semaines où elle est là ce jour-là. */
export const setItemMinutes = (
  w: WeekType,
  day: Day,
  span: Span,
  item: DayItem,
  minutes: [number, number],
): WeekType =>
  editDays(w, day, span, (items, plan) =>
    items.some((i) => sameItem(i, item))
      ? {
          ...plan,
          items: items.map((i) =>
            "activity" in i && sameItem(i, item) ? { ...i, minutes: [...minutes] } : i,
          ),
        }
      : null,
  );

/** Retire le texte du jour, cette semaine et les suivantes qui portent le même. */
export function dropNote(w: WeekType, day: Day, week: number): WeekType {
  const note = daysOfWeek(w, week)[day]?.note;
  if (note === undefined) return w;
  return editDays(w, day, { from: week, to: w.weeks }, (items, plan) =>
    plan?.note === note ? { items } : null,
  );
}

const phaseOf = (c: PlanContext, t: StepRef) =>
  c.seances
    .find((s) => s.slug === t.seance)
    ?.phases.find((ph) => ph.steps.some((st) => st.id === t.step));

/** Dose d'une étape sur les semaines visées, comparée à celle de la séance. */
export const setPlanDose = (
  w: WeekType,
  c: PlanContext,
  t: StepRef,
  span: Span,
  dose: Dose,
): WeekType =>
  setDoseSpan(w, t, span, dose, phaseOf(c, t)?.steps.find((st) => st.id === t.step)?.dose);

/** Tours d'une phase ; l'étape que le plan vise déjà reste la bonne, sinon la phase en aurait deux. */
export function setPlanRounds(
  w: WeekType,
  c: PlanContext,
  t: StepRef,
  span: Span,
  count: number,
): WeekType {
  const phase = phaseOf(c, t);
  if (!phase?.rounds) return w;
  const step =
    phase.steps.find((st) => w.rounds.some((r) => r.seance === t.seance && r.step === st.id))?.id ??
    t.step;
  return setRoundsSpan(w, { seance: t.seance, step }, span, count, phase.rounds.count);
}

/** Applique la correction d'un avis, sur sa semaine seulement. */
export function applyFix(w: WeekType, fix: Fix, c: PlanContext): WeekType {
  if (fix.kind === "test") {
    const { from, to } = fix;
    return {
      ...w,
      tests: w.tests.map((t) =>
        t.week === from.week && t.day === from.day ? { ...t, day: to } : t,
      ),
    };
  }
  const span = { from: fix.week, to: fix.week };
  if (fix.kind === "dose") return setPlanDose(w, c, fix, span, fix.dose);
  if (fix.kind === "rounds") return setPlanRounds(w, c, fix, span, fix.count);
  const item = daysOfWeek(w, fix.week)[fix.day]?.items.find(
    (i) => "activity" in i && i.minutes !== undefined && i.minutes[1] > fix.minutes[1],
  );
  return item ? setItemMinutes(w, fix.day, span, item, fix.minutes) : w;
}

export type PlanChoice = {
  item: DayItem;
  title: string;
  sorte: Sorte | null;
  alert: string | null;
};

/** Ce qu'une règle « attente » vise dans une séance ou une activité. */
function isWaiting(item: DayItem, c: PlanContext, cibles: Set<string>): boolean {
  if ("activity" in item) return cibles.has(item.activity);
  const seance = c.seances.find((s) => s.slug === item.seance);
  return (
    cibles.has(item.seance) ||
    !!seance?.phases.some((ph) =>
      ph.steps.some((st) => {
        if (st.status === "paused" || !st.slug) return false;
        const movement = c.exercises.find((e) => e.slug === st.slug)?.movement;
        return cibles.has(st.slug) || (movement !== undefined && cibles.has(movement));
      }),
    )
  );
}

/**
 * Trois choix au plus pour un jour, à la place de `old` (l'élément principal par défaut) : ceux qui
 * ajoutent le moins d'avis au plan, puis de la même sorte, puis par titre.
 */
export function planChoices(
  c: PlanContext,
  regles: Regle[],
  at: { week: number; day: Day },
  span: Span,
  old?: DayItem | null,
): PlanChoice[] {
  const w = toWeekType(c.programme);
  const here = daysOfWeek(w, at.week)[at.day]?.items ?? [];
  const from = old === undefined ? (principalItem({ items: here }) ?? null) : old;
  const cibles = new Set(regles.filter((r) => r.genre === "attente").map((r) => r.cible));

  const activities: DayItem[] = [];
  for (let week = 1; week <= w.weeks; week++)
    for (const plan of Object.values(daysOfWeek(w, week)))
      for (const i of plan?.items ?? [])
        if ("activity" in i && !activities.some((a) => sameItem(a, i))) activities.push(i);
  const items: DayItem[] = [
    ...c.seances
      .filter((s: Seance) => !s.quick && !s.daily && !s.depart)
      .map((s) => ({ seance: s.slug })),
    ...activities.map(({ main: _main, ...i }) => i),
  ].filter((i) => !here.some((h) => sameItem(h, i)) && !isWaiting(i, c, cibles));

  const known = new Set([...planAlerts(c, regles).map((a) => a.key), ...(c.programme.voulu ?? [])]);
  const wanted = from && sorteOf(from, c);
  return items
    .map((item) => {
      const plan = fromWeekType(replaceItem(w, at.day, span, from, item));
      const added = planAlerts({ ...c, programme: { ...c.programme, ...plan } }, regles).filter(
        (a) => !known.has(a.key),
      );
      const sorte = sorteOf(item, c);
      return {
        count: added.length,
        other: wanted !== null && sorte !== wanted ? 1 : 0,
        choice: { item, title: titleOf(item, c), sorte, alert: added[0]?.title ?? null },
      };
    })
    .sort(
      (a, b) =>
        a.count - b.count ||
        a.other - b.other ||
        a.choice.title.localeCompare(b.choice.title, "fr"),
    )
    .slice(0, CHOICES)
    .map((x) => x.choice);
}
