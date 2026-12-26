import { describe, expect, test } from "vitest";
import { paneQuery, readPane, strengthDays, type Pane } from "./plan-page";
import { planProgramme, planState } from "./plan-fixture";

const context = (programme: object = {}) => {
  const { studio } = planState();
  return {
    programme: planProgramme(programme) as never,
    seances: studio.seances,
    exercises: studio.exercises,
  };
};

describe("volet dans l'adresse", () => {
  test("un jour s'écrit en toutes lettres", () => {
    expect(readPane({ volet: "jour", semaine: "3", jour: "mardi" }, 6)).toEqual({
      kind: "jour",
      week: 3,
      day: "mar",
    });
  });

  test.each([
    [{ volet: "jour", semaine: "9", jour: "mardi" }],
    [{ volet: "jour", semaine: "0", jour: "mardi" }],
    [{ volet: "jour", semaine: "1.5", jour: "mardi" }],
    [{ volet: "jour", semaine: "3", jour: "mar" }],
    [{ volet: "jour", semaine: "3", jour: "constructor" }],
    [{ volet: "jour", semaine: ["3", "4"], jour: "mardi" }],
    [{ volet: "jour" }],
    [{ volet: "autre" }],
    [{}],
  ])("%o : pas de volet", (query) => {
    expect(readPane(query, 6)).toBeNull();
  });

  test.each<[Pane]>([
    [{ kind: "jour", week: 2, day: "dim" }],
    [{ kind: "regles" }],
    [{ kind: "reglages" }],
    [null],
  ])("aller-retour de %o", (pane) => {
    expect(readPane(paneQuery(pane), 6)).toEqual(pane);
  });
});

describe("strengthDays", () => {
  test("les jours où un muscle fait de la force, au moins une semaine sur deux", () => {
    const groups = strengthDays(context());
    expect(groups[0]).toEqual({ count: 1, muscles: [{ muscle: "poitrine", days: ["mar"] }] });
    expect(groups.at(-1)!.count).toBe(0);
  });

  test("une séance présente une semaine sur quatre ne compte pas", () => {
    const { blocks } = planProgramme();
    const days = blocks[0]!.days;
    const groups = strengthDays(
      context({
        tests: [],
        blocks: [
          { weeks: 3, days: { jeu: days.jeu }, changes: [] },
          { weeks: 1, days: { mar: days.mar }, changes: [] },
        ],
      }),
    );
    expect(groups.map((g) => g.count)).toEqual([0]);
  });
});
