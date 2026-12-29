import { bodyFields } from "../../domain/body";
import { refsField, variantsField } from "../../domain/bundle";
import { conseilLines } from "../../domain/conseil-lines";
import { doseText, formatDose } from "../../domain/dose-view";
import { formatKit } from "../../domain/kit";
import { variantsOf } from "../../domain/note";
import { buildSegments, type PlanStep } from "../../domain/player";
import { resolveSchedule } from "../../domain/programme";
import type { Exercise, Seance } from "../../domain/schema";
import type { Studio } from "../../domain/studio";
import { SEANCE_TYPE_LABEL } from "../lib/seance-icons";
import { missingImage } from "./exercise";
import { currentProgrammeSlug, currentWeek } from "./programme";
import { studioImageUrl } from "./store";

export type PreviewSeance = {
  title: string;
  /** « Renfo · 5 exercices » */
  subtitle: string;
  week: number | null;
  phases: {
    title: string;
    steps: {
      id: string;
      label: string;
      dose: string;
      caution: boolean;
      exo?: string;
      /** URL de la première posture ; absente si l'image manque sur le disque. */
      posture?: string;
    }[];
  }[];
  plan: PlanStep[];
  /** Étapes `paused` retirées de l'aperçu (masquées au téléphone). */
  paused: number;
};

export type PreviewExercise = {
  name: string;
  dose: string;
  kit: string;
  cues: string[];
  variants: string[];
  conseils: string[];
  posture?: { url: string; label: string };
};

const inProgramme = (p: Studio["programmes"][number], slug: string): boolean =>
  p.blocks.some((b) =>
    Object.values(b.days).some((d) => d?.items.some((i) => "seance" in i && i.seance === slug)),
  );

/** URL de la première posture, sauf si une image de l'exercice manque sur le disque. */
export const postureUrl = (errors: readonly string[], e: Exercise): string | undefined => {
  const first = e.postures[0];
  return first && !missingImage(errors, e) ? studioImageUrl(e, first.image) : undefined;
};

/**
 * Séance du formulaire en cours ; doses de la semaine courante du programme en cours si la séance
 * y figure, sinon doses de base ; étapes `paused` retirées, comme au téléphone, et comptées.
 * `errors` (de `checkStudio`) : un exercice dont une image manque est montré sans posture. Ne joue
 * rien.
 */
export function previewSeance(
  studio: Studio,
  seance: Seance,
  today: string,
  errors: readonly string[] = [],
): PreviewSeance {
  const seances = studio.seances.some((s) => s.slug === seance.slug)
    ? studio.seances.map((s) => (s.slug === seance.slug ? seance : s))
    : [...studio.seances, seance];
  const slug = currentProgrammeSlug(studio.programmes, today);
  const programme = studio.programmes.find((p) => p.slug === slug);
  const week =
    programme && inProgramme(programme, seance.slug) ? currentWeek(programme, today) : null;
  const resolved =
    programme && week !== null ? resolveSchedule(programme, seances).weeks[week - 1] : undefined;

  const plan: PlanStep[] = [];
  const phases = seance.phases.map((phase) => ({
    title: phase.title,
    steps: phase.steps
      // Étapes `paused` retirées ; pas de filtre par jour : l'aperçu montre toute la séance.
      .filter((step) => step.status !== "paused")
      .map((step) => {
        const dose = resolved ? resolved.doses[seance.slug]?.[step.id] : step.dose;
        const exo = step.slug ? studio.exercises.find((e) => e.slug === step.slug) : undefined;
        const posture = exo ? postureUrl(errors, exo) : undefined;
        const repere = step.repere
          ? studio.reperes?.find((r) => r.slug === step.repere)
          : undefined;
        plan.push({
          step,
          phase: phase.title,
          ...(exo ? { exo: bundleExo(exo, posture !== undefined) } : {}),
          ...(repere ? { repere } : {}),
          ...(dose ? { dose } : {}),
          adjusted: false,
          caution: step.status === "caution",
          segments: buildSegments(dose),
        });
        return {
          id: step.id,
          label: step.label || repere?.label || "",
          dose: doseText({ detail: step.detail, dose, base: step.dose, adjusted: false }),
          caution: step.status === "caution",
          ...(step.slug ? { exo: step.slug } : {}),
          ...(posture ? { posture } : {}),
        };
      }),
  }));
  const kind = seance.type ? SEANCE_TYPE_LABEL[seance.type] : null;
  const count = `${plan.length} ${plan.length > 1 ? "exercices" : "exercice"}`;
  return {
    title: seance.title,
    subtitle: kind ? `${kind} · ${count}` : count,
    week,
    phases,
    plan,
    paused: seance.phases.reduce(
      (n, ph) => n + ph.steps.filter((s) => s.status === "paused").length,
      0,
    ),
  };
}

/**
 * Exercice au format du bundle ; `image` reste le nom de fichier de la note (URL du studio).
 * Image absente du disque (`withPostures` faux) : aucune posture, `StepCard` ne dessine rien.
 */
const bundleExo = (e: Exercise, withPostures: boolean): NonNullable<PlanStep["exo"]> => ({
  slug: e.slug,
  name: e.name,
  type: e.type,
  zones: e.zones,
  ...bodyFields(e),
  equipment: e.equipment,
  ...(e.place !== undefined && { place: e.place }),
  ...(e.dose !== undefined && { dose: e.dose }),
  ...(e.doseNote !== undefined && { doseNote: e.doseNote }),
  ...(e.gaps?.length && { gaps: e.gaps }),
  ...(e.side !== undefined && { side: e.side }),
  cues: e.cues,
  ...variantsField(e),
  ...refsField(e),
  postures: withPostures ? e.postures : [],
});

/** Fiche d'un exercice comme au téléphone : posture, dose, matériel, consignes, conseils. */
export function previewExercise(
  studio: Studio,
  exercise: Exercise,
  errors: readonly string[] = [],
): PreviewExercise {
  const lines = conseilLines(
    studio.conseils
      .filter((c) => c.active)
      .map((c) => ({ id: c.slug, source: c.source, date: c.date, anchor: c.anchor, text: c.text })),
    { exercice: exercise.slug },
    { all: true, moi: true, soignant: true, coach: true },
    { max: 2 },
  );
  const first = exercise.postures[0];
  const url = postureUrl(errors, exercise);
  return {
    name: exercise.name,
    dose: exercise.dose ? formatDose(exercise.dose) : "",
    kit: formatKit(exercise.equipment, exercise.place),
    cues: exercise.cues,
    variants: variantsOf(exercise.notes),
    conseils: lines.map((l) => `${l.prefix} ${l.text}`),
    ...(first && url ? { posture: { url, label: first.label } } : {}),
  };
}
