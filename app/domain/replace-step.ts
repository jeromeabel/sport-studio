import { doseOfExercise } from "./dose-edit.ts";
import { missingItems, type Item } from "./materiel.ts";
import { timedStep } from "./rounds-edit.ts";
import { phaseRole } from "./rules.ts";
import type { Exercise, SeanceFrontmatter, Step } from "./schema.ts";
import { allStepIds, stepFromExercise, withKey } from "./seance-edit.ts";
import { precaution } from "./step-choices.ts";

type Random = (n: number) => Uint8Array;
type Phase = SeanceFrontmatter["phases"][number];

/** Étape d'un exercice du catalogue, à sa dose de départ. */
export function deskStep(e: Exercise, ids: Set<string>, random?: Random): Step {
  const { dose: _d, ...step } = stepFromExercise(e, ids, random);
  const dose = doseOfExercise(e);
  return dose ? { ...step, dose } : step;
}

/**
 * Remplace l'exercice d'une étape. Nouvel identifiant : le journal ne mélange pas deux exercices.
 * Séries, jours et précaution du détail gardés ; le statut (pause, prudence) visait l'ancien exercice, il part avec lui.
 */
export function replaceStep(
  s: SeanceFrontmatter,
  id: string,
  e: Exercise,
  random?: Random,
): { seance: SeanceFrontmatter; id: string } | null {
  const old = s.phases.flatMap((p) => p.steps).find((st) => st.id === id);
  if (!old) return null;
  let next = deskStep(e, allStepIds(s), random);
  if (old.dose?.sets !== undefined && next.dose) {
    next.dose = { ...next.dose, sets: old.dose.sets };
    if (old.dose.rest !== undefined) next.dose.rest ??= old.dose.rest;
  }
  if (old.days) next.days = [...old.days];
  const careful = precaution(old.detail);
  if (careful) next.detail = careful;
  const phases = s.phases.map((p) => {
    if (!p.steps.some((st) => st.id === id)) return p;
    if (p.rounds) next = timedStep(next);
    return { ...p, steps: p.steps.map((st) => (st.id === id ? next : st)) };
  });
  return { seance: withKey({ ...s, phases }, id, next.id), id: next.id };
}

const shared = (a: readonly string[] = [], b: readonly string[] = []): number =>
  a.filter((x) => b.includes(x)).length;

function closeness(target: Exercise, e: Exercise): number {
  const mine = [...(target.muscles?.principal ?? []), ...(target.muscles?.aide ?? [])];
  const main = shared(target.muscles?.principal, e.muscles?.principal);
  return (
    (target.movement !== undefined && target.movement === e.movement ? 100 : 0) +
    main * 6 +
    shared(mine, [...(e.muscles?.principal ?? []), ...(e.muscles?.aide ?? [])]) * 2 +
    shared(target.zones, e.zones) * 2 +
    (target.type === e.type ? 3 : 0)
  );
}

/** Même geste d'abord, puis mêmes muscles et zones ; les faisables avant les autres. */
export function replacementOrder(
  target: Exercise | null,
  all: readonly Exercise[],
  available: ReadonlySet<Item> | null,
): Exercise[] {
  const feasible = (e: Exercise) => !available || missingItems(e, available).length === 0;
  return all
    .filter((e) => e.slug !== target?.slug)
    .map((e) => ({ e, ok: feasible(e), score: target ? closeness(target, e) : 0 }))
    .sort(
      (a, b) =>
        Number(b.ok) - Number(a.ok) || b.score - a.score || a.e.name.localeCompare(b.e.name, "fr"),
    )
    .map((x) => x.e);
}

/** Phase où va un exercice ajouté sans la choisir. */
export function phaseFor(phases: readonly Phase[], e: Pick<Exercise, "type">): number {
  const role = e.type === "mobilite" ? "warmup" : e.type === "souplesse" ? "cooldown" : "body";
  const found = phases.findIndex((p) => phaseRole(p.title) === role);
  if (found >= 0) return found;
  if (role === "warmup") return 0;
  return role === "cooldown" ? phases.length - 1 : Math.min(1, phases.length - 1);
}

/** Pose une étape à une place précise ; `null` = place refusée (test dans une phase en tours). */
export function insertStep(
  s: SeanceFrontmatter,
  pi: number,
  index: number,
  step: Step,
): SeanceFrontmatter | null {
  const phase = s.phases[pi];
  if (!phase || (phase.rounds && step.repere !== undefined)) return null;
  const steps = [...phase.steps];
  steps.splice(index, 0, phase.rounds ? timedStep(step) : step);
  return { ...s, phases: s.phases.map((p, i) => (i === pi ? { ...p, steps } : p)) };
}

/** Déplace une étape ; `index` = place dans la phase d'arrivée avant le retrait de l'étape. */
export function moveStepTo(
  s: SeanceFrontmatter,
  id: string,
  pi: number,
  index: number,
): SeanceFrontmatter | null {
  const from = s.phases.findIndex((p) => p.steps.some((st) => st.id === id));
  if (from < 0) return null;
  const at = s.phases[from]!.steps.findIndex((st) => st.id === id);
  const step = s.phases[from]!.steps[at]!;
  const without = {
    ...s,
    phases: s.phases.map((p, i) =>
      i === from ? { ...p, steps: p.steps.filter((st) => st.id !== id) } : p,
    ),
  };
  return insertStep(without, pi, from === pi && at < index ? index - 1 : index, step);
}
