import { notIdeas } from "./ideas";
import { plainNote } from "../../domain/note-parts";
import { weekCoverage } from "../../domain/coverage";
import { resolveSchedule } from "../../domain/programme";
import {
  changesOf,
  fromWeekType,
  samePlan,
  type DoseChange,
  type Exception,
  type WeekType,
} from "../../domain/week-type";
import { principalItem } from "../../domain/week";
import { checkProgramme } from "../../domain/rules";
import {
  ACTIVITIES,
  DAYS,
  ProgrammeFrontmatter,
  type Day,
  type DayItem,
  type DayPlan,
  type Programme,
  type SeanceType,
} from "../../domain/schema";
import type { Studio } from "../../domain/studio";
import type { StudioState } from "./api";
import { withoutPaths } from "./text";
import {
  ACTIVITY_LABELS,
  DAY_NAME,
  addDays,
  currentWeek,
  longDay,
  shortDayMonth,
  programmeEnd,
  programmeFrontmatter,
  weekRange,
} from "./programme";
import { draftForm, type ProgrammeDraft, type ProgrammeEntry } from "./programme-drafts";
import { doseLine } from "./usage";

const upper = (s: string): string => s.charAt(0).toLocaleUpperCase("fr") + s.slice(1);

const seanceTitle = (slug: string, studio: Studio): string =>
  studio.seances.find((s) => s.slug === slug)?.title ?? "Séance supprimée";

/** Titre d'un élément d'un jour ; une séance disparue se dit, sans son nom de note. */
export const itemTitle = (i: DayItem, studio: Studio): string =>
  "seance" in i ? seanceTitle(i.seance, studio) : i.label;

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
  return [
    ...lost.exceptions.map(
      (e: Exception) => `${dateTitle(start, e.week, e.day)} : ${planText(e.plan, studio)}`,
    ),
    ...lost.tests.map(
      (t) => `${dateTitle(start, t.week, t.day)} : test « ${repereLabel(t.repere, studio)} »`,
    ),
    ...lost.changes.map(
      (c) =>
        `Dose de ${stepLabel(c, studio)} (${seanceTitle(c.seance, studio)}) dès la semaine ${c.week}`,
    ),
  ];
}

export const repereLabel = (slug: string, studio: Studio): string =>
  studio.reperes?.find((r) => r.slug === slug)?.label ?? "Test supprimé";

export const stepLabel = (c: { seance: string; step: string }, studio: Studio): string =>
  studio.seances
    .find((s) => s.slug === c.seance)
    ?.phases.flatMap((p) => p.steps)
    .find((s) => s.id === c.step)?.label ?? "Exercice supprimé";

/** Sous-titre de la semaine type : vrai même quand des jours en diffèrent. */
export function typeLine(plan: WeekType): string {
  const n = plan.exceptions.length;
  return `répétée chaque semaine${n ? `, sauf ${n} jour${n > 1 ? "s" : ""}` : ""}`;
}

export type EvolutionDay = {
  day: Day;
  name: string;
  text: string;
  /** Ce que la semaine type prévoit ; vide si seule la note du jour change. */
  instead: string;
  note: string;
};
export type EvolutionDose = {
  key: string;
  change: DoseChange;
  label: string;
  seance: string;
  before: string;
  after: string;
};
export type EvolutionRow = {
  week: number;
  dates: string;
  now: boolean;
  days: EvolutionDay[];
  doses: EvolutionDose[];
  tests: { name: string; label: string }[];
  /** Rien ne change : ce que la ligne dit à la place ; vide sinon. */
  same: string;
};

export const doseKey = (t: { week: number; seance: string; step: string }): string =>
  `${t.week}:${t.seance}:${t.step}`;

/** Semaines et doses résolues d'un programme en cours de modification. */
export const resolvedWeeks = (plan: WeekType, start: string, studio: Studio) =>
  resolveSchedule(
    { slug: "", name: "", start, goal: "", rules: [], notes: "", ...fromWeekType(plan) },
    studio.seances,
  ).weeks;

