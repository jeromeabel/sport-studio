import { describe, expect, test } from "vitest";
import { mainStep, planGrid, servesGoal, sorteOf, type PlanContext } from "./plan-grid.ts";
import type { Block, DayItem, Dose, Exercise, Programme, Seance, Step } from "./schema.ts";

const d = (sets: number, reps: number): Dose => ({ sets, reps });
const step = (id: string, dose?: Dose, more: Partial<Step> = {}): Step => ({
  id,
  label: `Geste ${id}`,
  ...(dose && { dose }),
  ...more,
});
const seance = (slug: string, body: Step[], more: Partial<Seance> = {}): Seance => ({
  slug,
  title: slug.toUpperCase(),
  notes: "",
  type: "renfo",
  phases: [
    { title: "Échauffement", steps: [step(`${slug}-chauffe`, d(1, 10))] },
    { title: "Corps", steps: body },
  ],
  ...more,
});
const A = seance("aaa", [step("a-un", d(3, 8)), step("a-deux", d(2, 10))]);
const B = seance("bbb", [step("b-un", d(3, 5))], { type: "souplesse" });

type Weeks = Partial<Block> & Pick<Block, "days">;
const context = (
  blocks: Weeks[],
  seances: Seance[] = [A, B],
  more: { exercises?: Exercise[]; programme?: Partial<Programme> } = {},
): PlanContext => {
  const all = blocks.map((b) => ({ weeks: 1, changes: [], ...b }));
  return {
    seances,
    exercises: more.exercises ?? [],
    programme: {
      slug: "plan",
      name: "Plan",
      start: "2030-01-07",
      weeks: all.reduce((n, b) => n + b.weeks, 0),
      goal: "",
      rules: [],
      notes: "",
      blocks: all,
      ...more.programme,
    },
  };
};
const main = (slug: string): DayItem => ({ seance: slug, main: true });
const lundi = (...items: DayItem[]): Block["days"] => ({ lun: { items } });
const change = (dose: Dose, s = "a-un", slug = "aaa") => ({ seance: slug, step: s, dose });
const row = (c: PlanContext) => planGrid(c).rows[0]!;
const spans = (c: PlanContext) =>
  row(c).bands.flatMap((b) => b.cells.map((x) => [x.from, x.to, x.text, x.up]));

describe("bandes et cases", () => {
  test("six semaines pareilles : une bande, une case", () => {
    const { rows } = planGrid(context([{ weeks: 6, days: lundi(main("aaa")) }]));
    expect(rows.map((r) => r.day)).toEqual(["lun", "mar", "mer", "jeu", "ven", "sam", "dim"]);
    expect(rows[0]!.bands).toHaveLength(1);
    expect(rows[0]!.bands[0]).toMatchObject({ from: 1, to: 6, title: "AAA", sorte: "force" });
    expect(rows[0]!.sortes).toEqual(["force"]);
    expect(rows[0]!.bands[0]!.cells).toEqual([
      {
        from: 1,
        to: 6,
        text: "3 × 8",
        up: false,
        parts: [{ text: "3 × 8", what: "Geste a-un" }],
      },
    ]);
  });

  test("les doses découpent la bande, ↗ au-dessus de tout ce qui précède", () => {
    const days = lundi(main("aaa"));
    const c = context([
      { weeks: 2, days },
      { weeks: 2, days, changes: [change(d(4, 8))] },
      { days, changes: [change(d(3, 8))] },
      { days, changes: [change(d(5, 8))] },
    ]);
    expect(spans(c)).toEqual([
      [1, 2, "3 × 8", false],
      [3, 4, "4 × 8", true],
      [5, 5, "3 × 8", false],
      [6, 6, "5 × 8", true],
    ]);
    expect(planGrid(c).roles).toEqual([
      "Départ",
      "Pareil",
      "On monte",
      "Pareil",
      "On allège",
      "On monte",
    ]);
  });

  test("revenir à une dose déjà faite ne monte pas", () => {
    const days = lundi(main("aaa"));
    const c = context([
      { days },
      { days, changes: [change(d(2, 8))] },
      { days, changes: [change(d(3, 8))] },
    ]);
    expect(spans(c).map((x) => x[3])).toEqual([false, false, false]);
  });

  test("autre séance en semaine 3 : trois bandes, « On change »", () => {
    const c = context([
      { weeks: 2, days: lundi(main("aaa")) },
      { days: lundi(main("bbb")) },
      { days: lundi(main("aaa")) },
    ]);
    expect(row(c).bands.map((b) => [b.from, b.to, b.title])).toEqual([
      [1, 2, "AAA"],
      [3, 3, "BBB"],
      [4, 4, "AAA"],
    ]);
    expect(row(c).sortes).toEqual(["force", "souplesse"]);
    expect(planGrid(c).roles[2]).toBe("On change");
  });

  test("deux séances le même jour : une bande, sorte de la principale", () => {
    const c = context([{ weeks: 3, days: lundi({ seance: "aaa" }, main("bbb")) }]);
    expect(row(c).bands).toHaveLength(1);
    expect(row(c).bands[0]).toMatchObject({ title: "AAA + BBB", sorte: "souplesse" });
    expect(row(c).bands[0]!.items).toHaveLength(2);
    expect(row(c).bands[0]!.cells[0]!.text).toBe("3 × 8 · 3 × 5");
  });

  test("jour vide : « Repos », sans sorte ni texte", () => {
    const vide = planGrid(context([{ weeks: 3, days: lundi(main("aaa")) }])).rows[1]!;
    expect(vide.sortes).toEqual([]);
    expect(vide.bands).toMatchObject([
      { from: 1, to: 3, items: [], title: "Repos", sorte: null, cells: [{ text: null }] },
    ]);
  });

  test("séance introuvable : son slug, sans exception", () => {
    expect(row(context([{ days: lundi(main("perdue")) }])).bands[0]).toMatchObject({
      title: "perdue",
      sorte: null,
    });
  });
});

