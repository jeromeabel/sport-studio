import { z } from "zod";
import { NoteError, parseNote } from "./note.ts";
import { formatZodError } from "./schema.ts";

export const OBJECTIF_RANKS = ["prioritaire", "general"] as const;

const slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "identifiant en minuscules, chiffres et tirets");

export const Objectif = z
  .object({
    id: slug,
    texte: z.string().min(1),
    /** Nom court, pour les écrans étroits (page Plan). */
    court: z.string().trim().min(1).max(24).optional(),
    rang: z.enum(OBJECTIF_RANKS),
    indicateur: z.string().optional(),
    // Page Objectifs du studio (lot 25d) : tout est facultatif, rien n'est deviné.
    /** Le but, dit clairement ; `texte` garde les mots d'origine. */
    titre: z.string().trim().min(1).max(60).optional(),
    /** PNG du catalogue. */
    image: z.string().trim().min(1).optional(),
    /** Test (slug) qui dit où on en est. */
    test: slug.optional(),
    /** Étapes, quand aucun test ne les donne. */
    etapes: z.array(z.string().trim().min(1)).min(1).optional(),
    /** Poids visés, du plus haut au plus bas ; l'emportent sur les paliers du test. */
    paliers: z.array(z.number().positive()).min(1).optional(),
    /** Ce que l'utilisateur a dit avant toute mesure ; `valeur` le place sur le chemin. */
    declare: z
      .object({
        texte: z.string().trim().min(1),
        valeur: z.number().nonnegative().optional(),
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
      })
      .strict()
      .optional(),
    /**
     * Textes propres à un niveau du test (0 : pas de niveau, ou pas de test). Liés au niveau, ils
     * disparaissent d'eux-mêmes quand un nouveau résultat le change.
     */
    niveaux: z
      .array(
        z
          .object({
            niveau: z.number().int().nonnegative(),
            /** Résultat dit court ; `{n}` : le nombre noté avec la version. */
            valeur: z.string().trim().min(1).optional(),
            /** Prochaine étape, plus fine que le niveau suivant du test. */
            suite: z.string().trim().min(1).optional(),
            /** `suite` ne vaut que sous ce nombre noté. */
            avant: z.number().positive().optional(),
            /** Quand noter le test, si aucun jour n'est prévu. */
            quand: z.string().trim().min(1).optional(),
            /** Ce qu'il faut savoir du chemin à ce niveau. */
            note: z.string().trim().min(1).optional(),
          })
          .strict(),
      )
      .min(1)
      .optional(),
    exercices: z.array(slug).min(1).optional(),
    /** Activités du plan (footing, vélo…) qui le travaillent. */
    activites: z.array(slug).min(1).optional(),
    methode: z
      .array(
        z
          .object({ texte: z.string().trim().min(1), jusqua: z.string().trim().min(1).optional() })
          .strict(),
      )
      .min(1)
      .optional(),
    /** Prudence à garder sous les yeux. */
    attention: z.string().trim().min(1).optional(),
  })
  .strict();
export type Objectif = z.infer<typeof Objectif>;

export const ObjectifsFrontmatter = z
  .object({ objectifs: z.array(Objectif).min(1) })
  .strict()
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    v.objectifs.forEach((o, i) => {
      if (seen.has(o.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["objectifs", i, "id"],
          message: `identifiant d'objectif en double : ${o.id}`,
        });
      }
      seen.add(o.id);
    });
  });

export const OBJECTIFS_PATH = "data/profil/objectifs.md";

/** Objectifs du profil (jamais dans le bundle) ; `objectifs: null` si la note est invalide. */
export function parseObjectifs(
  path: string,
  text: string,
): { objectifs: Objectif[] | null; errors: string[] } {
  try {
    const { data } = parseNote(text);
    const r = ObjectifsFrontmatter.safeParse(data);
    if (!r.success) return { objectifs: null, errors: formatZodError(path, r.error) };
    return { objectifs: r.data.objectifs, errors: [] };
  } catch (e) {
    if (e instanceof NoteError) return { objectifs: null, errors: [`${path} : ${e.message}`] };
    throw e;
  }
}
