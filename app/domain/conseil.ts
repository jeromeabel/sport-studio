import { z } from "zod";
import type { Studio } from "./studio.ts";

export const CONSEIL_MAX = 120;
export const CONSEIL_SOURCES = ["moi", "soignant", "coach"] as const;
export type ConseilSource = (typeof CONSEIL_SOURCES)[number];

export const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug invalide (a-z, 0-9, -)");
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "format attendu : AAAA-MM-JJ");

/** Exactement une clé : un exercice ou une séance. */
export const ConseilAnchor = z.union([
  z.object({ exercice: slug }).strict(),
  z.object({ seance: slug }).strict(),
]);
export type ConseilAnchor = z.infer<typeof ConseilAnchor>;

export const ConseilText = z
  .string()
  .min(1)
  .max(CONSEIL_MAX)
  .refine((t) => !/[\r\n]/.test(t), "une seule ligne, 120 caractères au plus");

export const ConseilFrontmatter = z
  .object({
    text: ConseilText,
    source: z.enum(CONSEIL_SOURCES),
    anchor: ConseilAnchor,
    date: isoDate,
    ref: z.string().optional(),
    active: z.boolean().default(true),
  })
  .strict();
export type ConseilFrontmatter = z.infer<typeof ConseilFrontmatter>;
export type Conseil = ConseilFrontmatter & { slug: string; notes: string };

/** Conseils `coach` actifs sur un exercice porté par une étape `paused` / `caution`. */
export function conseilWarnings(studio: Studio): string[] {
  const out: string[] = [];
  for (const c of studio.conseils) {
    if (c.source !== "coach" || !c.active || !("exercice" in c.anchor)) continue;
    const exo = c.anchor.exercice;
    for (const s of studio.seances) {
      const flagged = flaggedStep({ ...studio, seances: [s] }, exo);
      if (flagged) {
        out.push(
          `data/conseils/${c.slug}.md : exercice « ${exo} » en prudence dans ${s.slug} — voir avec le soignant`,
        );
      }
    }
  }
  return out;
}

/** Séance et étape `paused` / `caution` qui portent l'exercice, s'il y en a une. */
export function flaggedStep(studio: Studio, exercice: string) {
  for (const s of studio.seances) {
    for (const ph of s.phases) {
      const step = ph.steps.find((st) => st.slug === exercice && st.status !== undefined);
      if (step) return { seance: s.slug, status: step.status! };
    }
  }
  return undefined;
}
