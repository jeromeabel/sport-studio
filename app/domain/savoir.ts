import { z } from "zod";
import { NoteError, parseNote } from "./note";
import { formatZodError } from "./schema";

export const SavoirFrontmatter = z
  .object({
    origine: z.enum(["soignant", "vault", "web"]),
    source: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "format attendu : AAAA-MM-JJ"),
    confiance: z.enum(["haute", "moyenne", "basse"]),
    concerne: z.array(z.string()).default([]),
  })
  .strict();
export type SavoirFrontmatter = z.infer<typeof SavoirFrontmatter>;

/** Erreurs de format d'une note de `data/savoir/` ; `[]` si valide. */
export function checkSavoirNote(path: string, text: string): string[] {
  try {
    const r = SavoirFrontmatter.safeParse(parseNote(text).data);
    return r.success ? [] : formatZodError(path, r.error);
  } catch (e) {
    if (e instanceof NoteError) return [`${path} : ${e.message}`];
    throw e;
  }
}
