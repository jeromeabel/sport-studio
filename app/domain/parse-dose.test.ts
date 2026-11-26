import { describe, expect, it } from "vitest";
import { Dose } from "./schema";
import { parseDose } from "./parse-dose";

const table: [string, string | undefined, Dose | undefined][] = [
  ["complètes · 3 × 12", "repos 60 s entre séries", { sets: 3, reps: 12, rest: 60 }],
  ["2 × 30 s / côté", undefined, { sets: 2, hold: 30, side: true }],
  ["30 s / côté", undefined, { hold: 30, side: true }],
  ["10 rép.", undefined, { reps: 10 }],
  ["genou, pivot, extension · 5 / côté", undefined, { reps: 5, side: true }],
  ["1 min, sur place", undefined, { duration: 60 }],
  ["45 à 60 min, on peut parler", undefined, { duration: [2700, 3600] }],
  ["20 rép. ou 4–5 × 30 s", undefined, { reps: 20 }],
  ["2 × 45 s, +5 s/sem → 60 s", undefined, { sets: 2, hold: 45 }],
  ["fiche kiné", undefined, undefined],
  ["4-5 × 30 s", undefined, { sets: [4, 5], hold: 30 }],
  ["10 rép.", "repos 60 s", { reps: 10 }],
];

describe("parseDose", () => {
  it.each(table)("%s", (detail, subtitle, expected) => {
    expect(parseDose(detail, subtitle)).toEqual(expected);
  });

  it("ne produit que des doses valides", () => {
    for (const [detail, subtitle] of table) {
      const dose = parseDose(detail, subtitle);
      if (dose !== undefined) expect(Dose.safeParse(dose).success).toBe(true);
    }
  });
});
