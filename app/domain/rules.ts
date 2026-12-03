import { DAY_NAMES } from "./home.ts";
import { low } from "./journal.ts";
import {
  DAYS,
  type Day,
  type Exercise,
  type ProgrammeFrontmatter,
  type Seance,
  type SeanceFrontmatter,
  type Step,
} from "./schema.ts";
import { principalItem } from "./week.ts";

/** `path` : "phase:<pi>" | "step:<id>" | "day:<bi>:<day>" (bi 0-based). */
export type Warning = { path: string; text: string };

export const LEG_ZONES: readonly string[] = [
  "jambes",
  "cuisses",
  "quadriceps",
  "ischios",
  "ischio-jambiers",
  "mollets",
  "fessiers",
  "adducteurs",
];

const PASSIVE_HOLD_S = 20;

const normalise = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/**
 * Rôle d'une phase, déduit de son titre (pas de champ dédié) : une fois normalisé
 * (minuscules, sans accents), `echauffement…` → warmup, `retour au calme…` → cooldown,
 * le reste → body.
 */
export function phaseRole(title: string): "warmup" | "body" | "cooldown" {
  const t = normalise(title);
  if (t.startsWith("echauffement")) return "warmup";
  if (t.startsWith("retour au calme")) return "cooldown";
  return "body";
}

const RANK = { warmup: 0, body: 1, cooldown: 2 } as const;

function checkOrder(s: SeanceFrontmatter): Warning[] {
  const out: Warning[] = [];
  let maxRank = 0;
  s.phases.forEach((phase, pi) => {
    const rank = RANK[phaseRole(phase.title)];
    if (rank < maxRank) {
      out.push({
        path: `phase:${pi}`,
        text: `Phase « ${phase.title} » : ordre habituel échauffement → corps → retour au calme.`,
      });
    }
    maxRank = Math.max(maxRank, rank);
  });
  return out;
}

function checkPassive(s: SeanceFrontmatter, exercises: Exercise[]): Warning[] {
  const out: Warning[] = [];
  const last = s.phases.length - 1;
  s.phases.forEach((phase, pi) => {
    if (pi >= last) return;
    for (const step of phase.steps) {
      if (step.status === "paused" || !step.slug || step.dose?.hold === undefined) continue;
      const exo = exercises.find((e) => e.slug === step.slug);
      const hold = low(step.dose.hold);
      if (exo?.type !== "souplesse" || hold < PASSIVE_HOLD_S) continue;
      out.push({
        path: `step:${step.id}`,
        text: `« ${step.label} » : tenue passive de ${hold} s avant le retour au calme ; plutôt en fin de séance, à chaud.`,
      });
    }
  });
  return out;
}

export function checkSeance(s: SeanceFrontmatter, exercises: Exercise[]): Warning[] {
  return [...checkOrder(s), ...checkPassive(s, exercises)];
}

const LEG_SET = new Set(LEG_ZONES.map(normalise));

/** Charge dure jambes : étape renfo ou cardio sur une zone jambes, non `paused`, prévue ce jour-là. */
export function isHardLegStep(
  step: Step,
  day: Day,
  exercises: readonly Pick<Exercise, "slug" | "type" | "zones">[],
): boolean {
  if (step.status === "paused" || !step.slug) return false;
  if (step.days && !step.days.includes(day)) return false;
  const exo = exercises.find((e) => e.slug === step.slug);
  return (
    (exo?.type === "renfo" || exo?.type === "cardio") &&
    exo.zones.some((z) => LEG_SET.has(normalise(z)))
  );
}

export function checkProgramme(
  p: ProgrammeFrontmatter,
  seances: Seance[],
  exercises: Exercise[],
): Warning[] {
  const out: Warning[] = [];
  p.blocks.forEach((block, bi) => {
    const hard = (day: Day): boolean => {
      const plan = block.days[day];
      const main = plan && principalItem(plan);
      if (!main || !("seance" in main)) return false;
      const seance = seances.find((s) => s.slug === main.seance);
      return !!seance?.phases.some((ph) =>
        ph.steps.some((st) => isHardLegStep(st, day, exercises)),
      );
    };
    DAYS.forEach((day, i) => {
      const prev = DAYS[(i + 6) % 7]!;
      if (!hard(day) || !hard(prev)) return;
      out.push({
        path: `day:${bi}:${day}`,
        text: `${DAY_NAMES[prev]} et ${DAY_NAMES[day].toLowerCase()} : deux charges dures jambes d'affilée ; viser 48 h entre les deux.`,
      });
    });
  });
  return out;
}
