import { unitOf } from "./dose-edit.ts";
import type { Dose, ProgrammeFrontmatter, SeanceFrontmatter } from "./schema.ts";

type Phases = Pick<SeanceFrontmatter, "phases">;

const stepMap = (s: Phases) =>
  new Map(
    s.phases.flatMap((p) => p.steps.map((st) => [st.id, { st, rounds: p.rounds !== undefined }])),
  );

/**
 * Étapes dont les doses fixées par un programme ne veulent plus rien dire : étape disparue,
 * unité changée, phase passée en tours. Un nombre changé n'y touche pas.
 */
export function staleSteps(before: Phases, after: Phases): string[] {
  const next = stepMap(after);
  return [...stepMap(before)].flatMap(([id, old]) => {
    const now = next.get(id);
    const stale =
      !now ||
      old.st.slug !== now.st.slug ||
      unitOf(old.st.dose) !== unitOf(now.st.dose) ||
      (now.rounds && !old.rounds);
    return stale ? [id] : [];
  });
}

/** Programme sans les doses ni les tours de ces étapes ; `null` = il n'en fixait aucune. */
export function dropDoses<P extends Pick<ProgrammeFrontmatter, "blocks">>(
  p: P,
  seance: string,
  steps: readonly string[],
): P | null {
  const hit = (c: { seance: string; step: string }) =>
    c.seance === seance && steps.includes(c.step);
  if (!p.blocks.some((b) => b.changes.some(hit) || b.rounds?.some(hit))) return null;
  return {
    ...p,
    blocks: p.blocks.map(({ rounds, ...b }) => {
      const kept = rounds?.filter((r) => !hit(r)) ?? [];
      return {
        ...b,
        changes: b.changes.filter((c) => !hit(c)),
        ...(kept.length > 0 && { rounds: kept }),
      };
    }),
  };
}

/** Premier changement de dose de chaque étape d'une séance, avec sa semaine. */
export function programmeDoses(
  p: Pick<ProgrammeFrontmatter, "blocks">,
  seance: string,
): Record<string, { week: number; dose: Dose }> {
  const out: Record<string, { week: number; dose: Dose }> = {};
  let week = 1;
  for (const b of p.blocks) {
    for (const c of b.changes) {
      if (c.seance === seance) out[c.step] ??= { week, dose: c.dose };
    }
    week += b.weeks;
  }
  return out;
}
