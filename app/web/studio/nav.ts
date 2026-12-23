import { notIdeas } from "./ideas";
import { estimateMinutes } from "../../domain/minutes";
import { addWeeks, pickActiveProgramme, resolveSchedule } from "../../domain/programme";
import { DAYS, type Day, type Exercise, type Seance, type Step } from "../../domain/schema";
import { seanceUse } from "../../domain/seance-use";
import type { Studio } from "../../domain/studio";
import type { StudioState } from "./api";
import { currentWeek } from "./programme";
import type { DeskEntry } from "./seance-drafts";
import { studioImageUrl } from "./store";

export type NavRow = {
  slug: string;
  title: string;
  /** « 12 min · lun., aujourd'hui, jeu. » ou la raison d'une note illisible. */
  line: string;
  images: string[];
  today: boolean;
  dirty: boolean;
  /** Note illisible : gardée à sa place, à corriger dans Obsidian. */
  unreadable: boolean;
};
/** `week` = dans le programme (cette semaine d'abord) ; `old` = seulement dans des programmes finis. */
export type NavGroups = { week: NavRow[]; others: NavRow[]; old: NavRow[] };

const SHORT: Record<Day, string> = {
  lun: "lun.",
  mar: "mar.",
  mer: "mer.",
  jeu: "jeu.",
  ven: "ven.",
  sam: "sam.",
  dim: "dim.",
};

