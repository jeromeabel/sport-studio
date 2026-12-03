import { formatDose } from "../../domain/dose-view";
import type { Dose, Programme, Seance, Step } from "../../domain/schema";
import { DAYS, type Day } from "../../domain/schema";
import type { Studio } from "../../domain/studio";
import type { PropositionNote } from "../../domain/proposition";
import { variantsOf } from "./seance";

const DAY_NAME: Record<Day, string> = {
  lun: "lundi",
  mar: "mardi",
  mer: "mercredi",
  jeu: "jeudi",
  ven: "vendredi",
  sam: "samedi",
  dim: "dimanche",
};

const byTitle = (a: { title: string }, b: { title: string }): number =>
  a.title.localeCompare(b.title, "fr");

const stepsOf = (s: Seance): { phase: string; step: Step }[] =>
  s.phases.flatMap((p) => p.steps.map((step) => ({ phase: p.title, step })));

/** Dose d'une étape en une ligne : `2 × 30 s, repos 60 s`. */
export const doseLine = (dose: Dose): string => formatDose(dose).replaceAll(" · ", ", ");

const stepDose = (st: Step): string => st.detail ?? (st.dose ? doseLine(st.dose) : "");

const list = (items: string[]): string =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} et ${items.at(-1)}`;

/** `[1,2,3,4]` → « semaines 1 à 4 » ; `[3,4]` → « semaines 3 et 4 » ; `[2]` → « semaine 2 ». */
export function weeksText(weeks: number[]): string {
  const sorted = [...new Set(weeks)].sort((a, b) => a - b);
  const runs: number[][] = [];
  for (const w of sorted) {
    const last = runs.at(-1);
    if (last && last.at(-1) === w - 1) last.push(w);
    else runs.push([w]);
  }
  const parts = runs.map((r) =>
    r.length === 1 ? `${r[0]}` : r.length === 2 ? `${r[0]} et ${r[1]}` : `${r[0]} à ${r.at(-1)}`,
  );
  return `${sorted.length > 1 ? "semaines" : "semaine"} ${list(parts)}`;
}

/** Semaines (1..) de chaque bloc du programme. */
function blockWeeks(p: Programme): number[][] {
  let from = 1;
  return p.blocks.map((b) => {
    const weeks = Array.from({ length: b.weeks }, (_, i) => from + i);
    from += b.weeks;
    return weeks;
  });
}

/** « lundi et jeudi, semaines 1 à 4 » : jours regroupés par semaines identiques. */
function placementText(p: Programme, seances: Set<string>): string {
  const weeksByDay = new Map<Day, number[]>();
  const spans = blockWeeks(p);
  p.blocks.forEach((b, bi) => {
    for (const day of DAYS) {
      if (b.days[day]?.items.some((it) => "seance" in it && seances.has(it.seance))) {
        weeksByDay.set(day, [...(weeksByDay.get(day) ?? []), ...spans[bi]!]);
      }
    }
  });
  const groups = new Map<string, { days: Day[]; weeks: number[] }>();
  for (const day of DAYS) {
    const weeks = weeksByDay.get(day);
    if (!weeks) continue;
    const key = weeksText(weeks);
    const g = groups.get(key) ?? { days: [], weeks };
    g.days.push(day);
    groups.set(key, g);
  }
  return [...groups.entries()]
    .map(([text, g]) => `${list(g.days.map((d) => DAY_NAME[d]))}, ${text}`)
    .join(" ; ");
}

function placements(studio: Studio, seances: Set<string>): ExerciseUse["programme"] {
  return studio.programmes
    .map((p) => ({ slug: p.slug, name: p.name, text: placementText(p, seances) }))
    .filter((x) => x.text !== "");
}

const conseilsOf = (studio: Studio, key: "exercice" | "seance", slug: string) =>
  studio.conseils
    .filter((c) => key in c.anchor && (c.anchor as Record<string, string>)[key] === slug)
    .map((c) => ({ slug: c.slug, text: c.text, source: c.source }));

/** Exercices pas encore utilisés hors d'une proposition ouverte. `in` = titres des propositions ouvertes qui l'utilisent. */
export function newExercises(
  studio: Studio,
  propositions: PropositionNote[],
): { slug: string; in: string[] }[] {
  const used = new Set(
    studio.seances.flatMap((s) => stepsOf(s).flatMap(({ step }) => (step.slug ? [step.slug] : []))),
  );
  const open = propositions.flatMap((n) => {
    const p = n.proposition;
    if (!p || p.status !== "open") return [];
    const slugs =
      p.kind === "seance"
        ? p.seance.phases.flatMap((ph) => ph.steps.flatMap((st) => (st.slug ? [st.slug] : [])))
        : p.kind === "conseil"
          ? p.items.flatMap((it) =>
              it.anchor && "exercice" in it.anchor ? [it.anchor.exercice] : [],
            )
          : [];
    const title = p.kind === "seance" ? p.seance.title : p.summary;
    return [{ title, slugs: new Set(slugs) }];
  });
  return studio.exercises
    .filter((e) => !used.has(e.slug))
    .map((e) => ({
      slug: e.slug,
      in: open.filter((o) => o.slugs.has(e.slug)).map((o) => o.title),
    }));
}

export type ExerciseUse = {
  seances: { slug: string; title: string; phase: string; stepId: string; dose: string }[];
  programme: { slug: string; name: string; text: string }[];
  conseils: { slug: string; text: string; source: string }[];
};

export function exerciseUsage(studio: Studio, slug: string): ExerciseUse {
  const seances = studio.seances
    .slice()
    .sort(byTitle)
    .flatMap((s) =>
      stepsOf(s)
        .filter(({ step }) => step.slug === slug)
        .map(({ phase, step }) => ({
          slug: s.slug,
          title: s.title,
          phase,
          stepId: step.id,
          dose: stepDose(step),
        })),
    );
  return {
    seances,
    programme: placements(studio, new Set(seances.map((s) => s.slug))),
    conseils: conseilsOf(studio, "exercice", slug),
  };
}

export type SeanceUse = {
  programme: { slug: string; name: string; text: string }[];
  changes: { programme: string; block: number; weeks: string; text: string }[];
  conseils: { slug: string; text: string; source: string }[];
  variants: string[];
};

export function seanceUsage(studio: Studio, slug: string): SeanceUse {
  const seance = studio.seances.find((s) => s.slug === slug);
  const changes: SeanceUse["changes"] = [];
  for (const p of studio.programmes) {
    const spans = blockWeeks(p);
    p.blocks.forEach((b, bi) => {
      for (const c of b.changes) {
        if (c.seance !== slug) continue;
        const label =
          (seance && stepsOf(seance).find(({ step }) => step.id === c.step)?.step.label) ?? c.step;
        const weeks = weeksText(spans[bi]!);
        changes.push({
          programme: p.slug,
          block: bi + 1,
          weeks,
          text: `Bloc ${bi + 1} (${weeks}) : ${label} ${doseLine(c.dose)}`,
        });
      }
    });
  }
  return {
    programme: placements(studio, new Set([slug])),
    changes,
    conseils: conseilsOf(studio, "seance", slug),
    variants: variantsOf(studio, slug),
  };
}
