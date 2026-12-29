import { z } from "zod";
import { Refs } from "./refs.ts";
import { ExerciseSide } from "./side.ts";

z.config(z.locales.fr());

const posInt = z.number().int().positive();

/** Entier > 0, ou intervalle `[a, b]` avec a < b. */
export const Range = z.union([
  posInt,
  z
    .tuple([posInt, posInt])
    .refine(([a, b]) => a < b, { message: "l'intervalle doit être croissant (a < b)" }),
]);
export type Range = z.infer<typeof Range>;

/** Dose structurée ; `hold`, `rest` et `duration` en secondes. */
export const Dose = z
  .object({
    sets: Range.optional(),
    reps: Range.optional(),
    hold: Range.optional(),
    rest: posInt.optional(),
    side: z.boolean().optional(),
    duration: Range.optional(),
  })
  .strict();
export type Dose = z.infer<typeof Dose>;

export const DAYS = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"] as const;
export const Day = z.enum(DAYS);
export type Day = z.infer<typeof Day>;

/**
 * Types d'exercice. Chacun relève d'une famille d'activité (voir `famille.ts`). `bureau` (un
 * contexte) et `kine` (une provenance) n'en sont pas : ce ne sont pas des natures d'exercice.
 */
export const EXERCISE_TYPES = ["renfo", "mobilite", "souplesse", "cardio", "equilibre"] as const;
export type ExerciseType = (typeof EXERCISE_TYPES)[number];

/**
 * Types de séance : ceux des exercices, plus `bureau` (pause). Pas de `kine` : une séance donnée par
 * le kiné se type par sa nature (mobilité, souplesse, renfo) ; la zone vient de ses exercices, la
 * provenance d'un conseil `source: soignant`.
 */
export const SEANCE_TYPES = [
  "renfo",
  "mobilite",
  "souplesse",
  "bureau",
  "cardio",
  "equilibre",
] as const;
export type SeanceType = (typeof SEANCE_TYPES)[number];

