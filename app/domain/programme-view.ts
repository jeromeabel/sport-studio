import type { Bundle } from "./bundle.ts";
import { addDays } from "./calendar.ts";
import { formatDose } from "./dose-view.ts";
import { estimateMinutes } from "./minutes.ts";
import { addWeeks, phaseRounds } from "./programme.ts";
import { DAYS, type Activity, type Day, type SeanceType } from "./schema.ts";
import { principalItem, programmeWeek } from "./week.ts";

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
  type Week = (typeof p.schedule)[number];
  /** Tours qui changent d'une semaine à l'autre ; la phase n'est dite que s'il y en a plusieurs. */
  const roundLines = (w: Week, before: Week): string[] =>
    a.bundle.seances.flatMap((s) => {
      const phases = s.phases.filter((ph) => ph.rounds);
      return phases.flatMap((ph) => {
        const n = phaseRounds(ph, w.rounds?.[s.slug])!.count;
        if (n === phaseRounds(ph, before.rounds?.[s.slug])!.count) return [];
        const name = phases.length > 1 ? `${s.title}, ${ph.title}` : s.title;
        return [`${name} : ${n} tour${n > 1 ? "s" : ""}`];
      });
    });
  const weeks = [...p.schedule].sort((x, y) => x.week - y.week);
  const changes = weeks
    .slice(1)
    .map((w, i) => {
      const texts = w.changed.flatMap((c) => {
        const label = stepLabel(c.seance, c.step);
        const dose = w.doses[c.seance]?.[c.step];
        if (label === undefined || dose === undefined) return [];
        return [`${label} ${formatDose(dose)}`];
      });
      return { week: w.week, lines: [...new Set([...texts, ...roundLines(w, weeks[i]!)])] };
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
