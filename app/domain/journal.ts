import { z } from "zod";
import { REPERE_KINDS } from "./repere-kind.ts";
import { ACTIVITIES, Dose, type Range } from "./schema.ts";
import { TRENDS } from "./trend.ts";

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
    /** Test visé par l'étape d'un bilan (lot 17b) ; son résultat est un relevé à part. */
    repere: z.string().optional(),
    label: z.string(),
    state: z.enum(["done", "skipped"]),
    planned: Dose.optional(),
    done: Dose.optional(),
    /** Séries refaites après coup (« Refaire »), en plus de `done`. */
    redone: z.number().int().min(1).optional(),
    adjusted: z.literal(true).optional(),
    reason: SkipReason.optional(),
    pain: Pain.optional(),
    note: z.string().optional(),
  })
  .strict();
export type StepLog = z.infer<typeof StepLog>;

export const SEANCE_STATUSES = ["stopped", "declared"] as const;

/** `status` absent = séance menée au bout ; `stopped` = arrêtée ; `declared` = faite, sans détail. */
export const SeanceEntry = z
  .object({
    kind: z.literal("seance"),
    id: z.string(),
    date: z.string(),
    startedAt: z.string(),
    seance: z.string(),
    /** Slug de la séance de la semaine que celle-ci remplace (imprévu « remplacer »). */
    replaces: z.string().optional(),
    programme: z.string().optional(),
    week: z.number().int().min(1).optional(),
    durationSec: z.number().int().min(0),
    pain: Pain.optional(),
    note: z.string(),
    steps: z.array(StepLog),
    status: z.enum(SEANCE_STATUSES).optional(),
    plannedSteps: z.number().int().min(1).optional(),
    updatedAt: z.string().optional(),
    /** Effacé : l'entrée reste pour que l'effacement se propage à la fusion. */
    removed: z.literal(true).optional(),
  })
  .strict()
  .superRefine((e, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: "custom", message });
    if (e.status === "stopped" && e.plannedSteps === undefined)
      bad("`stopped` demande `plannedSteps`");
    if (e.status === "declared" && (e.steps.length > 0 || e.durationSec !== 0))
      bad("`declared` : ni étapes ni durée");
  });
export type SeanceEntry = z.infer<typeof SeanceEntry>;

export const ActivityEntry = z
  .object({
    kind: z.literal("activity"),
    id: z.string(),
    date: z.string(),
    /** Absent = activité libre. */
    activity: z.enum(ACTIVITIES).optional(),
    label: z.string().trim().min(1),
    durationMin: z.number().int().min(1).optional(),
    /** Footing : distance du jour, gardée même si le parcours change ensuite. */
    distanceKm: z.number().positive().optional(),
    /** `id` du parcours choisi ; absent = autre distance. */
    parcours: z.string().optional(),
    note: z.string().optional(),
    replaces: z.string().optional(),
    updatedAt: z.string().optional(),
    /** Effacé : l'entrée reste pour que l'effacement se propage à la fusion. */
    removed: z.literal(true).optional(),
  })
  .strict();
export type ActivityEntry = z.infer<typeof ActivityEntry>;

export const IMPREVU_REASONS = ["time", "fatigue", "health", "other"] as const;
export const IMPREVU_CHOICES = ["moved", "replaced", "rest", "dropped"] as const;
export type ImprevuReason = (typeof IMPREVU_REASONS)[number];
export type ImprevuChoice = (typeof IMPREVU_CHOICES)[number];

export const IMPREVU_REASON_TEXT: Record<ImprevuReason, string> = {
  time: "Pas le temps",
  fatigue: "Fatigue",
  health: "Santé / douleur",
  other: "Autre",
};

/** Retrait d'une séance : id déterministe, un seul imprévu par séance et par jour. */
export const imprevuId = (date: string, seance: string): string => `imprevu-${date}-${seance}`;

export const ImprevuEntry = z
  .object({
    kind: z.literal("imprevu"),
    id: z.string(),
    date: z.string(),
    seance: z.string(),
    programme: z.string().optional(),
    week: z.number().int().min(1).optional(),
    reason: z.enum(IMPREVU_REASONS).optional(),
    choice: z.enum(IMPREVU_CHOICES),
    to: z.string().optional(),
    replacement: z.string().optional(),
    progress: z
      .object({ done: z.number().int().min(0), of: z.number().int().min(1) })
      .strict()
      .optional(),
    pain: Pain.optional(),
    note: z.string().optional(),
    updatedAt: z.string().optional(),
    /** Effacé : l'entrée reste pour que l'effacement se propage à la fusion. */
    removed: z.literal(true).optional(),
  })
  .strict()
  .superRefine((e, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: "custom", message });
    if ((e.to !== undefined) !== (e.choice === "moved"))
      bad("`to` va avec `moved`, et seulement lui");
    if ((e.replacement !== undefined) !== (e.choice === "replaced"))
      bad("`replacement` va avec `replaced`, et seulement lui");
    if (e.choice === "rest" && e.reason !== "health") bad("`rest` demande la raison `health`");
  });