export const EQUIPMENT = [
  "elastique",
  "matelas",
  "chaise",
  "mur",
  "marche",
  "corde-a-sauter",
  "chaussures",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

/** Ce qu'il faut autour de soi ; dans la note seulement, jamais dans le bundle (`needs`). */
export const NEEDS = ["porte", "barre", "montant"] as const;
export type Need = (typeof NEEDS)[number];

export const PLACES = ["interieur", "exterieur"] as const;
export type Place = (typeof PLACES)[number];

export const ACTIVITIES = ["karate", "velo", "marche", "footing"] as const;
export type Activity = (typeof ACTIVITIES)[number];

/** Matériel sans doublon ; vide par défaut. */
export const EquipmentList = z
  .array(z.enum(EQUIPMENT))
  .default([])
  .superRefine((items, ctx) => {
    const dup = items.find((item, i) => items.indexOf(item) !== i);
    if (dup !== undefined) ctx.addIssue({ code: "custom", message: `matériel en double : ${dup}` });
  });

/**
 * Geste de renfo (`movement`, « geste » à l'écran) : ce qui se compte en séries par semaine.
 * Libellés dans `body.ts`.
 */
export const MOVEMENTS = [
  "pousser",
  "tirer",
  "cuisses",
  "arriere-hanches",
  "tronc-face",
  "tronc-cote",
  "tronc-rotation",
  "mollets",
  "cotes-hanches",
  "rotation-epaule",
] as const;
export type Movement = (typeof MOVEMENTS)[number];

export const MUSCLES = [
  "poitrine",
  "haut-du-dos",
  "epaules",
  "bras",
  "ventre",
  "flancs",
  "bas-du-dos",
  "fessiers",
  "avant-cuisses",
  "ischios",
  "adducteurs",
  "flechisseurs-hanche",
  "mollets",
  "nuque",
] as const;
export type Muscle = (typeof MUSCLES)[number];

export const MAX_PRINCIPAL = 3;
export const MAX_AIDE = 4;

/** Articulations qui bougent ou portent nettement. */
export const JOINTS = [
  "nuque",
  "epaules",
  "coudes",
  "poignets",
  "colonne",
  "hanches",
  "genoux",
  "chevilles",
] as const;
export type Joint = (typeof JOINTS)[number];

/** Muscles travaillés (souplesse : étirés) ; un muscle n'est que d'un côté. */
export const Muscles = z
  .object({
    principal: z
      .array(z.enum(MUSCLES))
      .min(1, "au moins un muscle principal")
      .max(MAX_PRINCIPAL, `${MAX_PRINCIPAL} muscles principaux au plus`),
    aide: z.array(z.enum(MUSCLES)).max(MAX_AIDE, `${MAX_AIDE} muscles en aide au plus`).default([]),
  })
  .strict()
  .superRefine(({ principal, aide }, ctx) => {
    const all = [...principal, ...aide];
    const dup = all.find((m, i) => all.indexOf(m) !== i);
    if (dup !== undefined) ctx.addIssue({ code: "custom", message: `muscle en double : ${dup}` });
  });
export type Muscles = z.infer<typeof Muscles>;

export const Joints = z.array(z.enum(JOINTS)).superRefine((items, ctx) => {
  const dup = items.find((item, i) => items.indexOf(item) !== i);
  if (dup !== undefined)
    ctx.addIssue({ code: "custom", message: `articulation en double : ${dup}` });
});

/** Frontmatter d'un exercice. Strict : une clé inconnue (champ perso) est refusée. */
export const ExerciseFrontmatter = z
  .object({
    name: z.string(),
    type: z.enum(EXERCISE_TYPES),
    zones: z.array(z.string()).default([]),
    /** Renfo seulement. */
    movement: z.enum(MOVEMENTS).optional(),
    muscles: Muscles.optional(),
    joints: Joints.optional(),
    equipment: EquipmentList,
    needs: z.array(z.enum(NEEDS)).optional(),
    place: z.enum(PLACES).optional(),
    dose: Dose.optional(),
    doseNote: z.string().optional(),
    /** Écarts de forme courants (« Dos rond ») : proposés en un tap dans la note d'exercice. */
    gaps: z.array(z.string().trim().min(1).max(40)).max(6).optional(),
    /** Mot du côté (« appui gauche ») et côté montré par l'image. */
    side: ExerciseSide.optional(),
    /** Liens choisis : page web, source, savoir, exercice ou séance du studio. */
    refs: Refs.optional(),
    postures: z.array(z.object({ image: z.string(), label: z.string() })).default([]),
    private: z.boolean(),
  })
  .strict()
  .refine((e) => e.movement === undefined || e.type === "renfo", {
    message: "geste réservé au renfo",
    path: ["movement"],
  });
export type ExerciseFrontmatter = z.infer<typeof ExerciseFrontmatter>;
export type Exercise = ExerciseFrontmatter & { slug: string; cues: string[]; notes: string };

export const Step = z
  .object({
    id: z
      .string()
      .regex(/^[a-z0-9-]{3,}$/, "identifiant invalide (a-z, 0-9, -, 3 caractères min.)"),
    slug: z.string().optional(),
    /** Étape qui vise un test (slug d'un repère), exclusive avec `slug` (lot 17b). */
    repere: z.string().min(1).optional(),
    label: z.string(),
    detail: z.string().optional(),
    dose: Dose.optional(),
    days: z.array(Day).optional(),
    status: z.enum(["paused", "caution"]).optional(),
  })
  .strict();
export type Step = z.infer<typeof Step>;

/** Le plus de tours qu'une note peut demander. */
export const MAX_ROUNDS = 20;

/**
 * Phase en tours (lot 20) : les étapes s'enchaînent seules, `count` fois. `between` : secondes
 * entre deux exercices ; `rest` : secondes entre deux tours.
 */
export const Rounds = z
  .object({
    count: z.number().int().min(1).max(MAX_ROUNDS),
    between: z.number().int().min(0).max(600).default(0),
    rest: z.number().int().min(0).max(600).default(0),
  })
  .strict();
export type Rounds = z.infer<typeof Rounds>;

/** Comment la page Plan montre la séance ; jamais dans le bundle. */
export const SeancePlan = z
  .object({
    court: z.string().trim().min(1).max(24).optional(),
    /** Ce que la séance cherche, en quelques mots. */
    but: z.string().trim().min(1).max(60).optional(),
    /** Étape dont la dose résume la séance ; à deux, leurs séries s'additionnent. */
    cle: z.array(z.string()).min(1).max(2).optional(),
    /** Écrit après la dose de l'étape clé (« 3 × 12 pompes »). */
    mot: z.string().trim().min(1).max(20).optional(),
    /** Exercice dont la première posture illustre la séance. */
    image: z.string().trim().min(1).optional(),
  })
  .strict();
export type SeancePlan = z.infer<typeof SeancePlan>;

export const SeanceFrontmatter = z
  .object({
    title: z.string(),
    quick: z.boolean().optional(),
    /** Séance « chaque jour » (lot 13a) ; incompatible avec `quick`. */
    daily: z.boolean().optional(),
    /** Échauffement du bilan de départ (lot 18) : une seule séance, jamais citée par un programme. */
    depart: z.literal(true).optional(),
    light: z.boolean().optional(),
    type: z.enum(SEANCE_TYPES).optional(),
    /** Variante d'une séance de base (slug) ; contrôlée par `checkStudio`. */
    variantOf: z
      .string()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug invalide (a-z, 0-9, -)")
      .optional(),
    /** Liens choisis, comme sur un exercice. */
    refs: Refs.optional(),
    plan: SeancePlan.optional(),
    phases: z
      .array(
        z
          .object({
            title: z.string(),
            subtitle: z.string().optional(),
            rounds: Rounds.optional(),
            steps: z.array(Step),
          })
          .strict(),
      )
      .min(1),
  })
  .superRefine((seance, ctx) => {
    const seen = new Set<string>();
    seance.phases.forEach((phase, pi) =>
      phase.steps.forEach((step, si) => {
        if (seen.has(step.id)) {
          ctx.addIssue({
            code: "custom",
            message: `identifiant d'étape en double : ${step.id}`,
            path: ["phases", pi, "steps", si, "id"],
          });
        }
        seen.add(step.id);
        const timed = step.dose?.duration !== undefined || step.dose?.hold !== undefined;
        if (
          phase.rounds &&
          (!timed || step.dose?.sets !== undefined || step.repere !== undefined)
        ) {
          ctx.addIssue({
            code: "custom",
            message: `étape ${step.id} : dans une phase en tours, une durée (« duration » ou « hold »), sans séries ni test`,
            path: ["phases", pi, "steps", si, "dose"],
          });
        }
        if (step.repere !== undefined && step.slug !== undefined) {
          ctx.addIssue({
            code: "custom",
            message: `étape ${step.id} : « slug » et « repere » ne vont pas ensemble`,
            path: ["phases", pi, "steps", si, "repere"],
          });
        }
      }),
    );
    seance.plan?.cle?.forEach((id, i) => {
      if (seen.has(id)) return;
      ctx.addIssue({
        code: "custom",
        message: `étape clé inconnue : ${id}`,
        path: ["plan", "cle", i],
      });
    });
  });
export type SeanceFrontmatter = z.infer<typeof SeanceFrontmatter>;
export type Seance = SeanceFrontmatter & { slug: string; notes: string };

const SeanceItem = z.object({ seance: z.string(), main: z.boolean().optional() }).strict();
const ActivityItem = z
  .object({
    activity: z.enum(ACTIVITIES),
    label: z.string(),
    main: z.boolean().optional(),
    /** Durée visée, en minutes : du moins au plus. */
    minutes: z
      .tuple([z.number().int().min(1).max(600), z.number().int().min(1).max(600)])
      .refine(([min, max]) => min <= max, { message: "durée visée : du moins au plus" })
      .optional(),
  })
  .strict();
export const DayItem = z.union([SeanceItem, ActivityItem]);
export type DayItem = z.infer<typeof DayItem>;

export const DayPlan = z
  .object({
    note: z.string().optional(),
    items: z.array(DayItem).refine((items) => items.filter((i) => i.main).length <= 1, {
      message: "au plus un élément principal (main) par jour",
    }),
  })
  .strict();
export type DayPlan = z.infer<typeof DayPlan>;

/** Remplace la dose entière de l'étape visée. */
export const Change = z.object({ seance: z.string(), step: z.string(), dose: Dose }).strict();
export type Change = z.infer<typeof Change>;

/** Tours de la phase à tours qui contient l'étape visée, dès ce bloc. */
export const RoundChange = z
  .object({ seance: z.string(), step: z.string(), count: z.number().int().min(1).max(MAX_ROUNDS) })
  .strict();
export type RoundChange = z.infer<typeof RoundChange>;

export const Block = z
  .object({
    weeks: z.number().int().min(1),
    days: z.partialRecord(Day, DayPlan),
    changes: z.array(Change).default([]),
    rounds: z.array(RoundChange).optional(),
  })
  .strict();
export type Block = z.infer<typeof Block>;

/** `AAAA-MM-JJ` strict, date réelle, lundi (calcul en UTC). */
function isMondayIso(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  const real =
    date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
  return real && date.getUTCDay() === 1;
}

/** Un test prévu dans une semaine du programme, entre deux bilans. */
export const ProgrammeTest = z
  .object({ week: z.number().int().min(1), day: Day, repere: z.string() })
  .strict();
export type ProgrammeTest = z.infer<typeof ProgrammeTest>;

export const ProgrammeFrontmatter = z
  .object({
    name: z.string(),
    start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "format attendu : AAAA-MM-JJ"),
    weeks: z.number().int().min(1),
    goal: z.string(),
    rules: z.array(z.object({ title: z.string(), items: z.array(z.string()) })).default([]),
    blocks: z.array(Block).min(1),
    tests: z.array(ProgrammeTest).min(1).optional(),
    /** Tests clés (2 à 4 repères), montrés par Progrès. */
    cles: z.array(z.string().trim().min(1)).min(2).max(4).optional(),
    /** Objectifs du profil servis par ce plan (ids) et ce qu'ils visent. Jamais dans le bundle. */
    objectifs: z.array(z.object({ id: z.string(), cibles: z.array(z.string()) })).optional(),
    /** Alertes que l'utilisateur a dites voulues (clés). Jamais dans le bundle. */
    voulu: z.array(z.string()).optional(),
  })
  .superRefine((p, ctx) => {
    const seenKeys = new Set<string>();
    (p.cles ?? []).forEach((c, i) => {
      if (seenKeys.has(c)) {
        ctx.addIssue({
          code: "custom",
          message: `test clé « ${c} » en double`,
          path: ["cles", i],
        });
      }
      seenKeys.add(c);
    });
    if (/^\d{4}-\d{2}-\d{2}$/.test(p.start) && !isMondayIso(p.start)) {
      ctx.addIssue({
        code: "custom",
        message: "doit être un lundi (date réelle AAAA-MM-JJ)",
        path: ["start"],
      });
    }
    const total = p.blocks.reduce((sum, b) => sum + b.weeks, 0);
    if (total !== p.weeks) {
      ctx.addIssue({
        code: "custom",
        message: `${total} semaines au lieu de ${p.weeks}`,
        path: ["blocks"],
      });
    }
    (p.tests ?? []).forEach((t, i) => {
      if (t.week > p.weeks) {
        ctx.addIssue({
          code: "custom",
          message: `semaine ${t.week} après la fin du programme (${p.weeks} semaines)`,
          path: ["tests", i, "week"],
        });
      }
    });
    const perWeek = new Map<number, number>();
    const perDay = new Set<string>();
    (p.tests ?? []).forEach((t, i) => {
      const n = (perWeek.get(t.week) ?? 0) + 1;
      perWeek.set(t.week, n);
      if (n > 2) {
        ctx.addIssue({
          code: "custom",
          message: `au plus deux tests par semaine (semaine ${t.week})`,
          path: ["tests", i],
        });
      }
      const key = `${t.week}-${t.day}`;
      if (perDay.has(key)) {
        ctx.addIssue({
          code: "custom",
          message: `un seul test par jour (semaine ${t.week}, ${t.day})`,
          path: ["tests", i, "day"],
        });
      }
      perDay.add(key);
    });
  });
export type ProgrammeFrontmatter = z.infer<typeof ProgrammeFrontmatter>;
export type Programme = ProgrammeFrontmatter & { slug: string; notes: string };

/** Une ligne par problème : `fichier : chemin.du.champ : message`. */
export function formatZodError(file: string, e: z.ZodError): string[] {
  return e.issues.map((issue) => {
    const path = issue.path.length === 0 ? "(racine)" : issue.path.join(".");
    return `${file} : ${path} : ${issue.message}`;
  });
}

/** Identifiant d'une activité du programme (`replaces` d'une entrée qui remplace une activité). */
export const isActivityId = (s: string): s is Activity =>
  (ACTIVITIES as readonly string[]).includes(s);
