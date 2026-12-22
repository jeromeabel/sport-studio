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

export const itemLabel = (i: Item): string => ({ ...EQUIPMENT_LABELS, ...NEED_LABELS })[i];

/** Ce que l'exercice demande et qui n'est pas dans la liste. */
export const missingItems = (e: Exercise, available: ReadonlySet<Item>): Item[] =>
  [...e.equipment, ...(e.needs ?? [])].filter((i) => !available.has(i));

export type StepMissing = { step: string; name: string; missing: string[] };

/** Ce qui manque à chaque étape d'une séance (étapes en pause exclues). */
export function seanceMissing(
  seance: Pick<Seance, "phases">,
  studio: Pick<Studio, "exercises" | "reperes">,
  available: ReadonlySet<Item>,
): StepMissing[] {
  const bySlug = new Map(studio.exercises.map((e) => [e.slug, e]));
  const byImage = new Map(studio.exercises.flatMap((e) => e.postures.map((p) => [p.image, e])));
  const out: StepMissing[] = [];
  for (const step of seance.phases.flatMap((p) => p.steps)) {
    if (step.status === "paused") continue;
    const test = (studio.reperes ?? []).find((r) => r.slug === step.repere);
    // Un test ne déclare pas de matériel : ses images disent quel exercice il montre.
    const image = test?.images?.find((i) => i !== null && byImage.has(i));
    const exercise = step.slug ? bySlug.get(step.slug) : image ? byImage.get(image) : undefined;
    const missing = exercise ? missingItems(exercise, available) : [];
    if (!exercise || missing.length === 0) continue;
    out.push({
      step: step.id,
      name: test?.label ?? exercise.name,
      missing: missing.map(itemLabel),
    });
  }
  return out;
}

export const ownedFor = (owned: Materiel, seance: string): Set<Item> =>
  new Set<Item>([...owned.interieur, ...(owned.dehors.includes(seance) ? owned.exterieur : [])]);

/** Étapes infaisables d'une séance ; `at` = chemin de la note. */
export const seanceMaterielIssues = (
  at: string,
  seance: Pick<Seance, "phases"> & { slug: string },
  studio: Studio,
  owned: Materiel,
): string[] =>
  seanceMissing(seance, studio, ownedFor(owned, seance.slug)).map(
    (m) =>
      `${at} : étape ${m.step} : « ${m.name} » demande ${m.missing.join(", ")}, absent de ${MATERIEL_PATH}`,
  );

/** Étapes infaisables de toutes les séances du studio. */
export const materielIssues = (studio: Studio, owned: Materiel): string[] =>
  studio.seances.flatMap((s) =>
    seanceMaterielIssues(`data/seances/${s.slug}.md`, s, studio, owned),
  );

export type MaterielDiff = {
  /** Exercices qui deviennent faisables, ou ne le sont plus, chez soi ou dehors (noms). */
  gained: string[];
  lost: string[];
  /** Séances infaisables avec le nouveau matériel. */
  seances: { slug: string; title: string; missing: StepMissing[] }[];
};

/** Ce qu'un changement de matériel change ; `before` nul = rien n'était filtré. */
export function materielDiff(
  before: Materiel | null,
  after: Materiel,
  studio: Pick<Studio, "exercises" | "seances" | "reperes">,
): MaterielDiff {
  const all = (m: Materiel) => new Set<Item>([...m.interieur, ...m.exterieur]);
  const can = (e: Exercise, m: Materiel | null) => !m || missingItems(e, all(m)).length === 0;
  const names = (keep: (e: Exercise) => boolean) =>
    studio.exercises
      .filter(keep)
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b, "fr"));
  return {
    gained: names((e) => !can(e, before) && can(e, after)),
    lost: names((e) => can(e, before) && !can(e, after)),
    seances: studio.seances
      .map((s) => ({
        slug: s.slug,
        title: s.title,
        missing: seanceMissing(s, studio, ownedFor(after, s.slug)),
      }))
      .filter((s) => s.missing.length > 0),
  };
}