/** Une ligne par semaine, avec seulement ce qui change cette semaine-là. */
export function evolutionRows(
  plan: WeekType,
  start: string,
  studio: Studio,
  today: string,
): EvolutionRow[] {
  const resolved = resolvedWeeks(plan, start, studio);
  const now = currentWeek({ start, weeks: plan.weeks }, today);
  let dosesFrom = 0;
  return Array.from({ length: plan.weeks }, (_, i): EvolutionRow => {
    const week = i + 1;
    const c = changesOf(plan, week);
    const kept = dosesFrom;
    if (c.doses.length > 0) dosesFrom = week;
    return {
      week,
      dates: weekRange(addDays(start, i * 7)),
      now: now === week,
      days: c.days.map((e) => {
        const text = planText(e.plan, studio);
        const instead = samePlan({ items: e.plan.items }, { items: plan.type[e.day]?.items ?? [] })
          ? ""
          : planText(plan.type[e.day], studio);
        return {
          day: e.day,
          name: upper(DAY_NAME[e.day]),
          text,
          instead,
          note: noteBeside(e.plan.note, text),
        };
      }),
      doses: c.doses.map((d) => {
        const before = resolved[i - 1]?.doses[d.seance]?.[d.step];
        return {
          key: doseKey(d),
          change: d,
          label: stepLabel(d, studio),
          seance: seanceTitle(d.seance, studio),
          before: before ? doseLine(before) : "",
          after: doseLine(d.dose),
        };
      }),
      tests: c.tests.map((t) => ({
        name: DAY_NAME[t.day],
        label: repereLabel(t.repere, studio),
      })),
      same:
        c.days.length + c.doses.length + c.tests.length > 0
          ? ""
          : `comme la semaine type${kept ? `, avec les doses de la semaine ${kept}` : ""}`,
    };
  });
}

/** Résumé de « Ce que la semaine travaille » : la semaine montrée, sinon celle en cours. */
export function coverageLine(
  p: Programme,
  studio: Studio,
  today: string,
  week: number | null,
): string {
  const { weeks } = resolveSchedule(p, studio.seances);
  const shown = weeks[(week ?? currentWeek(p, today) ?? 1) - 1] ?? weeks[0];
  if (!shown) return "";
  const { gestures } = weekCoverage(shown, studio.seances, studio.exercises);
  const sets = gestures.reduce((n, g) => n + g.total, 0);
  return sets ? `${sets} série${sets > 1 ? "s" : ""} de renfo` : "aucune série de renfo";
}

