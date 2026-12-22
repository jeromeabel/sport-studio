import { notIdeas } from "./ideas";
import { plainNote } from "../../domain/note-parts";
import type { Exception, WeekType } from "../../domain/week-type";
import { principalItem } from "../../domain/week";
import { checkProgramme } from "../../domain/rules";
import { DAYS, ProgrammeFrontmatter, type Day, type DayItem } from "../../domain/schema";
import type { DayPlan } from "../../domain/schema";
import type { Studio } from "../../domain/studio";
import type { StudioState } from "./api";
import {
  addDays,
  currentWeek,
  longDay,
  programmeEnd,
  programmeFrontmatter,
  weekRange,
} from "./programme";
import { draftForm, type ProgrammeDraft, type ProgrammeEntry } from "./programme-drafts";

const upper = (s: string): string => s.charAt(0).toLocaleUpperCase("fr") + s.slice(1);

/** Titre d'un élément d'un jour ; une séance disparue garde son nom de note. */
export const itemTitle = (i: DayItem, studio: Studio): string =>
  "seance" in i ? (studio.seances.find((s) => s.slug === i.seance)?.title ?? i.seance) : i.label;

/** « Renfo, et Pause en plus » ; « Rien de prévu ». */
export function planText(plan: DayPlan | undefined, studio: Studio): string {
  const main = plan && principalItem(plan);
  if (!main) return "Rien de prévu";
  const extras = plan.items.filter((i) => i !== main).map((i) => itemTitle(i, studio));
  return [itemTitle(main, studio), extras.length ? `${extras.join(", ")} en plus` : ""]
    .filter(Boolean)
    .join(" · ");
}

/** Note d'un jour à côté de son titre : sans Markdown, sans redire le titre. */
export function noteBeside(note: string | undefined, title: string): string {
  const text = plainNote(note ?? "");
  const said = title.split(" · ")[0]!;
  return said && text.toLocaleLowerCase("fr").startsWith(said.toLocaleLowerCase("fr"))
    ? upper(text.slice(said.length).replace(/^[\s.:·,–—-]+/, ""))
    : text;
}

/** Date d'un jour du programme. */
export const dateOf = (start: string, week: number, day: Day): string =>
  addDays(start, (week - 1) * 7 + DAYS.indexOf(day));

/** « Mercredi 14 janvier » */
export const dateTitle = (start: string, week: number, day: Day): string =>
  upper(longDay(dateOf(start, week, day)));

/** « Semaine 3 · 14 – 20 déc. » */
export const weekTitle = (start: string, week: number): string =>
  `Semaine ${week} · ${weekRange(addDays(start, (week - 1) * 7))}`;

/** Ce que raccourcir enlèverait, en clair. */
export function lostLines(
  lost: Pick<WeekType, "exceptions" | "changes" | "tests">,
  start: string,
  studio: Studio,
): string[] {
  const seance = (slug: string) => studio.seances.find((s) => s.slug === slug);
  return [
    ...lost.exceptions.map(
      (e: Exception) => `${dateTitle(start, e.week, e.day)} : ${planText(e.plan, studio)}`,
    ),
    ...lost.tests.map(
      (t) => `${dateTitle(start, t.week, t.day)} : test « ${repereLabel(t.repere, studio)} »`,
    ),
    ...lost.changes.map(
      (c) =>
        `Dose de ${stepLabel(c, studio)} (${seance(c.seance)?.title ?? c.seance}) dès la semaine ${c.week}`,
    ),
  ];
}

export const repereLabel = (slug: string, studio: Studio): string =>
  studio.reperes?.find((r) => r.slug === slug)?.label ?? slug;

export const stepLabel = (c: { seance: string; step: string }, studio: Studio): string =>
  studio.seances
    .find((s) => s.slug === c.seance)
    ?.phases.flatMap((p) => p.steps)
    .find((s) => s.id === c.step)?.label ?? c.step;

/** Points à voir : ce que l'enregistrement refuserait, puis les règles d'entraînement. */
export function programmeIssues(d: ProgrammeDraft, studio: Studio): string[] {
  const fm = programmeFrontmatter(draftForm(d));
  const parsed = ProgrammeFrontmatter.safeParse(fm);
  const gone = fm.blocks
    .flatMap((b) => DAYS.flatMap((day) => b.days[day]?.items ?? []))
    .flatMap((i) =>
      "seance" in i && !studio.seances.some((s) => s.slug === i.seance)
        ? [`La séance « ${i.seance} » n'existe pas.`]
        : [],
    );
  return [
    ...new Set([
      ...(parsed.success ? [] : parsed.error.issues.map((i) => upper(i.message))),
      ...gone,
      ...checkProgramme(fm, studio.seances, studio.exercises).map((w) => w.text),
    ]),
  ];
}

export type ProgrammeRow = {
  slug: string;
  name: string;
  line: string;
  dirty: boolean;
  unreadable: boolean;
};
export type ProgrammeGroup = { id: string; title: string; rows: ProgrammeRow[] };

/** Liste de gauche : en cours, à venir, passés (le plus récent d'abord), puis les illisibles. */
export function programmeGroups(
  state: Pick<StudioState, "studio" | "invalid">,
  entries: Record<string, ProgrammeEntry>,
  dirty: readonly string[],
  today: string,
): ProgrammeGroup[] {
  const saved = state.studio.programmes.map((p) => ({
    slug: p.slug,
    name: p.name,
    start: p.start,
    weeks: p.weeks,
  }));
  const all = [
    ...saved.map((p) => {
      const d = entries[p.slug]?.draft;
      return d ? { slug: p.slug, name: d.name, start: d.start, weeks: d.plan.weeks } : p;
    }),
    ...notIdeas(entries)
      .filter((e) => !saved.some((p) => p.slug === e.slug))
      .map((e) => ({
        slug: e.slug,
        name: e.draft.name,
        start: e.draft.start,
        weeks: e.draft.plan.weeks,
      })),
  ].sort((a, b) => a.start.localeCompare(b.start));
  const row = (p: (typeof all)[number]): ProgrammeRow => {
    const week = currentWeek(p, today);
    const weeks = `${p.weeks} semaine${p.weeks > 1 ? "s" : ""}`;
    return {
      slug: p.slug,
      name: p.name || p.slug,
      line:
        week !== null
          ? `Semaine ${week} sur ${p.weeks}`
          : p.start > today
            ? `${weeks} · dès le ${longDay(p.start)}`
            : `${weeks} · fini le ${longDay(addDays(programmeEnd(p), -1))}`,
      dirty: dirty.includes(p.slug),
      unreadable: false,
    };
  };
  const bad = state.invalid.flatMap((n): ProgrammeRow[] => {
    const slug = /^data\/programmes\/([^/]+)\.md$/.exec(n.path)?.[1];
    return slug
      ? [
          {
            slug,
            name: slug,
            line: n.errors[0] ?? "note illisible",
            dirty: false,
            unreadable: true,
          },
        ]
      : [];
  });
  return [
    { id: "now", title: "En cours", rows: all.filter((p) => currentWeek(p, today) !== null) },
    { id: "next", title: "À venir", rows: all.filter((p) => p.start > today) },
    { id: "past", title: "Passés", rows: all.filter((p) => programmeEnd(p) <= today).reverse() },
  ]
    .map((g) => ({ ...g, rows: g.rows.map(row) }))
    .concat({ id: "bad", title: "Illisibles", rows: bad })
    .filter((g) => g.rows.length > 0);
}
