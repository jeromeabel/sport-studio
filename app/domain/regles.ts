import { z } from "zod";
import { NoteError, parseNote } from "./note.ts";
import { isActivityId, MOVEMENTS } from "./schema.ts";

export const REGLES_PATH = "data/profil/regles.md";
export const REGLE_GENRES = ["pas-de-suite", "max-semaine", "max-minutes", "attente"] as const;

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

const Regle = z
  .object({
    id: slug,
    genre: z.enum(REGLE_GENRES),
    /** Activité, séance, geste ou exercice. */
    cible: slug,
    valeur: z.number().int().min(1).optional(),
    pourquoi: z.string().trim().min(1),
    origine: z.enum(["soignant", "moi", "usage"]),
  })
  .strict();
export type Regle = z.infer<typeof Regle>;

/** Ce qui cloche dans une règle, sans jamais citer une valeur écrite dans la note. */
function reasonOf(raw: unknown): { regle: Regle } | { reason: string } {
  const r = Regle.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues[0]!;
    if (issue.code === "unrecognized_keys") return { reason: "champ inconnu" };
    const field = issue.path[0];
    return {
      reason: field === undefined ? "forme invalide" : `champ « ${String(field)} » invalide`,
    };
  }
  const { genre, cible, valeur } = r.data;
  const max = genre === "max-semaine" || genre === "max-minutes";
  if (max && valeur === undefined) return { reason: `« valeur » obligatoire pour « ${genre} »` };
  if (!max && valeur !== undefined) return { reason: `« valeur » interdite pour « ${genre} »` };
  if (genre === "max-minutes" && !isActivityId(cible))
    return { reason: "« max-minutes » vise une activité" };
  return { regle: r.data };
}

/** Règles du profil ; une règle invalide est écartée, les autres restent. Jamais dans le bundle. */
export function parseRegles(text: string): { regles: Regle[]; errors: string[] } {
  let list: unknown;
  try {
    list = parseNote(text).data.regles;
  } catch (e) {
    if (!(e instanceof NoteError)) throw e;
    // Le message du lecteur YAML cite la ligne fautive : du texte du profil.
    const reason = e.message.startsWith("YAML invalide") ? "YAML invalide" : e.message;
    return { regles: [], errors: [`${REGLES_PATH} : ${reason}`] };
  }
  if (!Array.isArray(list))
    return { regles: [], errors: [`${REGLES_PATH} : liste « regles » absente`] };

  const regles: Regle[] = [];
  const errors: string[] = [];
  list.forEach((raw: unknown, i) => {
    const id = slug.safeParse((raw as { id?: unknown } | null)?.id);
    const found = reasonOf(raw);
    const reason =
      "reason" in found
        ? found.reason
        : regles.some((r) => r.id === found.regle.id)
          ? "identifiant en double"
          : null;
    if (reason !== null)
      errors.push(`${REGLES_PATH} : règle « ${id.success ? id.data : `n° ${i + 1}`} » : ${reason}`);
    else if ("regle" in found) regles.push(found.regle);
  });
  return { regles, errors };
}

/** Règles dont la cible n'existe nulle part : elles ne préviendraient jamais. */
export function unknownCibles(
  regles: Regle[],
  studio: { seances: { slug: string }[]; exercises: { slug: string }[] },
): string[] {
  const known = new Set<string>([
    ...MOVEMENTS,
    ...studio.seances.map((s) => s.slug),
    ...studio.exercises.map((e) => e.slug),
  ]);
  return regles
    .filter((r) => !isActivityId(r.cible) && !known.has(r.cible))
    .map((r) => `${REGLES_PATH} : règle « ${r.id} » : cible « ${r.cible} » inconnue`);
}