describe("activité", () => {
  const velo = (minutes?: [number, number]): DayItem => ({
    activity: "velo",
    label: "Vélo",
    main: true,
    ...(minutes && { minutes }),
  });

  test("minutes affichées ; sans minutes, pas de texte", () => {
    expect(row(context([{ days: lundi(velo([35, 40])) }])).bands[0]!.cells[0]!.text).toBe(
      "35–40 min",
    );
    expect(row(context([{ days: lundi(velo([30, 30])) }])).bands[0]!.cells[0]!.text).toBe("30 min");
    expect(row(context([{ days: lundi(velo()) }])).bands[0]!.cells[0]!.text).toBeNull();
  });

  test("les minutes changent la case, pas la bande", () => {
    const c = context([{ days: lundi(velo([20, 25])) }, { days: lundi(velo([25, 30])) }]);
    expect(row(c).bands).toHaveLength(1);
    expect(spans(c)).toEqual([
      [1, 1, "20–25 min", false],
      [2, 2, "25–30 min", true],
    ]);
    expect(planGrid(c).roles).toEqual(["Départ", "On monte"]);
  });

  test("une activité est du souffle", () => {
    expect(sorteOf(velo(), context([{ days: {} }]))).toBe("souffle");
  });
});

describe("sorte", () => {
  const exo = (slug: string, type: Exercise["type"]) => ({ slug, type }) as Exercise;
  const of = (s: Seance, exercises: Exercise[] = []) =>
    sorteOf(main(s.slug), context([{ days: {} }], [s], { exercises }));

  test.each([
    ["cardio", "souffle"],
    ["renfo", "force"],
    ["equilibre", "force"],
    ["mobilite", "souplesse"],
    ["souplesse", "souplesse"],
  ] as const)("type %s → %s", (type, sorte) => {
    expect(of(seance("sss", [], { type }))).toBe(sorte);
  });

  test("bureau ou sans type : la sorte la plus fréquente du corps", () => {
    const body = [
      step("un-un", undefined, { slug: "e1" }),
      step("un-deux", undefined, { slug: "e2" }),
      step("un-trois", undefined, { slug: "e2" }),
    ];
    const exos = [exo("e1", "renfo"), exo("e2", "mobilite")];
    expect(of(seance("sss", body, { type: "bureau" }), exos)).toBe("souplesse");
    expect(of(seance("sss", body, { type: undefined }), exos)).toBe("souplesse");
    expect(of(seance("sss", [], { type: "bureau" }))).toBeNull();
  });
});

