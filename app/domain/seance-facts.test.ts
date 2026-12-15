import { describe, expect, test } from "vitest";
import { offersAlreadyDone, seanceFacts } from "./seance-facts.ts";

describe("seanceFacts", () => {
  test("durée, exercices, matériel dans cet ordre", () => {
    expect(seanceFacts({ minutes: 8, steps: 5, equipment: ["matelas"] })).toEqual([
      { id: "duree", value: "8 min", label: "Durée" },
      { id: "exercices", value: "5", label: "Exercices" },
      { id: "materiel", value: "Matelas", label: "Matériel" },
    ]);
  });
  test("seulement ce qui est connu", () => {
    expect(seanceFacts({ steps: 1, equipment: [] })).toEqual([
      { id: "exercices", value: "1", label: "Exercice" },
    ]);
    expect(seanceFacts({ steps: 0, equipment: [] })).toEqual([]);
  });
  test("plusieurs matériels : le premier dans l'ordre du domaine, « + N »", () => {
    const m = seanceFacts({ steps: 2, equipment: ["mur", "elastique", "chaise"] }).at(-1);
    expect(m?.value).toBe("Élastique + 2");
  });
});

describe("offersAlreadyDone", () => {
  const no = { quick: false, daily: false, secondary: false, main: false, done: false };
  test("pause : toujours (elle se compte)", () => {
    expect(offersAlreadyDone({ ...no, quick: true, done: true })).toBe(true);
  });
  test("chaque jour ou secondaire : tant que pas faite", () => {
    expect(offersAlreadyDone({ ...no, daily: true })).toBe(true);
    expect(offersAlreadyDone({ ...no, secondary: true })).toBe(true);
    expect(offersAlreadyDone({ ...no, daily: true, done: true })).toBe(false);
  });
  test("élément principal ou séance hors du jour : jamais", () => {
    expect(offersAlreadyDone({ ...no, daily: true, main: true })).toBe(false);
    expect(offersAlreadyDone(no)).toBe(false);
  });
});

test("tests comptés à part, après les exercices", () => {
  expect(seanceFacts({ steps: 3, tests: 2, equipment: [] })).toEqual([
    { id: "exercices", value: "3", label: "Exercices" },
    { id: "tests", value: "2", label: "Tests" },
  ]);
  expect(seanceFacts({ steps: 0, tests: 1, equipment: [] })).toEqual([
    { id: "tests", value: "1", label: "Test" },
  ]);
});
