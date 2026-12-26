import { NoteError, parseNote } from "./note.ts";
import { formatZodError, SeanceFrontmatter } from "./schema.ts";
import { newStepId } from "./ids.ts";

/** Séance type, point de départ d'une nouvelle séance ; jamais dans le bundle. */
export type Modele = { slug: string; seance: SeanceFrontmatter; body: string };

export const MODELES_DIR = "data/modeles";

export function parseModele(
  path: string,
  text: string,
): { modele: Modele | null; errors: string[] } {
  try {
    const note = parseNote(text);
    const r = SeanceFrontmatter.safeParse(note.data);
    if (!r.success) return { modele: null, errors: formatZodError(path, r.error) };
    const slug = path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/, "");
    return { modele: { slug, seance: r.data, body: note.body }, errors: [] };
  } catch (e) {
    if (e instanceof NoteError) return { modele: null, errors: [`${path} : ${e.message}`] };
    throw e;
  }
}

export const emptyPhases = (): SeanceFrontmatter["phases"] =>
  ["Échauffement", "Corps", "Retour au calme"].map((title) => ({ title, steps: [] }));

/**
 * Copie d'une séance ou d'un modèle : étapes à identifiants neufs, sans ce qui place l'original
 * (accès rapide, chaque jour, bilan de départ, variante).
 */
export function copySeance(
  s: SeanceFrontmatter,
  title: string,
  random?: (n: number) => Uint8Array,
): SeanceFrontmatter {
  const ids = new Set<string>();
  const fresh = () => {
    let id = newStepId(random);
    while (ids.has(id)) id = newStepId(random);
    ids.add(id);
    return id;
  };
  const { quick: _q, daily: _d, depart: _p, variantOf: _v, light: _l, plan, ...rest } = s;
  const renamed = new Map(s.phases.flatMap((p) => p.steps.map((st) => [st.id, fresh()] as const)));
  // Le nom court est celui de l'original ; l'étape clé suit son nouvel identifiant.
  const { court: _c, cle, ...shown } = plan ?? {};
  const own = { ...shown, ...(cle && { cle: cle.map((id) => renamed.get(id)!) }) };
  return {
    ...structuredClone(rest),
    title,
    ...(Object.keys(own).length > 0 && { plan: own }),
    phases: s.phases.map((p) => ({
      ...structuredClone(p),
      steps: p.steps.map((st) => ({ ...structuredClone(st), id: renamed.get(st.id)! })),
    })),
  };
}