/** Rôle d'un jour, à la création seulement : il filtre les séances, la note ne le garde pas. */
export const ROLES = ["force", "souplesse", "cardio", "repos"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = {
  force: "Force",
  souplesse: "Souplesse",
  cardio: "Cardio",
  repos: "Repos",
};
const ROLE_TYPES: Record<Role, readonly SeanceType[]> = {
  force: ["renfo", "equilibre"],
  souplesse: ["souplesse", "mobilite"],
  cardio: ["cardio"],
  repos: [],
};
export type Choice = { key: string; title: string; item: DayItem };
export type ChoiceGroup = { title: string; choices: Choice[] };

/** Ce qu'on peut poser sur un jour ; avec un rôle, seulement ce qui lui va. */
export function dayChoices(studio: Studio, role?: Role): ChoiceGroup[] {
  if (role === "repos") return [];
  // L'échauffement du bilan de départ n'entre jamais dans un programme.
  const seances = studio.seances
    .filter((s) => !s.depart && !(role && s.quick))
    .sort((a, b) => a.title.localeCompare(b.title, "fr"));
  const choice = (s: (typeof seances)[number]): Choice => ({
    key: `seance:${s.slug}`,
    title: s.title,
    item: { seance: s.slug },
  });
  const fits = role ? seances.filter((s) => s.type && ROLE_TYPES[role].includes(s.type)) : seances;
  const untyped = role ? seances.filter((s) => !s.type) : [];
  const activities = role && role !== "cardio" ? [] : ACTIVITIES;
  return [
    { title: "Séances", choices: fits.map(choice) },
    {
      title: "Activités",
      choices: activities.map((activity) => ({
        key: `activity:${activity}`,
        title: ACTIVITY_LABELS[activity],
        item: { activity, label: ACTIVITY_LABELS[activity] },
      })),
    },
    { title: "Séances sans type", choices: untyped.map(choice) },
  ].filter((g) => g.choices.length > 0);
}

/** Un jour d'un programme neuf ; `before` reprend le jour de la semaine d'origine. */
export type NewDay = { role: Role | ""; key: string };

/**
 * Jours proposés en partant d'une autre semaine : ceux touchés à la main restent (posés ou non,
 * avec leur rôle et leur séance), les autres viennent de `type`.
 */
export function daysFrom(
  type: WeekType["type"],
  days: Partial<Record<Day, NewDay>>,
  touched: ReadonlySet<Day>,
): Partial<Record<Day, NewDay>> {
  return Object.fromEntries(
    DAYS.flatMap((day): [Day, NewDay][] => {
      const before = type[day] ? "before" : "";
      if (!touched.has(day)) return before ? [[day, { role: "", key: before }]] : [];
      const d = days[day];
      if (!d) return [];
      return [[day, !d.role || d.key === "before" ? { ...d, key: before } : d]];
    }),
  );
}

/** Semaine type d'un programme neuf : seulement ce qui a été choisi. Le rôle n'y est pas gardé. */
export function newWeek(
  studio: Studio,
  days: Partial<Record<Day, NewDay>>,
  before: WeekType["type"] = {},
): WeekType["type"] {
  const all = dayChoices(studio).flatMap((g) => g.choices);
  const type: WeekType["type"] = {};
  for (const day of DAYS) {
    const d = days[day];
    if (!d || d.role === "repos") continue;
    if (d.key === "before") {
      const plan = before[day];
      if (plan) type[day] = plan;
      continue;
    }
    const item = all.find((c) => c.key === d.key)?.item;
    if (item) type[day] = { items: [{ ...item, main: true }] };
  }
  return type;
}

/** Points à voir : ce que l'enregistrement refuserait, puis les règles d'entraînement. */
export function programmeIssues(d: ProgrammeDraft, studio: Studio): string[] {
  const fm = programmeFrontmatter(draftForm(d));
  const parsed = ProgrammeFrontmatter.safeParse(fm);
  const gone = fm.blocks.flatMap((b) =>
    DAYS.filter((day) =>
      b.days[day]?.items.some(
        (i) => "seance" in i && !studio.seances.some((s) => s.slug === i.seance),
      ),
    ).map((day) => `${upper(DAY_NAME[day])} : une séance prévue n'existe plus.`),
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
  // Deux programmes se chevauchent : le dernier commencé l'emporte, comme au téléphone.
  const now = all.filter((p) => currentWeek(p, today) !== null).at(-1);
  const row = (p: (typeof all)[number]): ProgrammeRow => {
    const week = currentWeek(p, today);
    const weeks = `${p.weeks} semaine${p.weeks > 1 ? "s" : ""}`;
    return {
      slug: p.slug,
      name: p.name || "Sans nom",
      line:
        week !== null
          ? p === now
            ? `Semaine ${week} sur ${p.weeks}`
            : `Remplacé le ${shortDayMonth(now!.start)}`
          : p.start > today
            ? `${weeks} · dès le ${shortDayMonth(p.start)}`
            : `${weeks} · fini le ${shortDayMonth(addDays(programmeEnd(p), -1))}`,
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
            line: n.errors[0] ? withoutPaths(n.errors[0], n.path) : "note illisible",
            dirty: false,
            unreadable: true,
          },
        ]
      : [];
  });
  return [
    { id: "now", title: "En cours", rows: now ? [now] : [] },
    { id: "next", title: "À venir", rows: all.filter((p) => p.start > today) },
    {
      id: "past",
      title: "Passés",
      rows: all.filter((p) => p.start <= today && p !== now).reverse(),
    },
  ]
    .map((g) => ({ ...g, rows: g.rows.map(row) }))
    .concat({ id: "bad", title: "Illisibles", rows: bad })
    .filter((g) => g.rows.length > 0);
}
