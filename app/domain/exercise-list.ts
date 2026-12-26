import { fold } from "./exercise-filter.ts";
import { resolveSchedule } from "./programme.ts";
import { DAYS, type Day, type Exercise, type Muscle, type Seance } from "./schema.ts";
import type { ListContext } from "./seance-list.ts";

export type ExerciseTile = {
  exercise: Exercise;
  /** « mar. sam. », « chaque jour », ou ses premières zones hors du plan. */
  under: string;
};
export type ExerciseSection = { title: string; items: ExerciseTile[] };
export type ExerciseFilter = {
  scope: "plan" | "all";
  /** Cherche dans tous les noms, même quand `scope` vaut `plan`. */
  query: string;
  muscle: Muscle | null;
};

const SECTIONS: readonly { title: string; types: readonly Exercise["type"][] }[] = [
  { title: "Force", types: ["renfo"] },
  { title: "Souffle", types: ["cardio"] },
  { title: "Souplesse", types: ["mobilite", "souplesse"] },
  { title: "Équilibre", types: ["equilibre"] },
];
export const sectionOf = (type: Exercise["type"]): string =>
  SECTIONS.find((s) => s.types.includes(type))!.title;

type Use = { seances: Seance[]; days: Set<Day> };

/** Jours où chaque séance du plan se fait ; vide sans plan. */
function planDays(c: ListContext): Map<string, Set<Day>> {
  const placed = new Map<string, Set<Day>>();
  if (!c.programme) return placed;
  for (const w of resolveSchedule(c.programme, c.seances).weeks)
    for (const day of DAYS)
      for (const item of w.days[day]?.items ?? [])
        if ("seance" in item)
          placed.set(item.seance, (placed.get(item.seance) ?? new Set<Day>()).add(day));
  for (const s of c.seances) if (s.daily) placed.set(s.slug, new Set(DAYS));
  return placed;
}

/** Pour chaque exercice du plan : les séances qui le portent et les jours où il se fait. */
function planUse(c: ListContext): Map<string, Use> {
  const uses = new Map<string, Use>();
  const placed = planDays(c);
  for (const s of c.seances) {
    const on = placed.get(s.slug);
    if (!on) continue;
    for (const step of s.phases.flatMap((p) => p.steps)) {
      if (!step.slug || step.status === "paused") continue;
      const days = [...on].filter((d) => !step.days || step.days.includes(d));
      if (!days.length) continue;
      const use = uses.get(step.slug) ?? { seances: [], days: new Set<Day>() };
      if (!use.seances.includes(s)) use.seances.push(s);
      for (const d of days) use.days.add(d);
      uses.set(step.slug, use);
    }
  }
  return uses;
}

const daysText = (days: ReadonlySet<Day>): string =>
  days.size === DAYS.length
    ? "chaque jour"
    : DAYS.filter((d) => days.has(d))
        .map((d) => `${d}.`)
        .join(" ");

/** Les exercices qui ont une image, par sorte ; une section vide ne se montre pas. */
export function exerciseSections(c: ListContext, o: ExerciseFilter): ExerciseSection[] {
  const uses = planUse(c);
  const words = fold(o.query).split(/\s+/).filter(Boolean);
  const shown = c.exercises
    .filter(
      (e) =>
        e.postures.length > 0 &&
        (words.length > 0
          ? words.every((w) => fold(e.name).includes(w))
          : o.scope === "all" || uses.has(e.slug)) &&
        (!o.muscle || !!e.muscles?.principal.includes(o.muscle)),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return SECTIONS.map(({ title, types }) => ({
    title,
    items: shown
      .filter((e) => types.includes(e.type))
      .map((exercise) => {
        const use = uses.get(exercise.slug);
        return {
          exercise,
          under: use ? daysText(use.days) : exercise.zones.slice(0, 2).join(", "),
        };
      }),
  })).filter((s) => s.items.length > 0);
}

/** « Où il est » : les séances du plan qui portent l'exercice. */
export const exerciseSeances = (c: ListContext, slug: string): Seance[] =>
  planUse(c).get(slug)?.seances ?? [];

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** « Plus facile : … » et « Plus dur : … », écrits en puces dans les notes de l'exercice. */
export function variants(notes: string): { easier: string[]; harder: string[] } {
  const found = { easier: [] as string[], harder: [] as string[] };
  for (const line of notes.split("\n"))
    for (const part of line.split(/\s*;\s*(?=plus (?:facile|dur)\b)/i)) {
      const m = /^\s*(?:[-*]\s+)?plus (facile|dur)\b([^:]*):\s*(.+)$/i.exec(part);
      if (!m) continue;
      const detail = m[2]!.replace(/^[\s,(]+|[\s)]+$/g, "");
      const ways = m[3]!.trim().split(/\s*;\s*ou\s+/i);
      if (detail) ways[0] = `${detail} : ${ways[0]}`;
      found[m[1]!.toLowerCase() === "dur" ? "harder" : "easier"].push(...ways.map(capital));
    }
  return found;
}

/**
 * « Voir avec le soignant » : une règle attend un avis sur l'exercice ou son geste, ou une étape
 * du plan (de toutes les séances sans plan) est en pause ou à surveiller.
 */
export function toAsk(c: ListContext, waiting: ReadonlySet<string>): (e: Exercise) => boolean {
  const placed = planDays(c);
  const held = new Set(
    c.seances
      .filter((s) => !c.programme || placed.has(s.slug))
      .flatMap((s) => s.phases.flatMap((p) => p.steps))
      .flatMap((s) => (s.slug && s.status ? [s.slug] : [])),
  );
  return (e) =>
    held.has(e.slug) || waiting.has(e.slug) || (!!e.movement && waiting.has(e.movement));
}
