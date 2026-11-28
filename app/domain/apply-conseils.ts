import { flaggedStep, type ConseilAnchor, type ConseilFrontmatter } from "./conseil.ts";
import { type ConseilItem, type ConseilProposition } from "./proposition.ts";
import type { Studio } from "./studio.ts";

/** Note de conseil à écrire ; `before` = texte d'origine, rempli par l'appelant qui lit le disque. */
export type ConseilWrite = {
  slug: string;
  frontmatter: ConseilFrontmatter;
  notes: string;
  before?: string;
};

const anchorSlug = (a: ConseilAnchor): string => ("exercice" in a ? a.exercice : a.seance);

const anchorExists = (a: ConseilAnchor, studio: Studio): boolean =>
  "exercice" in a
    ? studio.exercises.some((e) => e.slug === a.exercice)
    : studio.seances.some((s) => s.slug === a.seance);

/** Plus petit `<base>-<n>` (n ≥ 1) absent de `taken`. */
function freeSlug(base: string, taken: Set<string>): string {
  let n = 1;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

const body = (why: string): string => (why.trim() === "" ? "" : `${why.trimEnd()}\n`);

/**
 * Items acceptés ou modifiés → notes de conseil (source `coach`, date du jour) ; `deactivate` →
 * même note avec `active: false`. Item impossible → `blocked` avec raison ; proposition `done`.
 * `diskSlugs` : slugs de toutes les notes présentes (même illisibles), pour ne jamais les réutiliser.
 * L'appelant vérifie avant que la proposition est ouverte et applicable.
 */
export function applyConseils(
  p: ConseilProposition,
  studio: Studio,
  today: string,
  diskSlugs: readonly string[] = [],
): { proposition: ConseilProposition; writes: ConseilWrite[] } {
  const taken = new Set([...studio.conseils.map((c) => c.slug), ...diskSlugs]);
  const writes: ConseilWrite[] = [];
  const blocked = (it: ConseilItem, outcomeNote: string): ConseilItem => ({
    ...it,
    outcome: "blocked",
    outcomeNote,
  });

  const items = p.items.map((it): ConseilItem => {
    if (it.decision !== "accepted" && it.decision !== "modified") return it;
    if (it.action === "add") {
      const anchor = it.anchor!;
      if (!anchorExists(anchor, studio)) return blocked(it, "ancre introuvable");
      if ("exercice" in anchor && flaggedStep(studio, anchor.exercice)) {
        return blocked(it, "exercice en pause ou en prudence : voir avec le soignant");
      }
      const slug = freeSlug(anchorSlug(anchor), taken);
      taken.add(slug);
      const frontmatter: ConseilFrontmatter = {
        text: it.decision === "modified" ? it.final! : it.text!,
        source: "coach",
        anchor: structuredClone(anchor),
        date: today,
        ...(it.refs[0] !== undefined && { ref: it.refs[0] }),
        active: true,
      };
      writes.push({ slug, frontmatter, notes: body(it.why) });
      return { ...it, outcome: "applied" };
    }
    const target = studio.conseils.find((c) => c.slug === it.target);
    if (!target) return blocked(it, "conseil introuvable");
    if (target.source !== "coach") return blocked(it, "seuls les conseils du coach");
    if (!target.active || writes.some((w) => w.slug === target.slug)) {
      return blocked(it, "déjà inactif");
    }
    const { slug, notes, ...frontmatter } = structuredClone(target);
    writes.push({ slug, frontmatter: { ...frontmatter, active: false }, notes });
    return { ...it, outcome: "applied" };
  });

  return { proposition: { ...p, status: "done", items }, writes };
}
