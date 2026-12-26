import { describe, expect, test } from "vitest";
import type { PlanContext } from "./plan-grid.ts";
import type { Day, DayItem, Programme, Seance } from "./schema.ts";
import { seanceList, weekShown } from "./seance-list.ts";

const se = (slug: string, more: Partial<Seance> = {}): Seance => ({
  slug,
  title: slug,
  notes: "",
  type: "renfo",
  phases: [{ title: "Corps", steps: [{ id: "abc", label: "Pompes", dose: { duration: 600 } }] }],
  ...more,
});
type Week = Partial<Record<Day, DayItem[]>>;
/** Un bloc d'une semaine par entrée. */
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
const context = (programme: Programme, seances: Seance[]): PlanContext => ({
  programme,
  seances,
  exercises: [],
});
const S = (seance: string): DayItem => ({ seance });

describe("seanceList", () => {
  test("range les séances du plan par premier jour, le reste à part", () => {
    const w = { lun: [S("b")], jeu: [S("a")] };
    const list = seanceList(context(plan(w, w), [se("a"), se("b"), se("c")]));
    expect(list.inPlan.map((x) => x.name)).toEqual(["b", "a"]);
    expect(list.outside.map((x) => x.name)).toEqual(["c"]);
  });

  test("dit les jours en clair, sans les semaines quand toutes y sont", () => {
    const w = { lun: [S("a")], jeu: [S("a")] };
    expect(seanceList(context(plan(w, w), [se("a")])).inPlan[0]!.when).toBe("Lundi, jeudi");
  });

  test("dit les semaines quand la séance n'est pas partout", () => {
    const on = { mar: [S("a")] };
    const when = (...weeks: Week[]) =>
      seanceList(context(plan(...weeks), [se("a")])).inPlan[0]!.when;
    expect(when({}, on, on)).toBe("Mardi, semaines 2 à 3");
    expect(when({}, on)).toBe("Mardi, semaine 2");
    expect(when(on, {}, on)).toBe("Mardi, semaines 1 et 3");
  });

  test("un bilan se dit « Tests », sans famille d'effort", () => {
    const steps = [{ id: "t", repere: "pompes", label: "Pompes" }];
    const bilan = se("bilan", { phases: [{ title: "Tests", steps }] as never });
    const [a, b] = seanceList(
      context(plan({ lun: [S("a")], sam: [S("bilan")] }), [se("a"), bilan]),
    ).inPlan;
    expect([a!.tests, a!.sorte]).toEqual([false, "force"]);
    expect([b!.tests, b!.sorte]).toEqual([true, null]);
  });

  test("met la séance quotidienne en dernier, même non citée par le plan", () => {
    const list = seanceList(
      context(plan({ dim: [S("a")] }), [se("tous", { daily: true }), se("a")]),
    );
    expect(list.inPlan.map((x) => [x.name, x.when])).toEqual([
      ["a", "Dimanche"],
      ["tous", "Chaque jour"],
    ]);
    expect(list.outside).toEqual([]);
  });

  test("compte une activité une fois, avec ses minutes", () => {
    const velo = { activity: "velo", label: "Vélo", minutes: [30, 45] } as unknown as DayItem;
    const [x] = seanceList(context(plan({ sam: [velo], dim: [velo] }), [])).inPlan;
    expect(x).toMatchObject({ name: "Vélo", when: "Samedi, dimanche", minutes: "30 à 45 min" });
    expect(x!.slug).toBeNull();
  });

  test("donne la durée de la première semaine qui porte la séance", () => {
    expect(seanceList(context(plan({ lun: [S("a")] }), [se("a")])).inPlan[0]!.minutes).toMatch(
      /^\d+ min$/,
    );
  });

  test("ignore une séance citée mais disparue", () => {
    expect(seanceList(context(plan({ lun: [S("perdue")] }), [])).inPlan).toEqual([]);
  });

  test("sans plan, tout est hors du plan", () => {
    const list = seanceList({ programme: null, seances: [se("a")], exercises: [] });
    expect(list.inPlan).toEqual([]);
    expect(list.outside).toHaveLength(1);
  });
});

describe("weekShown", () => {
  const c = context(plan({}, { mar: [S("a")] }, { mar: [S("a")] }), [
    se("a"),
    se("tous", { daily: true }),
  ]);
  test("la semaine en cours si elle porte la séance, sinon la première", () => {
    expect(weekShown(c, "a", 3)).toBe(3);
    expect(weekShown(c, "a", 1)).toBe(2);
    expect(weekShown(c, "a", null)).toBe(2);
  });
  test("séance quotidienne : la semaine en cours, ou la première", () => {
    expect(weekShown(c, "tous", 2)).toBe(2);
    expect(weekShown(c, "tous", null)).toBe(1);
  });
  test("rien hors du plan", () => {
    expect(weekShown(c, "ailleurs", 1)).toBeNull();
  });
});
