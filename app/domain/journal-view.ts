import type { SkipReason, StepLog } from "./journal.ts";
import { formatDose } from "./dose-view.ts";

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
