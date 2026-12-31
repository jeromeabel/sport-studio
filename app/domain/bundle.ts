import { z } from "zod";
import { bodyFields } from "./body.ts";
import { variantsOf } from "./note.ts";
import { CONSEIL_SOURCES, ConseilAnchor, ConseilText, isoDate, type Conseil } from "./conseil.ts";
import { BundleReponse } from "./reponses.ts";
import { WebRef, webRefs, type Ref } from "./refs.ts";
import { BundleEndroit } from "./endroit-notes.ts";
import { ParcoursList } from "./parcours.ts";
import { Repere } from "./reperes.ts";
import { ExerciseSide } from "./side.ts";
import { pickActiveProgramme, resolveSchedule, type ResolvedWeek } from "./programme.ts";
import { estimateMinutes } from "./minutes.ts";
import {
  Day,
  DayPlan,
  Dose,
  EXERCISE_TYPES,
  EquipmentList,
  Joints,
  MOVEMENTS,
  Muscles,
  PLACES,
  ProgrammeTest,
  SEANCE_TYPES,
  Step,
  Rounds,
} from "./schema.ts";
import type { Exercise, Programme, Seance } from "./schema.ts";
import type { Studio } from "./studio.ts";

/** Format 2 : `conseils.json` porte les conseils actifs. Le format 1 reste lisible. */
export const BUNDLE_FORMAT = 2;

/** Noms des fichiers JSON du bundle (hors `postures/`). */
export const BUNDLE_FILES = {
  manifest: "manifest.json",
  exos: "exos.json",
  seances: "seances.json",
  programme: "programme.json",
  conseils: "conseils.json",
  reperes: "reperes.json",
  reponses: "reponses.json",
  parcours: "parcours.json",
  endroits: "endroits.json",
} as const;

const ManifestSchema = z.object({
  format: z.union([z.literal(1), z.literal(2)]),
  compiledAt: z.iso.datetime(),
});

const BundleConseil = z.object({
  id: z.string(),
  source: z.enum(CONSEIL_SOURCES),
  date: isoDate,
  anchor: ConseilAnchor,
  text: ConseilText,
});

const BundleExercise = z.object({
  slug: z.string(),
  name: z.string(),
  type: z.enum(EXERCISE_TYPES),
  zones: z.array(z.string()),
  /** Geste, muscles, articulations (lot 16) ; facultatifs : un bundle plus ancien se lit. */
  movement: z.enum(MOVEMENTS).optional(),
  muscles: Muscles.optional(),
  joints: Joints.optional(),
  equipment: EquipmentList,
  place: z.enum(PLACES).optional(),
  dose: Dose.optional(),
  doseNote: z.string().optional(),
  /** Écarts de forme ; facultatif : un bundle plus ancien se lit. */
  gaps: z.array(z.string()).optional(),
  /** Mot du côté et côté montré ; facultatif : un bundle plus ancien se lit. */
  side: ExerciseSide.optional(),
  cues: z.array(z.string()),
  /** « Variantes et repères » de la note ; facultatif : un bundle plus ancien se lit. */
  variants: z.array(z.string()).optional(),
  /** Liens web choisis ; facultatif : un bundle plus ancien se lit. */
  refs: z.array(WebRef).optional(),
  postures: z.array(z.object({ image: z.string().startsWith("postures/"), label: z.string() })),
});

const BundleSeance = z.object({
  slug: z.string(),
  title: z.string(),
  quick: z.boolean().optional(),
  daily: z.boolean().optional(),
  depart: z.literal(true).optional(),
  light: z.boolean().optional(),
  type: z.enum(SEANCE_TYPES).optional(),
  variantOf: z.string().optional(),
  /** Durée estimée (lot 11a) ; facultative : un bundle plus ancien se lit. */
  minutes: z.number().int().min(1).optional(),
  refs: z.array(WebRef).optional(),
  phases: z.array(
    z.object({
      title: z.string(),
      subtitle: z.string().optional(),
      /** Phase en tours (lot 20) ; facultatif : un bundle plus ancien se lit. */
      rounds: Rounds.optional(),
      steps: z.array(Step),
    }),
  ),
});

