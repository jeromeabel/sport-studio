import { expect, test } from "vitest";
import { bundleFixture } from "../test/fixtures/bundle.ts";
import { BundleSchema } from "./bundle.ts";
import type { Dose } from "./schema.ts";
import {
  deepEqualDose,
  doseText,
  effectiveDose,
  formatDose,
  minutesText,
  pickAdjustment,
  plannedDose,
  plannedRounds,
  pruneAdjustments,
  type Adjustment,
} from "./dose-view.ts";
import { buildPlan } from "./player.ts";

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
  expect(pruneAdjustments([adj, gone, stale], bundle, 1, "2026-11-23")).toEqual([adj]);
});
test("pruneAdjustments : changement de semaine abandonne l'ajustement périmé", () => {
  expect(pruneAdjustments([adj], bundle, 2, "2026-11-23")).toEqual([]);
  expect(pruneAdjustments([adj], bundle, null, "2026-11-23")).toEqual([adj]);
});
test("pruneAdjustments : étape sans dose, base null conservée", () => {
  const onNone: Adjustment = {
    seance: "renfo",
    step: "sans-dose",
    basedOn: null,
    dose: { reps: 5 },
  };
  expect(pruneAdjustments([onNone], bundle, 1, "2026-11-23")).toEqual([onNone]);
});

test("doseText : semaine 2 du programme, la dose change, le detail n'est plus vrai", () => {
  const detailed = {
    ...bundleFixture,
    seances: bundleFixture.seances.map((s) =>
      s.slug !== "renfo"
        ? s
        : {
            ...s,
            phases: s.phases.map((ph) => ({
              ...ph,
              steps: ph.steps.map((st) =>
                st.id === "pompes" ? { ...st, detail: "3 × 10 pompes" } : st,
              ),
            })),
          },
    ),
  };
  const at = (week: number) =>
    buildPlan({ bundle: detailed, seance: "renfo", day: "lun", week, adjustments: [] })[0]!;
  const view = (p: ReturnType<typeof at>) =>
    doseText({ detail: p.step.detail, dose: p.dose, base: p.step.dose, adjusted: p.adjusted });
  expect(view(at(1))).toBe("3 × 10 pompes");
  expect(view(at(2))).toBe("3 × 12 rép. · repos 60 s");
});

test("doseText : ajustée → dose formatée ; rien → vide ; sans dose effective → detail", () => {
  const dose = { sets: 2, reps: 8 };
  expect(doseText({ detail: "x", dose, base: { sets: 3, reps: 10 }, adjusted: true })).toBe(
    "2 × 8 rép.",
  );
  expect(doseText({ adjusted: false })).toBe("");
  expect(doseText({ detail: "x", base: dose, adjusted: false })).toBe("x");
  expect(doseText({ detail: "x", dose, base: dose, adjusted: false })).toBe("x");
});

test("pickAdjustment : daté du jour avant durable ; daté d'un autre jour ignoré", () => {
  const once: Adjustment = { ...adj, dose: { sets: 1, reps: 10, rest: 60 }, date: "2026-11-23" };
  expect(pickAdjustment([adj, once], "renfo", "pompes", "2026-11-23")).toBe(once);
  expect(pickAdjustment([once], "renfo", "pompes", "2026-11-24")).toBeUndefined();
  expect(pickAdjustment([adj, once], "renfo", "pompes", "2026-11-24")).toBe(adj);
});
test("pruneAdjustments : daté d'un autre jour élagué, durable gardé", () => {
  const old: Adjustment = { ...adj, date: "2026-11-22" };
  const now: Adjustment = { ...adj, date: "2026-11-23" };
  expect(pruneAdjustments([adj, old, now], bundle, 1, "2026-11-23")).toEqual([adj, now]);
});
test("buildPlan : un ajustement daté du jour s'applique", () => {
  const once: Adjustment = { ...adj, dose: { sets: 1, reps: 10, rest: 60 }, date: "2026-11-23" };
  const plan = buildPlan({
    bundle,
    seance: "renfo",
    day: "lun",
    week: 1,
    adjustments: [adj, once],
    today: "2026-11-23",
  });
  const step = plan.find((p) => p.step.id === "pompes")!;
  expect(step).toMatchObject({ adjusted: true, dose: { sets: 1 } });
  const later = buildPlan({
    bundle,
    seance: "renfo",
    day: "lun",
    week: 1,
    adjustments: [once],
    today: "2026-11-24",
  });
  expect(later.find((p) => p.step.id === "pompes")!.adjusted).toBe(false);
});

test("minutesText : fourchette, ou un seul nombre si les bornes sont égales", () => {
  expect(minutesText([35, 40])).toBe("35–40 min");
  expect(minutesText([30, 30])).toBe("30 min");
});

test("plannedRounds : tours de la semaine, sinon ceux de la séance", () => {
  const phase = {
    title: "Corps",
    rounds: { count: 3, between: 15, rest: 60 },
    steps: [{ id: "jab", label: "Jab" }],
  };
  const four = {
    ...bundle,
    programme: {
      ...bundle.programme!,
      schedule: bundle.programme!.schedule.map((w) =>
        w.week === 2 ? { ...w, rounds: { tours: { jab: 4 } } } : w,
      ),
    },
  };
  expect(plannedRounds(four, "tours", phase, 2)).toEqual({ count: 4, between: 15, rest: 60 });
  expect(plannedRounds(four, "tours", phase, 1)).toEqual(phase.rounds);
  expect(plannedRounds(four, "tours", phase, null)).toEqual(phase.rounds);
  // Bundle d'avant : aucun champ `rounds` dans les semaines.
  expect(plannedRounds(bundle, "tours", phase, 2)).toEqual(phase.rounds);
  expect(plannedRounds(four, "tours", { steps: phase.steps }, 2)).toBeUndefined();
});
