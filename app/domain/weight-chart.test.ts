import { expect, test } from "vitest";
import type { Objectif } from "./profil.ts";
import type { Repere } from "./reperes.ts";
import { CHART, weightChart, weightLines } from "./weight-chart.ts";

const test58 = { kind: "poids", lignes: [{ valeur: 59, libelle: "plafond 59" }] } as Repere;
const goal = { paliers: [59, 58, 56.5] } as Objectif;

test("lignes du test puis étapes de l'objectif, sans doublon ; la dernière est le but", () => {
  expect(weightLines(test58, goal)).toEqual([
    { kg: 59, text: "plafond 59", aim: false },
    { kg: 58, text: "étape 58", aim: false },
    { kg: 56.5, text: "but 56,5", aim: true },
  ]);
  expect(weightLines(null, null)).toEqual([]);
});

test("le temps est à l'échelle, le plus lourd en haut, le dernier point toujours nommé", () => {
  const { dots, marks } = weightChart(
    [
      { date: "2026-12-11", kg: 58 },
      { date: "2026-12-01", kg: 60 },
      { date: "2026-12-10", kg: 59 },
    ],
    [{ kg: 57, text: "but 57", aim: true }],
  );
  expect(dots.map((d) => d.date)).toEqual(["2026-12-01", "2026-12-10", "2026-12-11"]);
  expect(dots[0]!.x).toBe(CHART.left);
  expect(dots[1]!.x - dots[0]!.x).toBeGreaterThan(8 * (dots[2]!.x - dots[1]!.x));
  expect(dots[0]!.y).toBeLessThan(dots[2]!.y);
  expect(dots.map((d) => d.showDate)).toEqual([true, false, true]);
  expect(marks[0]!.y).toBeGreaterThan(dots[2]!.y);
});

test("une seule pesée, aucune, ou des lignes très proches : rien ne casse", () => {
  expect(weightChart([{ date: "2026-12-01", kg: 60 }], []).dots[0]).toMatchObject({ last: true });
  expect(weightChart([], []).dots).toEqual([]);
  const { marks } = weightChart(
    [{ date: "2026-12-01", kg: 90 }],
    [
      { kg: 58, text: "a", aim: false },
      { kg: 57.9, text: "b", aim: true },
    ],
  );
  expect(marks[1]!.textY - marks[0]!.textY).toBeGreaterThanOrEqual(17);
});