const BundleProgramme = z.object({
  slug: z.string(),
  name: z.string(),
  start: z.string(),
  weeks: z.number().int().min(1),
  goal: z.string(),
  rules: z.array(z.object({ title: z.string(), items: z.array(z.string()) })),
  tests: z.array(ProgrammeTest).optional(),
  keys: z.array(z.string()).optional(),
  schedule: z
    .array(
      z.object({
        week: z.number().int(),
        block: z.number().int(),
        days: z.partialRecord(Day, DayPlan),
        doses: z.record(z.string(), z.record(z.string(), Dose)),
        changed: z.array(z.object({ seance: z.string(), step: z.string() })),
        rounds: z.record(z.string(), z.record(z.string(), z.number().int().min(1))).optional(),
      }),
    )
    .min(1, "programme sans semaine"),
});

/**
 * Contenu des fichiers JSON du bundle (format 2 : conseils actifs), validable à l'import (lot 2).
 *
 * Règle de dose : SEULE la dose de l'étape, résolue par semaine (`programme.schedule[].doses`),
 * pilote le minuteur. La `dose` d'un exercice est un défaut que le studio recopie dans une
 * nouvelle étape, jamais un repli à l'exécution. Une étape sans dose n'a pas d'entrée dans
 * `doses` : l'appli affiche « Fait ».
 */
export const BundleSchema = z.object({
  manifest: ManifestSchema,
  exos: z.array(BundleExercise),
  seances: z.array(BundleSeance),
  programme: BundleProgramme.nullable(),
  // Format 1 : `conseils.json` valait toujours `[]` (lecture : forcé à `[]`).
  conseils: z.array(BundleConseil),
  /** Repères (lot 15) ; facultatif : un bundle plus ancien se lit. */
  reperes: z.array(Repere).optional(),
  /** Réponses du coach (lot 17b) ; facultatif. */
  reponses: z.array(BundleReponse).optional(),
  /** Parcours de footing (lot 26) ; facultatif. */
  parcours: ParcoursList.optional(),
  /** Endroits du corps (lot 27) : noms et dernière intensité, rien d'autre du profil ; facultatif. */
  endroits: z.array(BundleEndroit).optional(),
});
export type Bundle = z.infer<typeof BundleSchema>;
export type BundleExercise = Bundle["exos"][number];

const carteFile = (image: string) => `parcours/${image}`;
const postureFile = (image: string) => `postures/${image}`;

/** Variantes d'un exercice, au format du bundle : pas de clé quand la note n'en a pas. */
export const variantsField = (e: Exercise): { variants?: string[] } => {
  const variants = variantsOf(e.notes);
  return variants.length > 0 ? { variants } : {};
};

/** Liens web seulement : un lien interne ne s'ouvre que dans le studio et n'en sort pas. */
export const refsField = (x: { refs?: Ref[] }): { refs?: WebRef[] } => {
  const refs = webRefs(x.refs);
  return refs.length > 0 ? { refs } : {};
};

export const toExercise = (e: Exercise): Bundle["exos"][number] => ({
  slug: e.slug,
  name: e.name,
  type: e.type,
  zones: e.zones,
  ...bodyFields(e),
  equipment: e.equipment,
  ...(e.place !== undefined && { place: e.place }),
  ...(e.dose !== undefined && { dose: e.dose }),
  ...(e.doseNote !== undefined && { doseNote: e.doseNote }),
  ...(e.gaps?.length && { gaps: e.gaps }),
  ...(e.side !== undefined && { side: e.side }),
  cues: e.cues,
  ...variantsField(e),
  ...refsField(e),
  postures: e.postures.map((p) => ({ image: postureFile(p.image), label: p.label })),
});

export const toSeance = (s: Seance): Bundle["seances"][number] => ({
  slug: s.slug,
  title: s.title,
  ...(s.quick !== undefined && { quick: s.quick }),
  ...(s.daily !== undefined && { daily: s.daily }),
  ...(s.depart !== undefined && { depart: s.depart }),
  ...(s.light !== undefined && { light: s.light }),
  ...(s.type !== undefined && { type: s.type }),
  ...(s.variantOf !== undefined && { variantOf: s.variantOf }),
  minutes: estimateMinutes(s),
  ...refsField(s),
  phases: s.phases,
});

export const toProgramme = (p: Programme, schedule: ResolvedWeek[]) => ({
  slug: p.slug,
  name: p.name,
  start: p.start,
  weeks: p.weeks,
  goal: p.goal,
  rules: p.rules,
  ...(p.tests ? { tests: p.tests } : {}),
  ...(p.cles ? { keys: p.cles } : {}),
  schedule,
});

