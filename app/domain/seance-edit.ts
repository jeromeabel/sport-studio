import { newStepId } from "./ids.ts";
import type { Exercise, SeanceFrontmatter, Step } from "./schema.ts";

type Random = (n: number) => Uint8Array;

export function allStepIds(s: SeanceFrontmatter): Set<string> {
  return new Set(s.phases.flatMap((p) => p.steps.map((st) => st.id)));
}

function freshId(existingIds: Set<string>, random?: Random): string {
  let id = newStepId(random);
  while (existingIds.has(id)) id = newStepId(random);
  return id;
}

export function stepFromExercise(e: Exercise, existingIds: Set<string>, random?: Random): Step {
  const step: Step = { id: freshId(existingIds, random), slug: e.slug, label: e.name };
  if (e.dose) step.dose = structuredClone(e.dose);
  return step;
}

export function textStep(label: string, existingIds: Set<string>, random?: Random): Step {
  return { id: freshId(existingIds, random), label };
}

export function addPhase(s: SeanceFrontmatter, title: string): SeanceFrontmatter {
  const next = structuredClone(s);
  next.phases.push({ title, steps: [] });
  return next;
}

export function removePhase(s: SeanceFrontmatter, pi: number): SeanceFrontmatter {
  const next = structuredClone(s);
  if (pi >= 0 && pi < next.phases.length) next.phases.splice(pi, 1);
  return next;
}

export function movePhase(s: SeanceFrontmatter, pi: number, dir: -1 | 1): SeanceFrontmatter {
  const next = structuredClone(s);
  const to = pi + dir;
  if (pi < 0 || pi >= next.phases.length || to < 0 || to >= next.phases.length) return next;
  [next.phases[pi], next.phases[to]] = [next.phases[to]!, next.phases[pi]!];
  return next;
}

export function addStep(s: SeanceFrontmatter, pi: number, step: Step): SeanceFrontmatter {
  const next = structuredClone(s);
  next.phases[pi]?.steps.push(structuredClone(step));
  return next;
}

export function removeStep(s: SeanceFrontmatter, id: string): SeanceFrontmatter {
  const next = structuredClone(s);
  for (const p of next.phases) p.steps = p.steps.filter((st) => st.id !== id);
  return withKey(next, id, null);
}

/**
 * Étape clé (`plan.cle`) retirée ou remplacée : la note serait refusée si elle visait une étape
 * absente. Le mot (« 3 × 12 pompes ») nommait l'ancien exercice, il part avec lui.
 */
export function withKey<T extends Pick<SeanceFrontmatter, "plan">>(
  s: T,
  from: string,
  to: string | null,
): T {
  if (!s.plan?.cle?.includes(from)) return s;
  const { cle, mot: _mot, ...rest } = s.plan;
  const kept = cle.flatMap((x) => (x !== from ? [x] : to === null ? [] : [to]));
  const plan = kept.length ? { ...rest, cle: kept } : rest;
  // Clé présente mais vide : elle doit écraser l'ancienne quand on fusionne les deux.
  return { ...s, plan: Object.keys(plan).length ? plan : undefined };
}

export function moveStep(s: SeanceFrontmatter, id: string, dir: -1 | 1): SeanceFrontmatter {
  const next = structuredClone(s);
  const pi = next.phases.findIndex((p) => p.steps.some((st) => st.id === id));
  if (pi < 0) return next;
  const steps = next.phases[pi]!.steps;
  const si = steps.findIndex((st) => st.id === id);
  const to = si + dir;
  if (to >= 0 && to < steps.length) {
    [steps[si], steps[to]] = [steps[to]!, steps[si]!];
    return next;
  }
  const target = next.phases[pi + dir];
  if (!target) return next;
  const [moved] = steps.splice(si, 1);
  if (dir === -1) target.steps.push(moved!);
  else target.steps.unshift(moved!);
  return next;
}
