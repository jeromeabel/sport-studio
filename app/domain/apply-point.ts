import { deepEqualDose } from "./dose-view.ts";
import { addWeeks, resolveSchedule } from "./programme.ts";
import { withTotalWeeks } from "./programme-edit.ts";
import { pointProgress, type PointItem, type PointProposition } from "./proposition.ts";
import type { Block, Change, Dose, Programme, ProgrammeFrontmatter, Seance } from "./schema.ts";

export type TargetWeek = { ok: true; week: number; monday: string } | { ok: false; reason: string };

const DAY_MS = 86_400_000;
const utc = (iso: string): number => {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
};
const shortDate = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Semaine du programme (1-based) qui suit celle de `today` ; les changements y prennent effet. */
export function targetWeek(p: { start: string; weeks: number }, today: string): TargetWeek {
  if (today < p.start) {
    return {
      ok: false,
      reason: `programme pas encore commencé (début lundi ${shortDate(p.start)})`,
    };
  }
  const current = Math.floor((utc(today) - utc(p.start)) / (7 * DAY_MS)) + 1;
  const week = current + 1;
  if (week > p.weeks) {
    return {
      ok: false,
      reason: "programme fini — créer la suite (Programmes → À la suite) puis refaire le point",
    };
  }
  return { ok: true, week, monday: addWeeks(p.start, current) };
}

export type ApplyPointResult =
  | {
      ok: true;
      programme: ProgrammeFrontmatter;
      proposition: PointProposition;
      changed: boolean;
      week: number;
      monday: string;
    }
  | { ok: false; reason: string };

/** Ajoute `news` aux changes existants ; un change sur la même étape est remplacé. */
function mergeChanges(existing: Change[], news: Change[]): Change[] {
  const replaced = (c: Change) => news.some((n) => n.seance === c.seance && n.step === c.step);
  return [...existing.filter((c) => !replaced(c)), ...news];
}

/** Coupe le programme au début de la semaine `week` et y ajoute `news`. */
function cutAt(p: ProgrammeFrontmatter, week: number, news: Change[]): Block[] {
  const blocks: Block[] = [];
  let first = 1;
  for (const b of p.blocks) {
    const last = first + b.weeks - 1;
    if (week < first || week > last) {
      blocks.push(b);
    } else if (week === first) {
      blocks.push({ ...b, changes: mergeChanges(b.changes, news) });
    } else {
      const head = week - first;
      blocks.push(
        { ...b, weeks: head },
        { days: structuredClone(b.days), weeks: b.weeks - head, changes: news },
      );
    }
    first = last + 1;
  }
  return blocks;
}

export function applyPoint(
  p: Programme,
  seances: Seance[],
  prop: PointProposition,
  today: string,
): ApplyPointResult {
  if (prop.status !== "open") return { ok: false, reason: "proposition déjà traitée" };
  if (prop.programme !== p.slug)
    return { ok: false, reason: "proposition pour un autre programme" };
  if (!pointProgress(prop).canApply) {
    return { ok: false, reason: "décider chaque ligne, au moins une acceptée" };
  }
  const target = targetWeek(p, today);
  if (!target.ok) return target;

  const resolved = resolveSchedule(p, seances).weeks[target.week - 1]?.doses ?? {};
  const news: Change[] = [];
  const items = prop.items.map((it): PointItem => {
    if (it.decision !== "accepted" && it.decision !== "modified") return it;
    const step = seances
      .find((s) => s.slug === it.seance)
      ?.phases.flatMap((ph) => ph.steps)
      .find((s) => s.id === it.step);
    if (!step) return { ...it, outcome: "blocked", outcomeNote: "étape introuvable" };
    if (step.status) {
      return {
        ...it,
        outcome: "blocked",
        outcomeNote: "étape en pause ou en prudence : voir avec le soignant",
      };
    }
    const dose: Dose | undefined = it.decision === "modified" ? it.final : it.to;
    if (!dose || !deepEqualDose(it.from, resolved[it.seance]?.[it.step])) {
      return {
        ...it,
        outcome: "obsolete",
        outcomeNote: "le programme a changé depuis la proposition",
      };
    }
    const change: Change = { seance: it.seance, step: it.step, dose: structuredClone(dose) };
    const i = news.findIndex((c) => c.seance === it.seance && c.step === it.step);
    if (i >= 0) news[i] = change;
    else news.push(change);
    return { ...it, outcome: "applied" };
  });

  const proposition: PointProposition = { ...prop, status: "done", items };
  const changed = news.length > 0;
  const programme = changed ? withTotalWeeks({ ...p, blocks: cutAt(p, target.week, news) }) : p;
  return { ok: true, programme, proposition, changed, week: target.week, monday: target.monday };
}
