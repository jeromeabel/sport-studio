import { describe, expect, it } from "vitest";
import { estimateMinutes } from "./minutes.ts";
import type { Dose, Step } from "./schema.ts";

const step: Step = { id: "a", label: "A", dose: { reps: 10 } };
const noDose: Step = { id: "n", label: "N" };
const seanceOf = (steps: Step[]) => ({ phases: [{ title: "Corps", steps }] });
const one = (dose: Dose) => seanceOf([{ id: "a", label: "A", dose }]);

describe("estimateMinutes", () => {
  it("séries et repos", () => {
    expect(estimateMinutes(one({ sets: 3, reps: 10, rest: 60 }))).toBe(4); // 90 + 120 + 15 = 225 s
  });
  it("tenue des deux côtés", () => {
    expect(estimateMinutes(one({ sets: 2, hold: 30, side: true }))).toBe(3); // 120 + 15 = 135 s
  });
  it("tenue avec repos : le temps de se replacer est pris dessus", () => {
    expect(estimateMinutes(one({ sets: 4, hold: 30, rest: 30 }))).toBe(4); // 120 + 90 + 15 = 225 s
    expect(estimateMinutes(one({ sets: 4, reps: 10, rest: 30 }))).toBe(4); // 120 + 90 + 15 = 225 s
  });
  it("intervalle : borne basse", () => {
    expect(estimateMinutes(one({ reps: [8, 12] }))).toBe(1); // 24 + 15
  });
  it("durée longue", () => {
    expect(estimateMinutes(one({ duration: [300, 400] }))).toBe(6); // 315 s
  });
  it("jamais moins d'une minute", () => {
    expect(estimateMinutes({ phases: [{ title: "Corps", steps: [] }] })).toBe(1);
    expect(estimateMinutes(seanceOf([{ ...step, status: "paused" }]))).toBe(1);
  });
  it("étape sans dose : forfait", () => {
    expect(estimateMinutes(seanceOf([noDose, noDose, noDose]))).toBe(3); // 3 × 45 = 135 s
    expect(estimateMinutes(one({}))).toBe(1);
    expect(Number.isFinite(estimateMinutes(seanceOf([noDose])))).toBe(true);
  });
  it("étape en pause ignorée dans la somme", () => {
    expect(estimateMinutes(seanceOf([noDose, { ...noDose, id: "p", status: "paused" }]))).toBe(1);
  });
});
