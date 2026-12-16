import type { Bundle } from "./bundle.ts";
import { addDays } from "./calendar.ts";
import { formatDose } from "./dose-view.ts";
import { estimateMinutes } from "./minutes.ts";
import { addWeeks } from "./programme.ts";
import { DAYS, type Activity, type Day, type SeanceType } from "./schema.ts";
import type { JournalEntry } from "./journal.ts";
import { isItemDone, principalItem, programmeWeek, weekAt } from "./week.ts";

export type WeeklyLine = {
  key: string;
  label: string;
  seance?: string;
  type?: SeanceType;
  activity?: Activity;
  days: Day[];
  minutes?: number;
};

export type ProgrammeSummary = {
  name: string;
  goal: string;
  start: string;
  end: string;
  weeks: number;
  current: number | null;
  phase: "before" | "during" | "after";
  weekly: WeeklyLine[];
  changes: { week: number; lines: string[] }[];
  rules: { title: string; items: string[] }[];
};

const MONTHS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

/** `2026-12-27` → `27 déc.`. */
export function shortDate(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[m! - 1]}`;
}

/**
 * Sous-titre de la ligne « Programme » (page Exercices) : où on en est, puis l'objectif.
 * « Semaine 2 sur 8 · Régularité » ; avant le début « Commence le 30 nov. » ; après « Terminé ».
 */
export function programmeLinkSub(
  s: Pick<ProgrammeSummary, "goal" | "start" | "weeks" | "current" | "phase">,
): string {
  const where =
    s.phase === "before"
      ? `Commence le ${shortDate(s.start)}`
      : s.phase === "after" || s.current === null
        ? "Terminé"
        : `Semaine ${s.current} sur ${s.weeks}`;
  return [where, s.goal.trim()].filter(Boolean).join(" · ");
}

/**
 * Résumé lisible du programme : semaine type de la semaine courante (1 avant le début, vide après
 * la fin), ce qui change d'une semaine à l'autre, règles. `null` sans programme.
 */
export function programmeSummary(a: { bundle: Bundle; today: string }): ProgrammeSummary | null {
  const p = a.bundle.programme;
  if (!p) return null;
  const { week, phase, plan } = programmeWeek(p, a.today);
  const lines = new Map<string, WeeklyLine>();
  if (phase !== "after") {
    for (const day of DAYS) {
      const items = plan.days[day]?.items ?? [];
      const main = principalItem({ items });
      const ordered = main ? [main, ...items.filter((i) => i !== main)] : [];
      for (const item of ordered) {
        const key = "seance" in item ? item.seance : `activity:${item.label}`;
        const known = lines.get(key);
        if (known) {
          known.days.push(day);
          continue;
        }
        if ("seance" in item) {
          const seance = a.bundle.seances.find((s) => s.slug === item.seance);
          lines.set(key, {
            key,
            label: seance?.title ?? item.seance,
            seance: item.seance,
            ...(seance?.type !== undefined && { type: seance.type }),
            days: [day],
            ...(seance && { minutes: estimateMinutes(seance) }),
          });
        } else {
          lines.set(key, { key, label: item.label, activity: item.activity, days: [day] });
        }
      }
    }
  }
  const stepLabel = (seance: string, step: string): string | undefined =>
    a.bundle.seances
      .find((s) => s.slug === seance)
      ?.phases.flatMap((ph) => ph.steps)
      .find((st) => st.id === step)?.label;
  const changes = p.schedule
    .filter((w) => w.week > 1)
    .sort((x, y) => x.week - y.week)
    .map((w) => {
      const texts = w.changed.flatMap((c) => {
        const label = stepLabel(c.seance, c.step);
        const dose = w.doses[c.seance]?.[c.step];
        if (label === undefined || dose === undefined) return [];
        return [`${label} ${formatDose(dose)}`];
      });
      return { week: w.week, lines: [...new Set(texts)] };
    })
    .filter((c) => c.lines.length > 0);
  return {
    name: p.name,
    goal: p.goal,
    start: p.start,
    end: addDays(addWeeks(p.start, p.weeks), -1),
    weeks: p.weeks,
    current: phase === "during" ? week : null,
    phase,
    weekly: [...lines.values()],
    changes,
    rules: p.rules,
  };
}

export type GridCell = {
  day: Day;
  date: string;
  /** `rest` : jour sans élément principal. */
  kind: "seance" | "activity" | "rest";
  label: string;
  seance?: string;
  type?: SeanceType;
  activity?: Activity;
  /** Séance ou activité principale déjà faite ce jour-là (jamais de « pas fait » : pas de retard). */
  done: boolean;
};

export type GridWeek = {
  week: number;
  /** Semaine contenant `today`. */
  current: boolean;
  cells: GridCell[];
};

/**
 * Grille du programme : une ligne par semaine, une case par jour (élément principal prévu).
 * Le « fait » vient du journal ; un jour passé non fait n'est pas signalé.
 */
export function programGrid(a: {
  bundle: Bundle;
  today: string;
  entries: JournalEntry[];
}): GridWeek[] {
  const p = a.bundle.programme;
  if (!p) return [];
  const current = weekAt(p, a.today);
  return [...p.schedule]
    .sort((x, y) => x.week - y.week)
    .map((w) => ({
      week: w.week,
      current: w.week === current,
      cells: DAYS.map((day, i): GridCell => {
        const date = addDays(addWeeks(p.start, w.week - 1), i);
        const main = principalItem(w.days[day] ?? { items: [] });
        if (!main) return { day, date, kind: "rest", label: "Libre", done: false };
        const done = isItemDone(main, date, a.entries);
        if ("seance" in main) {
          const seance = a.bundle.seances.find((s) => s.slug === main.seance);
          return {
            day,
            date,
            kind: "seance",
            label: seance?.title ?? main.seance,
            seance: main.seance,
            ...(seance?.type !== undefined && { type: seance.type }),
            done,
          };
        }
        return { day, date, kind: "activity", label: main.label, activity: main.activity, done };
      }),
    }));
}
