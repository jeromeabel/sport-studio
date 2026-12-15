import { describe, expect, it } from "vitest";
import { addWeeks } from "./programme.ts";
import {
  addBlock,
  applyCarry,
  doseAtBlock,
  nextProgramme,
  planCarryLevels,
  removeBlock,
  setBlockWeeks,
  setMain,
  withTotalWeeks,
} from "./programme-edit.ts";
import { ProgrammeFrontmatter, type Block, type Programme, type Seance } from "./schema.ts";

const seance = (): Seance => ({
  slug: "renfo",
  title: "Renfo",
  notes: "",
  phases: [
    {
      title: "Corps",
      steps: [
        { id: "abc123", slug: "planche", label: "Planche", dose: { sets: 2, hold: 30, rest: 60 } },
        { id: "def456", slug: "pont-fessier", label: "Pont", dose: { sets: 2, reps: 10 } },
        { id: "ghi789", label: "Marche" },
      ],
    },
  ],
});

const other = (): Seance => ({
  slug: "souple",
  title: "Souple",
  notes: "",
  phases: [{ title: "Calme", steps: [{ id: "zzz111", label: "Étirement", dose: { hold: 30 } }] }],
});

const days: Block["days"] = {
  lun: { items: [{ seance: "renfo" }, { activity: "velo", label: "Vélo" }] },
  mer: { items: [{ seance: "souple" }] },
};

const prog = (over: Partial<Programme> & Pick<Programme, "blocks">): Programme => ({
  slug: "p",
  name: "P",
  start: "2026-11-30",
  weeks: over.blocks.reduce((s, b) => s + b.weeks, 0),
  goal: "g",
  rules: [{ title: "Règle", items: ["un palier à la fois"] }],
  notes: "",
  ...over,
});

const twoBlocks = (): Programme =>
  prog({
    blocks: [
      { weeks: 2, days, changes: [] },
      {
        weeks: 2,
        days,
        changes: [{ seance: "renfo", step: "abc123", dose: { sets: 2, hold: 40, rest: 60 } }],
      },
    ],
  });

describe("planCarryLevels", () => {
  it("refuse tant que le programme est en cours", () => {
    const p = twoBlocks();
    const plan = planCarryLevels(p, [seance(), other()], [], "2026-12-15");
    expect(plan.allowed).toBe(false);
    if (!plan.allowed) {
      expect(plan.reason).toBe(
        "programme en cours jusqu'au 27/12 : le téléphone sauterait au niveau final",
      );
    }
    expect(planCarryLevels(p, [seance()], [], "2026-12-27").allowed).toBe(false);
  });

  it("permis à la fin : planche hold 30 → 40", () => {
    const p = twoBlocks();
    const plan = planCarryLevels(p, [seance(), other()], [], addWeeks(p.start, p.weeks));
    expect(plan).toEqual({
      allowed: true,
      updates: [
        {
          seance: "renfo",
          step: "abc123",
          before: { sets: 2, hold: 30, rest: 60 },
          after: { sets: 2, hold: 40, rest: 60 },
        },
      ],
      affected: [],
    });
  });

  it("omet une étape dont la dose finale égale déjà la base", () => {
    const p = twoBlocks();
    const s = seance();
    s.phases[0]!.steps[0]!.dose = { rest: 60, hold: 40, sets: 2 };
    const plan = planCarryLevels(p, [s], [], "2027-01-04");
    expect(plan).toEqual({ allowed: true, updates: [], affected: [] });
  });

  it("liste les autres programmes dont les doses résolues changent", () => {
    const p = twoBlocks();
    const user = prog({ slug: "suite", blocks: [{ weeks: 1, days, changes: [] }] });
    const unrelated = prog({
      slug: "souple-seul",
      blocks: [{ weeks: 1, days: { mer: { items: [{ seance: "souple" }] } }, changes: [] }],
    });
    const plan = planCarryLevels(p, [seance(), other()], [p, user, unrelated], "2027-01-04");
    expect(plan.allowed && plan.affected).toEqual(["suite"]);
  });

  it("programme sans change : aucune mise à jour", () => {
    const p = prog({ blocks: [{ weeks: 2, days, changes: [] }] });
    const plan = planCarryLevels(p, [seance()], [], "2027-01-04");
    expect(plan).toEqual({ allowed: true, updates: [], affected: [] });
  });
});

describe("applyCarry", () => {
  it("rend seulement les séances touchées, sans muter l'entrée", () => {
    const input = [seance(), other()];
    const copy = structuredClone(input);
    const after = { sets: 2, hold: 40, rest: 60 };
    const out = applyCarry(input, [{ seance: "renfo", step: "abc123", after }]);
    expect(input).toEqual(copy);
    expect(out.map((s) => s.slug)).toEqual(["renfo"]);
    expect(out[0]!.phases[0]!.steps[0]!.dose).toEqual(after);
    expect(out[0]!.phases[0]!.steps[0]!.dose).not.toBe(after);
    expect(out[0]!.phases[0]!.steps[1]!.dose).toEqual({ sets: 2, reps: 10 });
  });
});