describe("mainStep", () => {
  const days = lundi(main("aaa"));

  test("l'étape qui change le plus de fois", () => {
    const c = context([
      { days, changes: [change(d(4, 8))] },
      { days, changes: [change(d(2, 12), "a-deux")] },
      { days, changes: [change(d(3, 12), "a-deux")] },
    ]);
    expect(mainStep(A, c)).toEqual({ step: "a-deux", kind: "dose" });
  });

  test("égalité : la première du corps", () => {
    expect(mainStep(A, context([{ weeks: 3, days }]))).toEqual({ step: "a-un", kind: "dose" });
  });

  test("jamais une étape d'échauffement", () => {
    const c = context([{ days }, { days, changes: [change(d(2, 10), "aaa-chauffe")] }]);
    expect(mainStep(A, c)?.step).toBe("a-un");
  });

  test("changement sur une étape absente ou en pause : ignoré", () => {
    const P = seance("aaa", [
      step("a-pause", d(3, 8), { status: "paused" }),
      step("a-un", d(3, 8)),
    ]);
    const c = context(
      [
        { days },
        { days, changes: [change(d(4, 8), "a-pause"), change(d(4, 8), "disparue")] },
        { days, changes: [change(d(5, 8), "a-pause"), change(d(5, 8), "a-un", "perdue")] },
      ],
      [P],
    );
    expect(mainStep(P, c)).toEqual({ step: "a-un", kind: "dose" });
    expect(spans(c)).toEqual([[1, 3, "3 × 8", false]]);
    expect(planGrid(c).roles).toEqual(["Départ", "Pareil", "Pareil"]);
  });

  test("rien dans le corps : null", () => {
    const vide = seance("aaa", []);
    expect(mainStep(vide, context([{ days }], [vide]))).toBeNull();
  });

  test("étape d'un autre jour : jamais celle du jour montré", () => {
    const S = seance("aaa", [
      step("a-mardi", d(3, 8), { days: ["mar"] }),
      step("a-lundi", d(2, 6), { days: ["lun"] }),
    ]);
    const c = context(
      [{ days: { lun: { items: [main("aaa")] }, mar: { items: [main("aaa")] } } }],
      [S],
    );
    const cells = planGrid(c)
      .rows.slice(0, 2)
      .map((r) => r.bands[0]!.cells[0]!.text);
    expect(cells).toEqual(["2 × 6", "3 × 8"]);
  });

  test("phase en tours : le nombre de tours de la semaine", () => {
    const T = seance("aaa", [], {
      phases: [
        {
          title: "Corps",
          rounds: { count: 4, between: 15, rest: 60 },
          steps: [step("t-un", { duration: 30 }), step("t-deux", { duration: 30 })],
        },
      ],
    });
    const c = context(
      [{ days }, { days, rounds: [{ seance: "aaa", step: "t-deux", count: 5 }] }],
      [T],
    );
    expect(mainStep(T, c)).toEqual({ step: "t-un", kind: "rounds" });
    expect(spans(c)).toEqual([
      [1, 1, "4 tours", false],
      [2, 2, "5 tours", true],
    ]);
  });
});

describe("textes de dose", () => {
  test.each([
    [{ sets: 3, reps: [8, 10] }, "3 × 8–10"],
    [{ sets: 2, hold: 30, rest: 60, side: true }, "2 × 30 s"],
    [{ duration: 300 }, "5 min"],
    [{ reps: 12 }, "12 rép."],
    [{ sets: 3 }, "3 séries"],
  ] as [Dose, string][])("%j → %s", (dose, text) => {
    const S = seance("aaa", [step("a-un", dose)]);
    expect(spans(context([{ days: lundi(main("aaa")) }], [S]))[0]![2]).toBe(text);
  });
});

describe("rôles", () => {
  test("une étape secondaire allégée : « On allège »", () => {
    const days = lundi(main("aaa"));
    const c = context([{ days }, { days, changes: [change(d(1, 10), "a-deux")] }]);
    expect(planGrid(c).roles).toEqual(["Départ", "On allège"]);
  });

  test("une séance en moins : « On allège »", () => {
    const deux = { ...lundi(main("aaa")), jeu: { items: [main("aaa")] } };
    expect(planGrid(context([{ days: deux }, { days: lundi(main("aaa")) }])).roles).toEqual([
      "Départ",
      "On allège",
    ]);
  });
});

test("tests rangés par semaine puis par jour", () => {
  const tests = [
    { week: 2, day: "jeu", repere: "r1" },
    { week: 2, day: "lun", repere: "r2" },
  ] as const;
  const c = context([{ weeks: 3, days: {} }], [A], { programme: { tests: [...tests] } });
  expect(planGrid(c).tests).toEqual([[], [tests[1], tests[0]], []]);
});

test("une séance de bilan : ses tests comptés, sans sorte, rangés avec les tests", () => {
  const bilan = seance("bilan", [
    step("t1", undefined, { repere: "r1" }),
    step("t2", undefined, { repere: "r2" }),
    step("t3", undefined, { repere: "r3", status: "paused" }),
  ]);
  const sam = { sam: { items: [main("bilan")] } };
  const tests = [{ week: 2, day: "lun", repere: "r1" }] as const;
  const c = context([{ days: {} }, { days: sam }], [A, bilan], {
    programme: { tests: [...tests] },
  });
  const grid = planGrid(c);
  const samedi = grid.rows[5]!;
  expect(samedi.bands[1]).toMatchObject({ sorte: null, cells: [{ text: "2 tests", up: false }] });
  expect(samedi.sortes).toEqual([]);
  expect(grid.tests).toEqual([[], [tests[0], { week: 2, day: "sam", bilan: "BILAN", count: 2 }]]);
});

