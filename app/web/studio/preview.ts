import { conseilLines } from "../../domain/conseil-lines";
import { doseText, formatDose } from "../../domain/dose-view";
import { formatKit } from "../../domain/kit";
import { buildSegments, type PlanStep } from "../../domain/player";
import { resolveSchedule } from "../../domain/programme";
import type { Exercise, Seance } from "../../domain/schema";
import type { Studio } from "../../domain/studio";
import { SEANCE_TYPE_LABEL } from "../lib/seance-icons";
import { currentProgrammeSlug, currentWeek } from "./programme";
import { studioImageUrl } from "./store";

export type PreviewSeance = {
  title: string;
  /** « Renfo · 5 exercices » */
  subtitle: string;
  week: number | null;
  phases: {
    title: string;
    steps: { id: string; label: string; dose: string; caution: boolean; exo?: string }[];
  }[];
  plan: PlanStep[];
};

export type PreviewExercise = {
  name: string;
  dose: string;
  kit: string;
  cues: string[];
  conseils: string[];
  posture?: { url: string; label: string };
};

const inProgramme = (p: Studio["programmes"][number], slug: string): boolean =>
  p.blocks.some((b) =>
    Object.values(b.days).some((d) => d?.items.some((i) => "seance" in i && i.seance === slug)),
  );

/**
 * Séance du formulaire en cours ; doses de la semaine courante du programme en cours si la séance
 * y figure, sinon doses de base ; étapes `paused` retirées, comme au téléphone. Ne joue rien.
 */
export function previewSeance(studio: Studio, seance: Seance, today: string): PreviewSeance {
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
        plan.push({
          step,
          phase: phase.title,
          ...(exo ? { exo: bundleExo(exo) } : {}),
          ...(dose ? { dose } : {}),
          adjusted: false,
          caution: step.status === "caution",
          segments: buildSegments(dose),
        });
        return {
          id: step.id,
          label: step.label,
          dose: doseText({ detail: step.detail, dose, base: step.dose, adjusted: false }),
          caution: step.status === "caution",
          ...(step.slug ? { exo: step.slug } : {}),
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
  };
}

/** Exercice au format du bundle ; `image` reste le nom de fichier de la note (URL du studio). */
const bundleExo = (e: Exercise): NonNullable<PlanStep["exo"]> => ({
  slug: e.slug,
  name: e.name,
  type: e.type,
  zones: e.zones,
  equipment: e.equipment,
  ...(e.place !== undefined && { place: e.place }),
  ...(e.dose !== undefined && { dose: e.dose }),
  ...(e.doseNote !== undefined && { doseNote: e.doseNote }),
  cues: e.cues,
  postures: e.postures,
});

/** Fiche d'un exercice comme au téléphone : posture, dose, matériel, consignes, conseils. */
export function previewExercise(studio: Studio, exercise: Exercise): PreviewExercise {
  const lines = conseilLines(
    studio.conseils
      .filter((c) => c.active)
      .map((c) => ({ id: c.slug, source: c.source, date: c.date, anchor: c.anchor, text: c.text })),
    { exercice: exercise.slug },
    { all: true, moi: true, soignant: true, coach: true },
    { max: 2 },
  );
  const first = exercise.postures[0];
  return {
    name: exercise.name,
    dose: exercise.dose ? formatDose(exercise.dose) : "",
    kit: formatKit(exercise.equipment, exercise.place),
    cues: exercise.cues,
    conseils: lines.map((l) => `${l.prefix} ${l.text}`),
    ...(first
      ? { posture: { url: studioImageUrl(exercise, first.image), label: first.label } }
      : {}),
  };
}
