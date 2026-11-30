import type { Range, Seance, SeanceFrontmatter } from "./schema.ts";

/** Champs de dose qu'une variante légère ne peut pas monter ; `rest` et `side` restent libres. */
const LOAD = ["sets", "reps", "hold", "duration"] as const;

const high = (r: Range): number => (typeof r === "number" ? r : r[1]);
const show = (r: Range): string => String(high(r));

/**
 * Variante légère d'une séance (`variantOf`) : `light: true`, jamais plus dure que sa base pour
 * les étapes reprises (même `id`), pause et prudence gardées, ordre de la base gardé. Les étapes
 * nouvelles ne sont pas contrôlées ici (le catalogue l'est ailleurs).
 */
export function variantIssues(v: SeanceFrontmatter, base: Seance): string[] {
  const issues: string[] = [];
  if (v.light !== true) issues.push("variante légère : `light: true` manquant");

  const baseSteps = base.phases.flatMap((ph) => ph.steps);
  const order = new Map(baseSteps.map((s, i) => [s.id, i]));
  let last: { id: string; at: number } | null = null;

  for (const step of v.phases.flatMap((ph) => ph.steps)) {
    const at = order.get(step.id);
    if (at === undefined) continue;
    const ref = baseSteps[at]!;
    const say = (m: string) => issues.push(`étape ${step.id} : ${m}`);

    if (last && at < last.at) say(`avant ${last.id} dans ${base.slug}, ordre à garder`);
    if (!last || at > last.at) last = { id: step.id, at };

    if (ref.status === "paused" && step.status !== "paused") {
      say(`en pause dans ${base.slug}, garder \`status: paused\` ou la retirer`);
    } else if (ref.status === "caution" && step.status !== "caution") {
      say(`en prudence dans ${base.slug}, garder \`status: caution\``);
    }

    for (const field of LOAD) {
      const mine = step.dose?.[field];
      if (mine === undefined) continue;
      const theirs = ref.dose?.[field];
      if (theirs === undefined) say(`${field} absent de ${base.slug}`);
      else if (high(mine) > high(theirs)) {
        say(`${field} plus haut que dans ${base.slug} (${show(mine)} > ${show(theirs)})`);
      }
    }
  }
  return issues;
}
