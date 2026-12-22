import { z } from "zod";
import { EQUIPMENT_LABELS, NEED_LABELS } from "./kit.ts";
import { NoteError, parseNote } from "./note.ts";
import { EQUIPMENT, formatZodError, NEEDS, type Exercise, type Seance } from "./schema.ts";
import type { Studio } from "./studio.ts";

export const MATERIEL_PATH = "data/profil/materiel.md";

const Item = z.enum([...EQUIPMENT, ...NEEDS]);
export type Item = z.infer<typeof Item>;

/** Matériel de l'utilisateur ; `dehors` : slugs des séances faites dehors. */
export const Materiel = z
  .object({
    interieur: z.array(Item),
    exterieur: z.array(Item).default([]),
    dehors: z.array(z.string()).default([]),
  })
  .strict();
export type Materiel = z.infer<typeof Materiel>;

/** Matériel du profil (jamais dans le bundle) ; `materiel: null` si la note est invalide. */
export function parseMateriel(
  path: string,
  text: string,
): { materiel: Materiel | null; errors: string[] } {
  try {
    const r = Materiel.safeParse(parseNote(text).data);
    if (!r.success) return { materiel: null, errors: formatZodError(path, r.error) };
    return { materiel: r.data, errors: [] };
  } catch (e) {
    if (e instanceof NoteError) return { materiel: null, errors: [`${path} : ${e.message}`] };
    throw e;
  }
}

const itemLabel = (i: Item): string => ({ ...EQUIPMENT_LABELS, ...NEED_LABELS })[i];

/** Ce que l'exercice demande et qui n'est pas dans la liste. */
export const missingItems = (e: Exercise, available: ReadonlySet<Item>): Item[] =>
  [...e.equipment, ...(e.needs ?? [])].filter((i) => !available.has(i));

/** Étapes infaisables d'une séance (étapes en pause exclues) ; `at` = chemin de la note. */
export function seanceMaterielIssues(
  at: string,
  seance: Pick<Seance, "phases"> & { slug: string },
  studio: Studio,
  owned: Materiel,
): string[] {
  const available = new Set<Item>([
    ...owned.interieur,
    ...(owned.dehors.includes(seance.slug) ? owned.exterieur : []),
  ]);
  const bySlug = new Map(studio.exercises.map((e) => [e.slug, e]));
  const byImage = new Map(studio.exercises.flatMap((e) => e.postures.map((p) => [p.image, e])));
  const out: string[] = [];
  for (const step of seance.phases.flatMap((p) => p.steps)) {
    if (step.status === "paused") continue;
    const test = (studio.reperes ?? []).find((r) => r.slug === step.repere);
    // Un test ne déclare pas de matériel : ses images disent quel exercice il montre.
    const image = test?.images?.find((i) => i !== null && byImage.has(i));
    const exercise = step.slug ? bySlug.get(step.slug) : image ? byImage.get(image) : undefined;
    const missing = exercise ? missingItems(exercise, available) : [];
    if (!exercise || missing.length === 0) continue;
    const name = test?.label ?? exercise.name;
    out.push(
      `${at} : étape ${step.id} : « ${name} » demande ${missing.map(itemLabel).join(", ")}, absent de ${MATERIEL_PATH}`,
    );
  }
  return out;
}

/** Étapes infaisables de toutes les séances du studio. */
export const materielIssues = (studio: Studio, owned: Materiel): string[] =>
  studio.seances.flatMap((s) =>
    seanceMaterielIssues(`data/seances/${s.slug}.md`, s, studio, owned),
  );
