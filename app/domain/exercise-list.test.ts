import { describe, expect, test } from "vitest";
import { exerciseSections, exerciseSeances, toAsk, variants } from "./exercise-list.ts";
import type { Day, DayItem, Exercise, Programme, Seance } from "./schema.ts";
import type { ListContext } from "./seance-list.ts";

const ex = (slug: string, more: Partial<Exercise> = {}): Exercise =>
  ({
    slug,
    name: slug,
    type: "renfo",
    zones: ["jambes", "dos", "bras"],
    equipment: [],
    postures: [{ image: `${slug}.png`, label: "Départ" }],
    cues: [],
    notes: "",
    private: false,
    ...more,
  }) as Exercise;
const se = (slug: string, exos: string[], more: Partial<Seance> = {}): Seance => ({
  slug,
  title: slug,
  notes: "",
  type: "renfo",
  phases: [{ title: "Corps", steps: exos.map((e) => ({ id: `${slug}-${e}`, slug: e, label: e })) }],
  ...more,
});
type Week = Partial<Record<Day, DayItem[]>>;
const plan = (...weeks: Week[]): Programme =>
  ({
    slug: "p",
    name: "P",
    start: "2026-11-30",
    weeks: weeks.length,
    goal: "",
    rules: [],
    notes: "",
    blocks: weeks.map((w) => ({
      weeks: 1,
      days: Object.fromEntries(Object.entries(w).map(([d, items]) => [d, { items }])),
      changes: [],
    })),
  }) as unknown as Programme;
const all = { scope: "all", query: "", muscle: null } as const;
const mine = { scope: "plan", query: "", muscle: null } as const;
const names = (c: ListContext, o: Parameters<typeof exerciseSections>[1]) =>
  exerciseSections(c, o).map((s) => [s.title, s.items.map((i) => i.exercise.slug)]);

describe("exerciseSections", () => {
  const c: ListContext = {
    programme: plan({ mar: [{ seance: "a" }] }, { sam: [{ seance: "a" }] }),
    seances: [
      se("a", ["squat", "fente"]),
      se("tous", ["cercle"], { daily: true }),
      se("hors", ["gainage"]),
    ],
    exercises: [
      ex("squat"),
      ex("fente", { postures: [] }),
      ex("gainage", { muscles: { principal: ["ventre"], aide: ["bras"] } }),
      ex("cercle", { type: "mobilite" }),
      ex("etirement", { type: "souplesse" }),
      ex("corde", { type: "cardio" }),
      ex("arbre", { type: "equilibre" }),
    ],
  };

  test("range par sorte, sans section vide ni exercice sans image", () => {
    expect(names(c, all)).toEqual([
      ["Force", ["gainage", "squat"]],
      ["Souffle", ["corde"]],
      ["Souplesse", ["cercle", "etirement"]],
      ["Équilibre", ["arbre"]],
    ]);
  });

  test("dans le plan : ses exercices, avec leurs jours", () => {
    const sections = exerciseSections(c, mine);
    expect(sections.flatMap((s) => s.items.map((i) => [i.exercise.slug, i.under]))).toEqual([
      ["squat", "mar. sam."],
      ["cercle", "chaque jour"],
    ]);
  });

  test("hors du plan : les deux premières zones", () => {
    const force = exerciseSections(c, all)[0]!;
    expect(force.items.map((i) => i.under)).toEqual(["jambes, dos", "mar. sam."]);
  });

  test("la recherche passe outre le plan, sans accents ni majuscules", () => {
    expect(names(c, { ...mine, query: "GAIN" })).toEqual([["Force", ["gainage"]]]);
  });

  test("un muscle garde ce qui le travaille d'abord", () => {
    expect(names(c, { ...all, muscle: "ventre" })).toEqual([["Force", ["gainage"]]]);
    expect(names(c, { ...all, muscle: "bras" })).toEqual([]);
  });

  test("une étape en pause ou d'un autre jour ne compte pas", () => {
    const s = se("a", ["squat", "gainage"]);
    s.phases[0]!.steps[0]!.status = "paused";
    s.phases[0]!.steps[1]!.days = ["sam"];
    const under = exerciseSections({ ...c, seances: [s] }, mine).flatMap((x) =>
      x.items.map((i) => [i.exercise.slug, i.under]),
    );
    expect(under).toEqual([["gainage", "sam."]]);
  });

  test("sans plan, « dans le plan » est vide", () => {
    expect(exerciseSections({ ...c, programme: null }, mine)).toEqual([]);
  });

  test("dit les séances du plan qui portent l'exercice, une fois chacune", () => {
    expect(exerciseSeances(c, "squat").map((s) => s.slug)).toEqual(["a"]);
    expect(exerciseSeances(c, "cercle").map((s) => s.slug)).toEqual(["tous"]);
    expect(exerciseSeances(c, "gainage")).toEqual([]);
  });
});

describe("variants", () => {
  test("lit plus facile et plus dur dans les notes", () => {
    const notes = [
      "Variantes et repères :",
      "- Plus facile : genoux au sol",
      "- Plus dur : pieds surélevés ; ou une jambe tendue",
      "- Garder le dos plat",
    ].join("\n");
    expect(variants(notes)).toEqual({
      easier: ["Genoux au sol"],
      harder: ["Pieds surélevés", "Une jambe tendue"],
    });
  });

  test("sépare les deux sur une même ligne et garde la précision", () => {
    expect(variants("- Plus facile, pour les talons : une cale ; plus dur : sans cale")).toEqual({
      easier: ["Pour les talons : une cale"],
      harder: ["Sans cale"],
    });
  });

  test("garde une suite de gestes entière", () => {
    expect(variants("Plus dur : glisser les mains ; le dos s'ouvre").harder).toEqual([
      "Glisser les mains ; le dos s'ouvre",
    ]);
  });

  test("rien à lire : deux listes vides", () => {
    expect(variants("Une note.")).toEqual({ easier: [], harder: [] });
  });
});

describe("toAsk", () => {
  const seance = (status?: "caution" | "paused") =>
    ({
      slug: "s",
      title: "S",
      daily: true,
      phases: [{ title: "Corps", steps: [{ id: "a", slug: "pont", label: "Pont", status }] }],
    }) as never;
  const pont = { slug: "pont", movement: "hanches" } as never;
  const c = (s: never) => ({ programme: null, seances: [s], exercises: [pont] });

  test("règle d'attente sur l'exercice ou son geste", () => {
    expect(toAsk(c(seance()), new Set())(pont)).toBe(false);
    expect(toAsk(c(seance()), new Set(["pont"]))(pont)).toBe(true);
    expect(toAsk(c(seance()), new Set(["hanches"]))(pont)).toBe(true);
  });
  test("étape en pause ou à surveiller", () => {
    expect(toAsk(c(seance("caution")), new Set())(pont)).toBe(true);
    expect(toAsk(c(seance("paused")), new Set())(pont)).toBe(true);
  });
});