/** Jour de la semaine d'une date locale `AAAA-MM-JJ`. */
export const dayOf = (iso: string): Day =>
  DAYS[(new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7]!;

/** Séance → jours prévus la semaine en cours (la première avant le début, rien après la fin). */
export function plannedDays(studio: Studio, today: string): Map<string, Day[]> {
  const out = new Map<string, Day[]>();
  const p = pickActiveProgramme(studio.programmes, today);
  if (!p) return out;
  const week = currentWeek(p, today) ?? (today < p.start ? 1 : null);
  const row = resolveSchedule(p, studio.seances).weeks.find((w) => w.week === week);
  for (const day of DAYS) {
    for (const item of row?.days[day]?.items ?? []) {
      if (!("seance" in item)) continue;
      const days = out.get(item.seance) ?? [];
      if (!days.includes(day)) out.set(item.seance, [...days, day]);
    }
  }
  return out;
}

/** La semaine montrée est-elle celle d'aujourd'hui ? (faux avant le début du programme) */
function inProgramme(studio: Studio, today: string): boolean {
  const p = pickActiveProgramme(studio.programmes, today);
  return !!p && today >= p.start && today < addWeeks(p.start, p.weeks);
}

/** « lun., aujourd'hui, jeu. » */
export function daysText(days: readonly Day[], today: Day | null): string {
  const words = days.map((d) => (d === today ? "aujourd'hui" : SHORT[d]));
  return words.join(", ");
}

/** Image d'une étape : celle de son exercice, ou de l'exercice que montre le test. */
export function stepExercise(step: Pick<Step, "slug" | "repere">, studio: Studio): Exercise | null {
  if (step.slug) return studio.exercises.find((e) => e.slug === step.slug) ?? null;
  if (!step.repere) return null;
  const images = studio.reperes?.find((r) => r.slug === step.repere)?.images ?? [];
  for (const image of images) {
    const e = studio.exercises.find((x) => x.postures.some((p) => p.image === image));
    if (e) return e;
  }
  return null;
}

export const exerciseImage = (e: Exercise | null): string | null =>
  e?.postures[0] ? studioImageUrl(e, e.postures[0].image) : null;

/** Trois postures qui disent la séance : son corps d'abord, puis le reste. */
export function seanceImages(phases: Seance["phases"], studio: Studio): string[] {
  const middle = phases.length > 2 ? phases.slice(1, -1) : phases;
  const others = phases.filter((p) => !middle.includes(p));
  const urls = [...middle, ...others].flatMap((p) =>
    p.steps.flatMap((s) => exerciseImage(stepExercise(s, studio)) ?? []),
  );
  return [...new Set(urls)].slice(0, 3);
}

const byTitle = (a: NavRow, b: NavRow) => a.title.localeCompare(b.title, "fr");

/** Séances à gauche : dans le programme (celles de la semaine d'abord), les autres, les anciennes. */
export function navGroups(
  state: StudioState,
  entries: Record<string, DeskEntry>,
  dirty: readonly string[],
  today: string,
): NavGroups {
  const { studio } = state;
  const planned = plannedDays(studio, today);
  const now = inProgramme(studio, today) ? dayOf(today) : null;
  const row = (slug: string, title: string, phases: Seance["phases"]): NavRow => {
    const days = planned.get(slug) ?? [];
    const when = days.length > 0 ? ` · ${daysText(days, now)}` : "";
    return {
      slug,
      title,
      line: `${estimateMinutes({ phases })} min${when}`,
      images: seanceImages(phases, studio),
      today: now !== null && days.includes(now),
      dirty: dirty.includes(slug),
      unreadable: false,
    };
  };
  const groups: NavGroups = { week: [], others: [], old: [] };
  const { week, others, old } = groups;
  /** Pauses et petits plus : après les séances de la semaine. */
  const extra = new Set<string>();
  const place = (s: { slug: string; quick?: boolean; daily?: boolean; depart?: true }) => {
    if (s.quick || s.daily) extra.add(s.slug);
    return { programme: week, never: others, past: old }[seanceUse(s, studio.programmes, today)];
  };
  const known = new Set<string>();
  for (const s of studio.seances) {
    known.add(s.slug);
    const form = entries[s.slug]?.draft.form ?? s;
    place({ ...form, slug: s.slug }).push(row(s.slug, form.title, form.phases));
  }
  for (const e of notIdeas(entries)) {
    if (known.has(e.slug)) continue;
    known.add(e.slug);
    const { form } = e.draft;
    place({ ...form, slug: e.slug }).push(row(e.slug, form.title, form.phases));
  }
  for (const note of state.invalid) {
    const slug = /^data\/seances\/([^/]+)\.md$/.exec(note.path)?.[1];
    if (!slug || known.has(slug)) continue;
    const bad: NavRow = {
      slug,
      title: slug,
      line: note.errors[0] ?? "note illisible",
      images: [],
      today: false,
      dirty: false,
      unreadable: true,
    };
    place({ slug }).push(bad);
  }
  const rank = (r: NavRow): number => {
    if (extra.has(r.slug)) return DAYS.length + 1;
    const day = planned.get(r.slug)?.[0];
    return day ? DAYS.indexOf(day) : DAYS.length;
  };
  week.sort((a, b) => rank(a) - rank(b) || byTitle(a, b));
  others.sort(byTitle);
  old.sort(byTitle);
  return groups;
}

/**
 * Séance ouverte à l'arrivée : celle d'aujourd'hui, sinon la prochaine de la semaine, sinon la première
 * (une ancienne en dernier recours).
 */
export function openingSeance(studio: Studio, today: string): string | null {
  const bySlug = new Map(studio.seances.map((s) => [s.slug, s]));
  const at = inProgramme(studio, today) ? DAYS.indexOf(dayOf(today)) : 0;
  const week = [...plannedDays(studio, today)]
    .filter(([slug]) => {
      const s = bySlug.get(slug);
      return s && !s.quick && !s.daily;
    })
    .flatMap(([slug, days]) => days.map((d) => ({ slug, at: DAYS.indexOf(d) })))
    .sort((a, b) => a.at - b.at);
  const next = week.find((w) => w.at >= at) ?? week[0];
  if (next) return next.slug;
  const past = (s: Seance): number => Number(seanceUse(s, studio.programmes, today) === "past");
  return (
    [...studio.seances].sort((a, b) => past(a) - past(b) || a.title.localeCompare(b.title, "fr"))[0]
      ?.slug ?? null
  );
}
