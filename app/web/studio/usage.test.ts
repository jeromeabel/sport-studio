import { expect, test } from "vitest";
import type { PropositionNote } from "../../domain/proposition";
import { checkStudio } from "../../domain/studio";
import { loadStudioFiles } from "../../node/load";
import { doseLine, exerciseUsage, newExercises, seanceUsage } from "./usage";

const { studio } = checkStudio(await loadStudioFiles("app/demo/studio"));

const step = (id: string, slug: string) => ({ id, slug, label: slug });
const note = (
  slug: string,
  status: "open" | "done",
  exercice: string,
  title: string,
): PropositionNote => ({
  path: `data/propositions/${slug}.md`,
  slug,
  text: "",
  body: "",
  proposition: {
    kind: "seance",
    date: "2026-12-01",
    status,
    summary: "s",
    slug: "x",
    seance: { title, phases: [{ title: "Corps", steps: [step("a", exercice)] }] },
    sources: [],
  },
  errors: [],
  blocking: [],
});

test("newExercises : utilisé par une séance → absent ; sinon présent avec les propositions ouvertes", () => {
  const ex = (slug: string) => ({ ...studio.exercises[0]!, slug });
  const s = {
    ...studio,
    exercises: [ex("planche"), ex("a-ouvert"), ex("a-rien"), ex("a-fini")],
  };
  const out = newExercises(s, [
    note("p1", "open", "a-ouvert", "Gainage débutant"),
    note("p2", "done", "a-fini", "Ancien"),
  ]);
  expect(out).toEqual([
    { slug: "a-ouvert", in: ["Gainage débutant"] },
    { slug: "a-rien", in: [] },
    { slug: "a-fini", in: [] },
  ]);
});

test("exerciseUsage : séance, programme et conseils de la planche", () => {
  const u = exerciseUsage(studio, "planche");
  expect(u.seances).toContainEqual({
    slug: "renfo-demo",
    title: "Renfo démo",
    phase: "Corps",
    stepId: "planche",
    dose: "2 × 30 s, repos 60 s",
  });
  expect(u.programme).toEqual([
    {
      slug: "demo",
      name: "Démo",
      text: "lundi et jeudi, semaines 1 à 4 ; samedi, semaines 1 et 2",
    },
  ]);
  expect(u.conseils.map((c) => c.slug)).toEqual(["planche-respiration"]);
});

test("seanceUsage : variantes, changement du bloc 2, conseils", () => {
  const u = seanceUsage(studio, "renfo-demo");
  expect(u.variants).toEqual(["renfo-demo-leger"]);
  expect(u.changes).toEqual([
    {
      programme: "demo",
      block: 2,
      weeks: "semaines 3 et 4",
      text: "Bloc 2 (semaines 3 et 4) : Planche 2 × 40 s, repos 60 s",
    },
  ]);
  expect(u.programme[0]?.text).toBe("lundi et jeudi, semaines 1 à 4");
  expect(u.conseils.map((c) => c.source)).toEqual(["coach"]);
});

test("doseLine : dose en une ligne, parties séparées par des virgules", () => {
  expect(doseLine({ sets: 2, hold: 40, rest: 60 })).toBe("2 × 40 s, repos 60 s");
});
