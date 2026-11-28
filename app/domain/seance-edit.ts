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
  return next;
}

export function updateStep(
  s: SeanceFrontmatter,
  id: string,
  patch: Partial<Omit<Step, "id">>,
): SeanceFrontmatter {
  const next = structuredClone(s);
  for (const p of next.phases) {
    const st = p.steps.find((x) => x.id === id);
    if (!st) continue;
    const rec = st as Record<string, unknown>;
    for (const [k, v] of Object.entries(structuredClone(patch))) {
      if (v === undefined) delete rec[k];
      else rec[k] = v;
    }
  }
  return next;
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