const toConseil = (c: Conseil): Bundle["conseils"][number] => ({
  id: c.slug,
  source: c.source,
  date: c.date,
  anchor: c.anchor,
  text: c.text,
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
): {
  files: Record<string, Uint8Array>;
  postures: Record<string, string>;
  errors: string[];
  warnings: string[];
} {
  const all = studio.programmes.map((p) => ({ p, r: resolveSchedule(p, studio.seances) }));
  const scheduleErrors = all.flatMap(({ r }) => r.errors);
  if (scheduleErrors.length > 0)
    return { files: {}, postures: {}, errors: scheduleErrors, warnings: [] };
  const active = pickActiveProgramme(studio.programmes, today);
  const resolved = all.find(({ p }) => p === active)?.r ?? null;
  const programme = active && resolved ? toProgramme(active, resolved.weeks) : null;
  const entries = studio.exercises.flatMap((e) =>
    e.postures.map(
      (p) =>
        [postureFile(p.image), `${e.private ? "data/catalogue" : "catalogue"}/${p.image}`] as const,
    ),
  );
  // Les images des tests sont des postures du catalogue : même table, même référence.
  const sources = new Map(entries.map(([target, source]) => [target, source]));
  const reperes = (studio.reperes ?? []).map((r) => ({
    ...r,
    images: r.images?.map((i) => (i === null ? null : postureFile(i))),
  }));
  const testEntries = reperes.flatMap((r) =>
    (r.images ?? []).flatMap((target) => {
      const source = target === null ? undefined : sources.get(target);
      return target !== null && source !== undefined ? [[target, source] as const] : [];
    }),
  );
  const postures: Record<string, string> = {};
  const errors: string[] = [];
  for (const [target, source] of [...entries, ...testEntries]) {
    const first = postures[target];
    if (first !== undefined && first !== source) {
      errors.push(`${target} : deux sources différentes : ${first} et ${source}`);
    }
    postures[target] ??= source;
  }
  for (const s of studio.seances) {
    if (s.daily && s.quick) {
      errors.push(
        `data/seances/${s.slug}.md : « daily » et « quick » ne vont pas ensemble (chaque jour, ou à la demande)`,
      );
    }
  }
  if (errors.length > 0) return { files: {}, postures: {}, errors, warnings: [] };
  // Les cartes ne partent que si on les montre.
  const parcours = studio.parcours && {
    ...studio.parcours,
    parcours: studio.parcours.parcours.map(({ carte, ...p }) => {
      if (!carte || !studio.parcours?.fond) return p;
      postures[carteFile(carte.image)] = `data/parcours/${carte.image}`;
      return { ...p, carte: { ...carte, image: carteFile(carte.image) } };
    }),
  };
  const warnings = studio.seances
    .filter((s) => s.type === undefined)
    .map((s) => `data/seances/${s.slug}.md : pas de « type » (icône absente)`);
  const files = {
    [BUNDLE_FILES.manifest]: encode({ format: BUNDLE_FORMAT, compiledAt: now }),
    [BUNDLE_FILES.exos]: encode(studio.exercises.map(toExercise)),
    [BUNDLE_FILES.seances]: encode(studio.seances.map(toSeance)),
    [BUNDLE_FILES.programme]: encode(programme),
    [BUNDLE_FILES.conseils]: encode(studio.conseils.filter((c) => c.active).map(toConseil)),
    ...((studio.reponses ?? []).length > 0 && {
      [BUNDLE_FILES.reponses]: encode(
        [...(studio.reponses ?? [])]
          .sort((a, b) => a.date.localeCompare(b.date) || a.slug.localeCompare(b.slug))
          .map((r) => ({ date: r.date, entry: r.entry, step: r.step, note: r.note, text: r.text })),
      ),
    }),
    ...(parcours?.parcours.length && { [BUNDLE_FILES.parcours]: encode(parcours) }),
    ...(reperes.length > 0 && {
      [BUNDLE_FILES.reperes]: encode(
        reperes
          .sort((a, b) => a.order - b.order)
          // Le profil n'entre jamais dans le bundle ; le nom court ne sert qu'au studio.
          .map((r) => ({ ...r, objectifs: undefined, court: undefined })),
      ),
    }),
  };
  return { files, postures, errors: [], warnings };
}