test("un objectif vise une séance ou une activité", () => {
  const goal = { cibles: ["aaa", "velo"] };
  expect(servesGoal(main("aaa"), goal)).toBe(true);
  expect(servesGoal(main("bbb"), goal)).toBe(false);
  expect(servesGoal({ activity: "velo", label: "Vélo" }, goal)).toBe(true);
});

describe("réglages de la séance pour le plan", () => {
  const cell = (s: Seance) => row(context([{ days: lundi(main(s.slug)) }], [s])).bands[0]!;

  test("nom court et but de l'élément principal", () => {
    const band = cell({ ...A, plan: { court: "Haut du corps", but: "Pousser et tirer" } });
    expect(band).toMatchObject({ title: "Haut du corps", but: "Pousser et tirer" });
  });

  test("étape clé : sa dose et son mot, même si une autre étape change", () => {
    const s: Seance = { ...A, plan: { cle: ["a-deux"], mot: "pompes" } };
    const c = context(
      [{ days: lundi(main("aaa")) }, { days: lundi(main("aaa")), changes: [change(d(4, 8))] }],
      [s],
    );
    expect(row(c).bands[0]!.cells).toMatchObject([
      { from: 1, to: 2, text: "2 × 10", parts: [{ text: "2 × 10", what: "pompes" }] },
    ]);
    expect(mainStep(s, c)).toEqual({ step: "a-deux", kind: "dose" });
  });

  test("deux étapes clés de même effort : séries additionnées", () => {
    const reprise = (id: string, sets: number) => step(id, { sets, duration: 90 });
    const s = seance("box", [reprise("un", 2), reprise("deux", 3)], {
      plan: { cle: ["un", "deux"], mot: "de boxe" },
    });
    expect(cell(s).cells[0]!.parts).toEqual([{ text: "5 × 90 s", what: "de boxe" }]);
  });

  test("étape clé en pause : la case ne la montre pas", () => {
    const s = seance(
      "aaa",
      [step("a-un", d(3, 8)), step("a-deux", d(2, 10), { status: "paused" })],
      {
        plan: { cle: ["a-deux"], mot: "pompes" },
      },
    );
    expect(cell(s).cells[0]!.parts).toEqual([{ text: "3 × 8", what: "Geste a-un" }]);
  });

  test("un but sans étape clé : la durée de la séance cette semaine-là", () => {
    const s = seance("mob", [step("m", { duration: 600 })], { plan: { but: "Bouger" } });
    const c = context(
      [
        { days: lundi(main("mob")) },
        { days: lundi(main("mob")), changes: [change({ duration: 1200 }, "m", "mob")] },
      ],
      [s],
    );
    expect(spans(c)).toEqual([
      [1, 1, "11 min", false],
      [2, 2, "21 min", true],
    ]);
  });

  test("un but, des tours : les tours", () => {
    const s = seance("tour", [], { plan: { but: "En tours" } });
    s.phases[1] = {
      title: "Corps",
      rounds: { count: 3, between: 0, rest: 0 },
      steps: [step("t", { duration: 30 })],
    };
    expect(cell(s).cells[0]!.text).toBe("3 tours");
  });

  test("un bilan garde son nombre de tests, avec son nom court", () => {
    const s = seance("bil", [step("b", undefined, { repere: "pompes" })], {
      plan: { court: "Bilan", but: "Refaire les tests" },
    });
    const { rows, tests } = planGrid(context([{ days: lundi(main("bil")) }], [s]));
    expect(rows[0]!.bands[0]!.cells[0]!.text).toBe("1 test");
    expect(tests[0]).toEqual([{ week: 1, day: "lun", bilan: "Bilan", count: 1 }]);
  });
});

test("sortes du jour : celles de chaque séance prévue, sans la pause ni le bilan", () => {
  const pause = seance("pau", [step("p", d(1, 5))], { quick: true, type: "souplesse" });
  const bilan = seance("bil", [step("b", undefined, { repere: "pompes" })]);
  const items: DayItem[] = [
    { activity: "marche", label: "Marche", main: true },
    { seance: "aaa" },
    { seance: "pau" },
  ];
  const c = context([{ days: lundi(...items) }, { days: lundi(main("bil")) }], [A, pause, bilan]);
  expect(row(c).sortes).toEqual(["souffle", "force"]);
});