export type ImprevuEntry = z.infer<typeof ImprevuEntry>;

/** Réponse d'un bilan de départ : déclarée, « je ne sais pas », passée. Absent : test fait. */
export const RELEVE_MODES = ["declare", "inconnu", "passe"] as const;
export type ReleveMode = (typeof RELEVE_MODES)[number];

/**
 * Relevé d'un repère (lot 15) : `text` et `label` sont des instantanés, le journal reste lisible
 * quand les repères changent. Ne compte ni comme séance ni comme jour tenu.
 */
export const ReleveEntry = z
  .object({
    kind: z.literal("releve"),
    id: z.string(),
    date: z.string(),
    repere: z.string(),
    label: z.string().trim().min(1),
    value: z.number().min(0),
    text: z.string(),
    /** Nature du test à la saisie (= `kind` du repère) ; absent sur les anciens relevés. */
    unit: z.enum(REPERE_KINDS).optional(),
    /** Quantité (fois ou secondes) avec la marche, bilan de départ (lot 18). */
    amount: z.number().int().min(0).optional(),
    /** Niveau de chaque côté (test `sides`, lot 20) ; `value` est le moins haut des deux. */
    sides: z
      .object({ left: z.number().int().min(0), right: z.number().int().min(0) })
      .strict()
      .optional(),
    /** Réponse de départ, jamais un test fait : ne compte pas comme palier atteint. */
    mode: z.enum(RELEVE_MODES).optional(),
    /** Conditions d'une pesée (lot 26) : heure `HH:MM`, à jeun. Absents : non dits, jamais devinés. */
    time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional(),
    fasting: z.literal(true).optional(),
    note: z.string().optional(),
    updatedAt: z.string().optional(),
    /** Effacé : l'entrée reste pour que l'effacement se propage à la fusion. */
    removed: z.literal(true).optional(),
  })
  .strict();
export type ReleveEntry = z.infer<typeof ReleveEntry>;
export type Sides = NonNullable<ReleveEntry["sides"]>;

/** Note du jour (lot 17) : une par jour, `id` = `note-<date>` ; vider = `removed`. */
export const NoteEntry = z
  .object({
    kind: z.literal("note"),
    id: z.string(),
    date: z.string(),
    text: z.string(),
    updatedAt: z.string(),
    removed: z.literal(true).optional(),
  })
  .strict();
export type NoteEntry = z.infer<typeof NoteEntry>;

/** Note d'un endroit surveillé (lot 27) : une par endroit et par jour, `id` = `endroit-<date>-<endroit>`. */
export const EndroitEntry = z
  .object({
    kind: z.literal("endroit"),
    id: z.string(),
    date: z.string(),
    endroit: z.string(),
    /** Instantané du nom. */
    label: z.string().trim().min(1),
    text: z.string().optional(),
    trend: z.enum(TRENDS).optional(),
    intensity: Pain.optional(),
    updatedAt: z.string(),
    removed: z.literal(true).optional(),
  })
  .strict();
export type EndroitEntry = z.infer<typeof EndroitEntry>;

export const JournalEntry = z.discriminatedUnion("kind", [
  SeanceEntry,
  ActivityEntry,
  ImprevuEntry,
  ReleveEntry,
  NoteEntry,
  EndroitEntry,
]);
export type JournalEntry = z.infer<typeof JournalEntry>;

/** Toute entrée s'efface par `removed`, jamais en dur : l'ordinateur doit l'apprendre. */
export const isLive = (e: JournalEntry): boolean => e.removed !== true;

/** Le seul filtre des entrées effacées : à poser à l'entrée de toute lecture. */
export const liveEntries = (entries: readonly JournalEntry[]): JournalEntry[] =>
  entries.filter(isLive);

export const JOURNAL_FORMAT = 2;

export const JournalExport = z
  .object({
    format: z.union([z.literal(1), z.literal(JOURNAL_FORMAT)]),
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

/** Étape propre : faite à la dose prévue, sans douleur signalée, douleur de fin absente ou ≤ 3. */
export function isCleanStep(step: StepLog, entry: SeanceEntry): boolean {
  const endPainOk = entry.pain === undefined || entry.pain <= CLEAN_END_PAIN;
  if (step.state !== "done" || step.repere !== undefined || step.pain !== undefined || !endPainOk)
    return false;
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
  return `| ${entry.date} | ${clean(title)} | ${entry.pain ?? ""} | ${clean(entry.note)} |`;
}

const startedAt = (e: JournalEntry) => (e.kind === "seance" ? e.startedAt : "");

/** Tri par date puis `startedAt` (activité et imprévu n'en ont pas : ils passent d'abord). */
export function buildJournalExport(entries: JournalEntry[], now: string): JournalExport {
  const sorted = [...entries].sort(
    (a, b) => a.date.localeCompare(b.date) || startedAt(a).localeCompare(startedAt(b)),
  );
  return { format: JOURNAL_FORMAT, exportedAt: now, entries: sorted };
}
