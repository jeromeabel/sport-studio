import { z } from "zod";
import { pickActiveProgramme, resolveSchedule } from "./programme";
import { Day, DayPlan, Dose, EXERCISE_TYPES, Step } from "./schema";
import type { Exercise, Seance } from "./schema";
import type { Studio } from "./studio";

export const BUNDLE_FORMAT = 1;

const ManifestSchema = z.object({ format: z.literal(BUNDLE_FORMAT), compiledAt: z.iso.datetime() });

const BundleExercise = z.object({
  slug: z.string(),
  name: z.string(),
  type: z.enum(EXERCISE_TYPES),
  zones: z.array(z.string()),
  dose: Dose.optional(),
  doseNote: z.string().optional(),
  cues: z.array(z.string()),
  postures: z.array(z.object({ image: z.string().startsWith("postures/"), label: z.string() })),
});

const BundleSeance = z.object({
  slug: z.string(),
  title: z.string(),
  quick: z.boolean().optional(),
  phases: z.array(
    z.object({ title: z.string(), subtitle: z.string().optional(), steps: z.array(Step) }),
  ),
});

const BundleProgramme = z.object({
  slug: z.string(),
  name: z.string(),
  start: z.string(),
  weeks: z.number().int(),
  goal: z.string(),
  rules: z.array(z.object({ title: z.string(), items: z.array(z.string()) })),
  schedule: z.array(
    z.object({
      week: z.number().int(),
      block: z.number().int(),
      days: z.partialRecord(Day, DayPlan),
      doses: z.record(z.string(), z.record(z.string(), Dose)),
      changed: z.array(z.object({ seance: z.string(), step: z.string() })),
    }),
  ),
});

/** Contenu des cinq fichiers JSON du bundle, validable à l'import (lot 2). */
export const BundleSchema = z.object({
  manifest: ManifestSchema,
  exos: z.array(BundleExercise),
  seances: z.array(BundleSeance),
  programme: BundleProgramme.nullable(),
  conseils: z.array(z.never()),
});
export type Bundle = z.infer<typeof BundleSchema>;

const postureFile = (image: string) => `postures/${image}`;

const toExercise = (e: Exercise): Bundle["exos"][number] => ({
  slug: e.slug,
  name: e.name,
  type: e.type,
  zones: e.zones,
  ...(e.dose !== undefined && { dose: e.dose }),
  ...(e.doseNote !== undefined && { doseNote: e.doseNote }),
  cues: e.cues,
  postures: e.postures.map((p) => ({ image: postureFile(p.image), label: p.label })),
});

const toSeance = (s: Seance): Bundle["seances"][number] => ({
  slug: s.slug,
  title: s.title,
  ...(s.quick !== undefined && { quick: s.quick }),
  phases: s.phases,
});

const encode = (value: unknown): Uint8Array =>
  new TextEncoder().encode(JSON.stringify(value, null, 2));

/**
 * Pur. `postures` : chemin dans le bundle → chemin source relatif à la racine ; la couche Node
 * lit ces octets. Le programme actif est résolu ; ses erreurs bloquent le bundle.
 */
export function buildBundle(
  studio: Studio,
  today: string,
  now: string,
): { files: Record<string, Uint8Array>; postures: Record<string, string>; errors: string[] } {
  const active = pickActiveProgramme(studio.programmes, today);
  const resolved = active ? resolveSchedule(active, studio.seances) : null;
  if (resolved && resolved.errors.length > 0) {
    return { files: {}, postures: {}, errors: resolved.errors };
  }
  const programme =
    active && resolved
      ? {
          slug: active.slug,
          name: active.name,
          start: active.start,
          weeks: active.weeks,
          goal: active.goal,
          rules: active.rules,
          schedule: resolved.weeks,
        }
      : null;
  const postures = Object.fromEntries(
    studio.exercises.flatMap((e) =>
      e.postures.map(
        (p) =>
          [
            postureFile(p.image),
            `${e.private ? "data/catalogue" : "catalogue"}/${p.image}`,
          ] as const,
      ),
    ),
  );
  const files = {
    "manifest.json": encode({ format: BUNDLE_FORMAT, compiledAt: now }),
    "exos.json": encode(studio.exercises.map(toExercise)),
    "seances.json": encode(studio.seances.map(toSeance)),
    "programme.json": encode(programme),
    "conseils.json": encode([]),
  };
  return { files, postures, errors: [] };
}
