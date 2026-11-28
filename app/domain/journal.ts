import { z } from "zod";
import { ACTIVITIES, Dose, type Range } from "./schema.ts";

export const SKIP_REASONS = ["pain", "time", "other"] as const;
export const SkipReason = z.enum(SKIP_REASONS);
export type SkipReason = z.infer<typeof SkipReason>;

export const Pain = z.number().int().min(0).max(10);
export type Pain = z.infer<typeof Pain>;

/** `label` : instantané du libellé, le journal reste lisible quand le bundle change. */
export const StepLog = z
  .object({
    id: z.string(),
    slug: z.string().optional(),
    label: z.string(),
    state: z.enum(["done", "skipped"]),
    planned: Dose.optional(),
    done: Dose.optional(),
    adjusted: z.literal(true).optional(),
    reason: SkipReason.optional(),
    pain: Pain.optional(),
  })
  .strict();
export type StepLog = z.infer<typeof StepLog>;

export const SeanceEntry = z
  .object({
    kind: z.literal("seance"),
    id: z.string(),
    date: z.string(),
    startedAt: z.string(),
    seance: z.string(),
    programme: z.string().optional(),
    week: z.number().int().min(1).optional(),
    durationSec: z.number().int().min(0),
    pain: Pain,
    note: z.string(),
    steps: z.array(StepLog),
  })
  .strict();
export type SeanceEntry = z.infer<typeof SeanceEntry>;

export const ActivityEntry = z
  .object({
    kind: z.literal("activity"),
    id: z.string(),
    date: z.string(),
    activity: z.enum(ACTIVITIES),
    label: z.string(),
  })
  .strict();
export type ActivityEntry = z.infer<typeof ActivityEntry>;

export const JournalEntry = z.discriminatedUnion("kind", [SeanceEntry, ActivityEntry]);
export type JournalEntry = z.infer<typeof JournalEntry>;

export const JOURNAL_FORMAT = 1;

export const JournalExport = z
  .object({
    format: z.literal(JOURNAL_FORMAT),
    exportedAt: z.string(),
    entries: z.array(JournalEntry),
  })
  .strict();
export type JournalExport = z.infer<typeof JournalExport>;

/** Borne basse d'une valeur ou d'un intervalle. */
export function low(r: Range): number {
  return typeof r === "number" ? r : r[0];
}

const COMPARED = ["sets", "reps", "hold", "duration"] as const;
const CLEAN_END_PAIN = 3;

/** Étape propre : faite à la dose prévue, sans douleur signalée, douleur de fin ≤ 3. */
export function isCleanStep(step: StepLog, entry: SeanceEntry): boolean {
  if (step.state !== "done" || step.pain !== undefined || entry.pain > CLEAN_END_PAIN) return false;
  const { planned, done } = step;
  if (!planned) return true;
  return COMPARED.every((k) => {
    const p = planned[k];
    if (p === undefined) return true;
    const d = done?.[k];
    return d !== undefined && low(d) >= low(p);
  });
}

/** `| AAAA-MM-JJ | titre | douleur | note |` ; `|` échappé, retours à la ligne aplatis. */
export function toVaultLine(entry: SeanceEntry, title: string): string {
  const clean = (s: string) =>
    s
      .replace(/\s*[\r\n]+\s*/g, " ")
      .replace(/\|/g, "\\|")
      .trim();
  return `| ${entry.date} | ${clean(title)} | ${entry.pain} | ${clean(entry.note)} |`;
}

const startedAt = (e: JournalEntry) => (e.kind === "seance" ? e.startedAt : "");

/** Tri par date puis `startedAt` (une activité n'en a pas : elle passe d'abord). */
export function buildJournalExport(entries: JournalEntry[], now: string): JournalExport {
  const sorted = [...entries].sort(
    (a, b) => a.date.localeCompare(b.date) || startedAt(a).localeCompare(startedAt(b)),
  );
  return { format: JOURNAL_FORMAT, exportedAt: now, entries: sorted };
}
