type StepLike = { id: string; label: string; repere?: string };
type SeanceLike = { phases: { steps: StepLike[] }[] };

export const isBilan = (s: { phases: { steps: { repere?: string }[] }[] }): boolean =>
  s.phases.some((p) => p.steps.some((st) => st.repere !== undefined));

/** Erreurs d'une séance qui vise des tests (bilan) ; vide pour une séance ordinaire. */
export function bilanIssues(
  seance: SeanceLike,
  reperes: ReadonlyMap<string, { status?: "paused" }>,
): string[] {
  const issues: string[] = [];
  const seen = new Set<string>();
  let warmedUp = false;
  for (const step of seance.phases.flatMap((p) => p.steps)) {
    if (step.repere === undefined) {
      warmedUp = true;
      continue;
    }
    const at = `étape ${step.id} (${step.label})`;
    const test = reperes.get(step.repere);
    if (!test) issues.push(`${at} : test « ${step.repere} » introuvable`);
    else if (test.status === "paused") issues.push(`${at} : test « ${step.repere} » en pause`);
    if (seen.has(step.repere)) {
      issues.push(`${at} : test « ${step.repere} » cité deux fois dans la séance`);
    }
    seen.add(step.repere);
    if (!warmedUp)
      issues.push(`${at} : test avant tout échauffement (une étape ordinaire d'abord)`);
  }
  return issues;
}
