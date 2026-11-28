import type { JournalEntry, SkipReason, StepLog } from "./journal.ts";
import { formatDose } from "./dose-view.ts";
import { mondayOf } from "./week.ts";

export type JournalWeek = { monday: string; entries: JournalEntry[] };

/** Entrées par date décroissante, groupées par semaine (lundi), plus récente d'abord. */
export function groupByWeek(entries: JournalEntry[]): JournalWeek[] {
  const startedAt = (e: JournalEntry) => (e.kind === "seance" ? e.startedAt : "");
  const sorted = [...entries].sort(
    (a, b) => b.date.localeCompare(a.date) || startedAt(b).localeCompare(startedAt(a)),
  );
  const weeks: JournalWeek[] = [];
  for (const e of sorted) {
    const monday = mondayOf(e.date);
    const last = weeks[weeks.length - 1];
    if (last && last.monday === monday) last.entries.push(e);
    else weeks.push({ monday, entries: [e] });
  }
  return weeks;
}

export function reasonText(reason: SkipReason | undefined, pain: number | undefined): string {
  if (reason === "pain") return pain !== undefined ? `douleur ${pain}/10` : "douleur";
  if (reason === "time") return "pas le temps";
  return "autre";
}

/** « 7 faites · 1 passée » (la partie passée est omise à zéro). */
export function stepCounts(steps: StepLog[]): string {
  const done = steps.filter((s) => s.state === "done").length;
  const skipped = steps.length - done;
  const parts = [`${done} ${done > 1 ? "faites" : "faite"}`];
  if (skipped > 0) parts.push(`${skipped} ${skipped > 1 ? "passées" : "passée"}`);
  return parts.join(" · ");
}

export function stepText(step: StepLog): string {
  if (step.state === "skipped") return `passée : ${reasonText(step.reason, step.pain)}`;
  const dose = step.done ? formatDose(step.done) : "";
  return [dose, step.adjusted ? "ajusté" : ""].filter(Boolean).join(" · ");
}