describe("doseAtBlock", () => {
  it("cumule les blocs : bloc 3 = base + changes 2 et 3", () => {
    const p = prog({
      blocks: [
        { weeks: 1, days, changes: [] },
        { weeks: 1, days, changes: [{ seance: "renfo", step: "abc123", dose: { hold: 40 } }] },
        { weeks: 1, days, changes: [{ seance: "renfo", step: "def456", dose: { reps: 12 } }] },
      ],
    });
    const s = [seance()];
    expect(doseAtBlock(p, s, 0, "renfo", "abc123")).toEqual({ sets: 2, hold: 30, rest: 60 });
    expect(doseAtBlock(p, s, 1, "renfo", "abc123")).toEqual({ hold: 40 });
    expect(doseAtBlock(p, s, 2, "renfo", "abc123")).toEqual({ hold: 40 });
    expect(doseAtBlock(p, s, 2, "renfo", "def456")).toEqual({ reps: 12 });
    expect(doseAtBlock(p, s, 1, "renfo", "def456")).toEqual({ sets: 2, reps: 10 });
    expect(doseAtBlock(p, s, 2, "renfo", "ghi789")).toBeUndefined();
  });
});

describe("nextProgramme", () => {
  it("commence le lundi suivant la fin, reprend le dernier bloc sans changes", () => {
    const p = twoBlocks();
    const next = nextProgramme(p, "Suite");
    expect(next.start).toBe("2026-12-28");
    expect(next.name).toBe("Suite");
    expect(next.goal).toBe("g");
    expect(next.rules).toEqual(p.rules);
    expect(next.rules).not.toBe(p.rules);
    expect(next.blocks).toEqual([{ weeks: 2, days, changes: [] }]);
    expect(next.blocks[0]!.days).not.toBe(p.blocks[1]!.days);
    expect(next.weeks).toBe(2);
    expect(ProgrammeFrontmatter.safeParse(next).success).toBe(true);
  });
});

describe("blocs", () => {
  it("withTotalWeeks recalcule le total", () => {
    const p = { ...twoBlocks(), weeks: 9 };
    expect(withTotalWeeks(p).weeks).toBe(4);
  });

  it("withTotalWeeks laisse tomber les tests des semaines retirées", () => {
    const p = {
      ...twoBlocks(),
      tests: [
        { week: 1, day: "lun" as const, repere: "a" },
        { week: 4, day: "lun" as const, repere: "a" },
      ],
    };
    const cut = withTotalWeeks({ ...p, blocks: p.blocks.slice(0, 1) });
    expect(cut.tests).toEqual([p.tests[0]]);
    const all = withTotalWeeks({ ...p, blocks: [{ ...p.blocks[0]!, weeks: 1 }] });
    expect(all.tests).toEqual([p.tests[0]]);
    expect(
      withTotalWeeks({ ...p, tests: [p.tests[1]!], blocks: [p.blocks[0]!] }),
    ).not.toHaveProperty("tests");
    expect(withTotalWeeks(p).tests).toEqual(p.tests);
  });

  it("addBlock copie la semaine type du dernier bloc", () => {
    const p = twoBlocks();
    const next = addBlock(p);
    expect(next.blocks).toHaveLength(3);
    expect(next.blocks[2]).toEqual({ weeks: 1, days, changes: [] });
    expect(next.blocks[2]!.days).not.toBe(p.blocks[1]!.days);
    expect(next.weeks).toBe(5);
    expect(p.blocks).toHaveLength(2);
  });

  it("removeBlock retire un bloc, refuse le dernier restant", () => {
    const p = twoBlocks();
    const next = removeBlock(p, 1);
    expect(next.blocks).toHaveLength(1);
    expect(next.weeks).toBe(2);
    expect(removeBlock(next, 0)).toBe(next);
  });

  const withTests = (): Programme => ({
    ...twoBlocks(),
    blocks: [
      { weeks: 2, days, changes: [] },
      { weeks: 2, days, changes: [] },
      { weeks: 1, days, changes: [] },
    ],
    weeks: 5,
    tests: [
      { week: 1, day: "lun", repere: "a" },
      { week: 3, day: "lun", repere: "b" },
      { week: 5, day: "lun", repere: "c" },
    ],
  });

  it("removeBlock au milieu : tests du bloc retiré tombés, suivants décalés", () => {
    const next = removeBlock(withTests(), 1);
    expect(next.weeks).toBe(3);
    expect(next.tests).toEqual([
      { week: 1, day: "lun", repere: "a" },
      { week: 3, day: "lun", repere: "c" },
    ]);
  });

  it("setBlockWeeks : allonger décale les tests d'après, raccourcir fait tomber ceux coupés", () => {
    const longer = setBlockWeeks(withTests(), 0, 3);
    expect(longer.weeks).toBe(6);
    expect(longer.tests?.map((t) => t.week)).toEqual([1, 4, 6]);
    const shorter = setBlockWeeks(withTests(), 1, 1);
    expect(shorter.weeks).toBe(4);
    expect(shorter.tests?.map((t) => t.week)).toEqual([1, 3, 4]);
    const cut = setBlockWeeks(withTests(), 0, 1);
    expect(cut.tests?.map((t) => t.week)).toEqual([1, 2, 4]);
  });
});

describe("setMain", () => {
  const mains = (p: ProgrammeFrontmatter) =>
    p.blocks[0]!.days.lun!.items.map((i) => i.main === true);

  it("un seul principal par jour ; recliquer le retire", () => {
    const p = twoBlocks();
    const a = setMain(p, 0, "lun", 0);
    expect(mains(a)).toEqual([true, false]);
    const b = setMain(a, 0, "lun", 1);
    expect(mains(b)).toEqual([false, true]);
    expect(b.blocks[0]!.days.lun!.items.every((i) => i.main !== false)).toBe(true);
    const c = setMain(b, 0, "lun", 1);
    expect(mains(c)).toEqual([false, false]);
    expect(mains(p)).toEqual([false, false]);
    expect(b.blocks[1]!.days.lun!.items.some((i) => i.main)).toBe(false);
  });

  it("jour absent : inchangé", () => {
    const p = twoBlocks();
    expect(setMain(p, 0, "dim", 0)).toBe(p);
  });
});
