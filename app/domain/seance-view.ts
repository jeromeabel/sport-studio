import { doseText as gridDose } from "./plan-grid.ts";
import { phaseRounds, resolveSchedule } from "./programme.ts";
import { DAYS, type Day, type Dose, type Exercise, type Seance } from "./schema.ts";
import { weeksText, type ListContext } from "./seance-list.ts";

export const CARE_TEXT = "Voir avec le soignant";

export type StepView = {
  id: string;
  name: string;
  exercise: Exercise | null;
  dose: string;
  /** `care` : en pause ou à surveiller, ni dose à régler ni remplacement. */
  kind: "step" | "test" | "care";
};
export type PhaseView = { title: string; rounds: number | null; steps: StepView[] };

/** Dose lue dans la séance : celle de la grille, « fois » en toutes lettres et le côté. */
const doseText = (dose: Dose | undefined): string | null => {
  const text = gridDose(dose)?.replace("rép.", "fois");
  return text ? text + (dose?.side ? " / côté" : "") : null;
};

const weeksOf = (c: ListContext) =>
  c.programme ? resolveSchedule(c.programme, c.seances).weeks : [];

/** La séance telle qu'elle se lit une semaine donnée ; `week` nul = les doses de la note. */
export function seancePhases(c: ListContext, seance: Seance, week: number | null): PhaseView[] {
  const w = weeksOf(c).find((x) => x.week === week);
  const bySlug = new Map(c.exercises.map((e) => [e.slug, e]));
  return seance.phases.map((ph) => ({
    title: ph.title,
    rounds: phaseRounds(ph, w?.rounds?.[seance.slug])?.count ?? null,
    steps: ph.steps.map((st): StepView => {
      const kind = st.repere ? "test" : st.status ? "care" : "step";
      const dose = doseText(w?.doses[seance.slug]?.[st.id] ?? st.dose) ?? "Libre";
      return {
        id: st.id,
        name: st.label,
        exercise: (st.slug && bySlug.get(st.slug)) || null,
        dose: kind === "test" ? "Test" : kind === "care" ? CARE_TEXT : dose,
        kind,
      };
    }),
  }));
}

/** Les doses d'une étape au fil du plan ; vide si la séance n'est posée sur aucun jour. */
export function stepWeeks(
  c: ListContext,
  seance: Seance,
  id: string,
): { weeks: string; dose: string }[] {
  const phase = seance.phases.find((p) => p.steps.some((s) => s.id === id));
  const base = phase?.steps.find((s) => s.id === id)?.dose;
  if (!phase) return [];
  const all = weeksOf(c);
  const groups = new Map<string, number[]>();
  for (const w of all) {
    const on = DAYS.some((d) =>
      w.days[d]?.items.some((i) => "seance" in i && i.seance === seance.slug),
    );
    if (!on) continue;
    const rounds = phaseRounds(phase, w.rounds?.[seance.slug])?.count;
    const dose = doseText(w.doses[seance.slug]?.[id] ?? base);
    const text =
      [rounds && `${rounds} tour${rounds > 1 ? "s" : ""}`, dose].filter(Boolean).join(" · ") ||
      "Libre";
    groups.set(text, [...(groups.get(text) ?? []), w.week]);
  }
  return [...groups].map(([dose, weeks]) => {
    const text = weeksText(weeks, all.length).slice(2);
    return { weeks: text ? text.charAt(0).toUpperCase() + text.slice(1) : "Chaque semaine", dose };
  });
}

/** Le premier jour d'une semaine qui porte la séance ; `null` si elle n'est posée sur aucun. */
export const dayIn = (c: ListContext, slug: string, week: number | null): Day | null =>
  DAYS.find((d) =>
    weeksOf(c)
      .find((w) => w.week === week)
      ?.days[d]?.items.some((i) => "seance" in i && i.seance === slug),
  ) ?? null;

const DOSE_HEAD = /^\d+( ×[^,;·]*| (min|s|fois|rép\.|\/)[^,;·]*)([,;·]\s*|$)/;

/** Le détail d'une étape en lignes à lire ; la dose écrite en tête part si elle se lit déjà. */
export function detailLines(detail: string | undefined, dosed: boolean): string[] {
  const text = (dosed ? detail?.trim().replace(DOSE_HEAD, "") : detail) ?? "";
  return text
    .split(";")
    .map((x) => x.trim().replace(/\s*→\s*/g, " : passer à "))
    .filter(Boolean)
    .map((x) => x.charAt(0).toUpperCase() + x.slice(1));
}

/** Où va un exercice ajouté : la phase « Corps », sinon la première. */
export const bodyPhase = (phases: readonly { title: string }[]): number =>
  Math.max(
    0,
    phases.findIndex((p) => /^corps/i.test(p.title)),
  );

/** Exercices des séances que visent les objectifs du plan. */
export function goalExercises(c: ListContext): Set<string> {
  const targets = new Set((c.programme?.objectifs ?? []).flatMap((o) => o.cibles));
  return new Set(
    c.seances
      .filter((s) => targets.has(s.slug))
      .flatMap((s) => s.phases.flatMap((p) => p.steps.flatMap((st) => st.slug ?? []))),
  );
}
