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
