import { describe, expect, it } from "vitest";
import { availableFor, filterExercises } from "./exercise-filter.ts";
import { copySeance, parseModele } from "./modeles.ts";
import { dropDoses, programmeDoses, staleSteps } from "./programme-follow.ts";
import { resolveSchedule } from "./programme.ts";
import type { Exercise, Programme, SeanceFrontmatter } from "./schema.ts";

const exo = (slug: string, more: Partial<Exercise> = {}): Exercise => ({
  slug,
  name: slug,
  type: "renfo",
  zones: [],
  equipment: [],
  postures: [],
  private: false,
  cues: [],
  notes: "",
  ...more,
});

const all = [
  exo("pompe", {
    name: "Pompe",
    movement: "pousser",
    muscles: { principal: ["poitrine"], aide: ["epaules"] },
  }),
  exo("traction", { name: "Traction", movement: "tirer", needs: ["barre"] }),
  exo("epaules-cercles", { name: "Cercles d'épaule", type: "mobilite", zones: ["épaules"] }),
];
const slugs = (r: { shown: Exercise[] }) => r.shown.map((e) => e.slug);

describe("filterExercises", () => {
  it("filtre par puce, par matériel, et compte ce que le matériel cache", () => {
    const none = new Set<never>();
    expect(slugs(filterExercises(all, { chip: "pousser", query: "", available: null }))).toEqual([
      "pompe",
    ]);
    const r = filterExercises(all, { chip: "tout", query: "", available: none });
    expect(slugs(r)).toEqual(["pompe", "epaules-cercles"]);
    expect(r.hidden).toBe(1);
  });
  it("cherche sans accents dans le nom, les zones et les muscles, malgré la puce", () => {
    const r = filterExercises(all, { chip: "tirer", query: " Epaules ", available: null });
    expect(slugs(r)).toEqual(["pompe", "epaules-cercles"]);
  });
  it("ne filtre rien sans matériel connu, ajoute l'extérieur pour une séance dehors", () => {
    expect(availableFor(null, true)).toBeNull();
    const m = { interieur: ["chaise" as const], exterieur: ["barre" as const], dehors: [] };
    expect(availableFor(m, false)?.has("barre")).toBe(false);
    expect(availableFor(m, true)?.has("barre")).toBe(true);
  });
});

const seance = (steps: SeanceFrontmatter["phases"][number]["steps"]): SeanceFrontmatter => ({
  title: "Renfo",
  phases: [{ title: "Corps", steps }],
});
const base = seance([
  { id: "aaa", slug: "pompe", label: "Pompe", dose: { sets: 2, reps: 8 } },
  { id: "bbb", slug: "squat", label: "Squat", dose: { sets: 2, reps: 8 } },
]);
const programme: Programme = {
  slug: "p",
  notes: "",
  name: "P",
  start: "2026-01-05",
  weeks: 6,
  goal: "g",
  rules: [],
  blocks: [
    { weeks: 2, days: {}, changes: [] },
    { weeks: 2, days: {}, changes: [{ seance: "r", step: "aaa", dose: { sets: 3, reps: 8 } }] },
    {
      weeks: 2,
      days: {},
      changes: [
        { seance: "r", step: "aaa", dose: { sets: 3, reps: 12 } },
        { seance: "r", step: "bbb", dose: { sets: 3, reps: 10 } },
      ],
    },
  ],
};

describe("programme suivi", () => {
  it("un nombre changé ne touche pas au programme", () => {
    const after = structuredClone(base);
    after.phases[0]!.steps[0]!.dose = { sets: 4, reps: 9, rest: 60 };
    expect(staleSteps(base, after)).toEqual([]);
  });
  it("étape retirée, unité changée, phase passée en tours", () => {
    expect(staleSteps(base, seance([base.phases[0]!.steps[0]!]))).toEqual(["bbb"]);
    const unit = structuredClone(base);
    unit.phases[0]!.steps[1]!.dose = { hold: 30 };
    expect(staleSteps(base, unit)).toEqual(["bbb"]);
    const held = seance([{ id: "aaa", slug: "pompe", label: "P", dose: { hold: 30 } }]);
    const rounds = structuredClone(held);
    rounds.phases[0]!.rounds = { count: 3, between: 15, rest: 60 };
    expect(staleSteps(held, rounds)).toEqual(["aaa"]);
  });
  it("retire les doses dans tous les blocs, et le programme se résout sans erreur", () => {
    const next = dropDoses(programme, "r", ["aaa"])!;
    const after = { ...seance([base.phases[0]!.steps[1]!]), slug: "r", notes: "" };
    expect(resolveSchedule(next, [after]).errors).toEqual([]);
    expect(next.blocks[2]!.changes).toHaveLength(1);
    expect(dropDoses(programme, "autre", ["aaa"])).toBeNull();
  });
  it("retire aussi les tours fixés sur ces étapes", () => {
    const rounds = [
      { seance: "r", step: "aaa", count: 4 },
      { seance: "r", step: "bbb", count: 5 },
    ];
    const p = {
      ...programme,
      blocks: [
        { weeks: 1, days: {}, changes: [], rounds },
        { weeks: 1, days: {}, changes: [], rounds: rounds.slice(0, 1) },
      ],
    };
    expect(dropDoses(p, "r", ["aaa"])!.blocks).toEqual([
      { weeks: 1, days: {}, changes: [], rounds: rounds.slice(1) },
      { weeks: 1, days: {}, changes: [] },
    ]);
  });
  it("une dose fixée dès la première semaine compte", () => {
    const change = { seance: "r", step: "aaa", dose: { sets: 4 } };
    expect(programmeDoses({ blocks: [{ weeks: 1, days: {}, changes: [change] }] }, "r")).toEqual({
      aaa: { week: 1, dose: { sets: 4 } },
    });
  });
  it("dit dès quelle semaine le programme change une dose", () => {
    expect(programmeDoses(programme, "r")).toEqual({
      aaa: { week: 3, dose: { sets: 3, reps: 8 } },
      bbb: { week: 5, dose: { sets: 3, reps: 10 } },
    });
  });
});

describe("modèles", () => {
  it("lit un modèle au format d'une séance, refuse le reste en le nommant", () => {
    const text = "---\ntitle: Haut\nphases:\n  - title: Corps\n    steps: []\n---\n";
    expect(parseModele("data/modeles/haut.md", text).modele?.slug).toBe("haut");
    expect(parseModele("data/modeles/x.md", "---\ntitle: X\n---\n").errors[0]).toContain(
      "data/modeles/x.md",
    );
  });
  it("copie avec des identifiants neufs et sans place réservée", () => {
    const c = copySeance({ ...base, quick: true, light: true }, "Copie");
    expect(c.title).toBe("Copie");
    expect(c).not.toHaveProperty("quick");
    const ids = c.phases[0]!.steps.map((s) => s.id);
    expect(new Set([...ids, "aaa", "bbb"]).size).toBe(4);
  });

  it("copie : l'étape clé suit son nouvel identifiant, le nom court reste à l'original", () => {
    const plan = { court: "Court", but: "Tenir droit", cle: ["bbb"] };
    const c = copySeance({ ...base, plan }, "Copie");
    expect(c.plan).toEqual({ but: "Tenir droit", cle: [c.phases[0]!.steps[1]!.id] });
    expect(copySeance({ ...base, plan: { court: "Court" } }, "Copie")).not.toHaveProperty("plan");
  });
});
