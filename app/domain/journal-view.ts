import type { SkipReason, StepLog } from "./journal.ts";
import { formatDose } from "./dose-view.ts";

/** Raison d'une étape passée ; aucune raison donnée → "" (« Passer » n'en demande plus). */
export function reasonText(reason: SkipReason | undefined, pain: number | undefined): string {
  if (reason === "pain") return pain !== undefined ? `douleur ${pain}/10` : "douleur";
  if (reason === "time") return "pas le temps";
  if (reason === "other") return "autre";
  return "";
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
  if (step.state === "skipped") {
    const why = reasonText(step.reason, step.pain);
    return why ? `passée : ${why}` : "passée";
  }
  const dose = step.done ? formatDose(step.done) : "";
  return [dose, step.adjusted ? "ajusté" : ""].filter(Boolean).join(" · ");
}

/** Sous la ligne d'étape : « douleur N/10 » (nombre seul) et la note telle quelle. */
export function stepDetail(step: StepLog): string {
  const painSaid = step.state === "skipped" && step.reason === "pain";
  return [step.pain !== undefined && !painSaid && `douleur ${step.pain}/10`, step.note]
    .filter(Boolean)
    .join(" · ");
}
