import { expect, test } from "vitest";
import { bundleFixture } from "../test/fixtures/bundle";
import { BundleSchema } from "./bundle";
import type { Dose } from "./schema";
import {
  deepEqualDose,
  effectiveDose,
  formatDose,
  plannedDose,
  pruneAdjustments,
  type Adjustment,
} from "./dose-view";

const bundle = bundleFixture;

test("la fixture est un bundle valide", () => {
  expect(BundleSchema.safeParse(bundle).success).toBe(true);
});

test.each<[Dose, string]>([
  [{ sets: 3, reps: 10, rest: 60 }, "3 × 10 rép. · repos 60 s"],
  [{ sets: 3, hold: 30, side: true }, "3 × 30 s par côté"],
  [{ reps: [8, 12] }, "8–12 rép."],
  [{ duration: 600 }, "10 min"],
  [{ duration: 90 }, "90 s"],
  [{ reps: 10, hold: 3 }, "10 rép. · tenu 3 s"],
  [{}, ""],
])("formatDose(%j) = %s", (dose, text) => expect(formatDose(dose)).toBe(text));

test("plannedDose : dose résolue de la semaine, sinon base de l'étape", () => {
  expect(plannedDose(bundle, "renfo", "pompes", 2)).toEqual({ sets: 3, reps: 12, rest: 60 });
  expect(plannedDose(bundle, "renfo", "pompes", null)).toEqual({ sets: 3, reps: 10, rest: 60 });
});
test("plannedDose : jamais la dose de l'exercice", () => {
  expect(plannedDose(bundle, "renfo", "sans-dose", 1)).toBeUndefined();
  expect(plannedDose(bundle, "renfo", "sans-dose", null)).toBeUndefined();
});
test("plannedDose : sans programme, base de l'étape", () => {
  expect(plannedDose({ ...bundle, programme: null }, "renfo", "pompes", 2)).toEqual({
    sets: 3,
    reps: 10,
    rest: 60,
  });
});

test("deepEqualDose : ordre des clés, intervalles, null et undefined", () => {
  expect(deepEqualDose({ rest: 60, reps: 10 }, { reps: 10, rest: 60 })).toBe(true);
  expect(deepEqualDose({ reps: [8, 12] }, { reps: [8, 12] })).toBe(true);
  expect(deepEqualDose({ reps: [8, 12] }, { reps: [8, 10] })).toBe(false);
  expect(deepEqualDose({ reps: 10 }, { reps: [10, 12] })).toBe(false);
  expect(deepEqualDose(null, undefined)).toBe(true);
  expect(deepEqualDose(undefined, undefined)).toBe(true);
  expect(deepEqualDose({ reps: 10 }, null)).toBe(false);
  expect(deepEqualDose({ reps: 10 }, { reps: 10, rest: 60 })).toBe(false);
});

const adj: Adjustment = {
  seance: "renfo",
  step: "pompes",
  basedOn: { sets: 3, reps: 10, rest: 60 },
  dose: { sets: 2, reps: 10, rest: 60 },
};

test("ajustement appliqué tant que la base n'a pas bougé", () => {
  expect(effectiveDose({ rest: 60, reps: 10, sets: 3 }, adj)).toEqual({
    dose: adj.dose,
    adjusted: true,
  });
  expect(effectiveDose({ sets: 3, reps: 12, rest: 60 }, adj)).toEqual({
    dose: { sets: 3, reps: 12, rest: 60 },
    adjusted: false,
  });
  expect(effectiveDose({ sets: 3, reps: 12, rest: 60 }, undefined)).toEqual({
    dose: { sets: 3, reps: 12, rest: 60 },
    adjusted: false,
  });
});
test("effectiveDose : base null et étape sans dose", () => {
  const onNone: Adjustment = { ...adj, basedOn: null };
  expect(effectiveDose(undefined, onNone)).toEqual({ dose: adj.dose, adjusted: true });
  expect(effectiveDose({ reps: 5 }, onNone).adjusted).toBe(false);
});

test("pruneAdjustments : étape disparue ou dose résolue changée → abandonné", () => {
  const gone: Adjustment = { ...adj, step: "disparue" };
  const stale: Adjustment = { ...adj, basedOn: { sets: 3, reps: 8, rest: 60 } };
  expect(pruneAdjustments([adj, gone, stale], bundle, 1)).toEqual([adj]);
});
test("pruneAdjustments : changement de semaine abandonne l'ajustement périmé", () => {
  expect(pruneAdjustments([adj], bundle, 2)).toEqual([]);
  expect(pruneAdjustments([adj], bundle, null)).toEqual([adj]);
});
test("pruneAdjustments : étape sans dose, base null conservée", () => {
  const onNone: Adjustment = {
    seance: "renfo",
    step: "sans-dose",
    basedOn: null,
    dose: { reps: 5 },
  };
  expect(pruneAdjustments([onNone], bundle, 1)).toEqual([onNone]);
});
