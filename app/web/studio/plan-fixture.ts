import type { StudioState } from "./api";

/** Plan inventé pour les tests de la page Plan : trois semaines pareilles, la quatrième monte. */
export const PLAN_PATH = "data/programmes/plan-a.md";

const exercise = (slug: string, type: string, principal: string[]) => ({
  slug,
  name: slug,
  type,
  zones: [],
  equipment: [],
  muscles: { principal, aide: [] },
  postures: [],
  cues: [],
  notes: "",
  private: false,
});

const DAYS_A = {
  mar: { items: [{ seance: "renfo-a", main: true }] },
  jeu: { items: [{ activity: "marche", label: "Marche", main: true, minutes: [20, 30] }] },
};

export const planProgramme = (over: object = {}) => ({
  slug: "plan-a",
  name: "Plan A",
  start: "2026-11-30",
  weeks: 4,
  goal: "But",
  rules: [],
  objectifs: [
    { id: "tenir", cibles: ["renfo-a"] },
    { id: "nager", cibles: ["absente"] },
  ],
  tests: [{ week: 2, day: "sam", repere: "gainage" }],
  blocks: [
    {
      weeks: 3,
      days: DAYS_A,
      changes: [],
    },
    {
      weeks: 1,
      days: DAYS_A,
      changes: [{ seance: "renfo-a", step: "p1", dose: { sets: 3, reps: 8 } }],
    },
  ],
  notes: "",
  ...over,
});

export const planState = (over: object = {}, programme: object = {}): StudioState =>
  ({
    unsent: 0,
    root: "/essai",
    studio: {
      exercises: [exercise("pompe-essai", "renfo", ["poitrine"])],
      seances: [
        {
          slug: "renfo-a",
          title: "Renfo A",
          type: "renfo",
          notes: "",
          phases: [
            {
              title: "Corps",
              steps: [
                { id: "p1", slug: "pompe-essai", label: "Pompes", dose: { sets: 2, reps: 8 } },
              ],
            },
          ],
        },
        {
          slug: "chaque-jour",
          title: "Chaque jour",
          type: "mobilite",
          daily: true,
          notes: "",
          phases: [{ title: "Corps", steps: [{ id: "m1", label: "Cercles" }] }],
        },
      ],
      conseils: [],
      reperes: [{ slug: "gainage", label: "Gainage", how: [], kind: "temps", notes: "" }],
      programmes: [planProgramme(programme)],
    },
    versions: { [PLAN_PATH]: "v1" },
    comments: {},
    invalid: [],
    errors: [],
    regles: { items: [], errors: [] },
    propositions: [],
    ...over,
  }) as unknown as StudioState;
