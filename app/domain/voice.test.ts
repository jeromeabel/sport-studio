import { describe, expect, test } from "vitest";
import { buildSegments, type PlanStep, type PlayerState } from "./player";
import type { Dose } from "./schema";
import { pickFrenchVoice, spokenDose, spokenLine, spokenTime, unabbreviate } from "./voice";

const step = (label: string, dose?: Dose, o: Partial<PlanStep> = {}): PlanStep => ({
  step: { id: label, label },
  phase: "Corps",
  adjusted: false,
  caution: false,
  segments: buildSegments(dose),
  ...(dose && { dose }),
  ...o,
});
/** Tout ce qui se dit en déroulant une étape, segment par segment. */
const all = (plan: PlanStep[], stepIndex = 0) =>
  plan[stepIndex]!.segments.map((g, segmentIndex) => [
    g.kind,
    spokenLine(plan, { stepIndex, segmentIndex, finished: false } as PlayerState),
  ]);

test("spokenTime : secondes et minutes en mots", () => {
  expect([1, 45, 60, 90, 120].map((n) => spokenTime(n))).toEqual([
    "1 seconde",
    "45 secondes",
    "1 minute",
    "1 minute 30",
    "2 minutes",
  ]);
  expect(spokenTime([20, 30])).toBe("20 à 30 secondes");
  expect(spokenTime([300, 600])).toBe("5 à 10 minutes");
});

test("spokenDose : sans abréviation", () => {
  expect(spokenDose({ sets: 3, reps: [8, 10], side: true, rest: 60 })).toBe(
    "3 séries de 8 à 10 répétitions par côté",
  );
  expect(spokenDose({ sets: 1, hold: 30 })).toBe("30 secondes");
  expect(spokenDose({ reps: 5, hold: 3 })).toBe("5 répétitions, tenir 3 secondes");
  expect(spokenDose(undefined)).toBe("");
  expect(spokenDose({ sets: 2 })).toBe("");
});

describe("spokenLine", () => {
  test("tenue par côté : nom, dose et côté au début, puis changement, repos et suite", () => {
    const lines = all([step("Fente", { sets: 2, hold: 30, side: true, rest: 60 })]);
    expect(lines[0]).toEqual(["start", "Fente. 2 séries de 30 secondes par côté. Côté gauche."]);
    expect(lines.filter(([k]) => k === "work" || k === "prep").every(([, t]) => t === "")).toBe(
      true,
    );
    expect(lines.find(([k]) => k === "switch")![1]).toBe("Changer de côté. Côté droit.");
    expect(lines.find(([k]) => k === "rest")![1]).toBe(
      "Repos, 50 secondes. Ensuite, série 2 sur 2, côté gauche.",
    );
  });
  test("répétitions par côté : le côté se dit à chaque passage, une seule fois", () => {
    const lines = all([step("Pont", { sets: 2, reps: 10, side: true, rest: 45 })]);
    expect(lines.map(([, t]) => t)).toEqual([
      "Pont. 2 séries de 10 répétitions par côté. Côté gauche.",
      "Côté droit.",
      "Repos, 45 secondes. Ensuite, série 2 sur 2, côté gauche.",
      "",
      "Côté droit.",
    ]);
  });
  test("tour : la pause annonce l'exercice qui vient, puis son nom à l'effort", () => {
    const segments = [{ kind: "rest" as const, seconds: 20 }, ...buildSegments({ reps: 8 })];
    const p = step(
      "Squat",
      { reps: 8 },
      { segments, round: { n: 1, of: 2, index: 1, size: 2 } as NonNullable<PlanStep["round"]> },
    );
    expect(all([p]).map(([, t]) => t)).toEqual([
      "Repos, 20 secondes. Ensuite, Squat. 8 répétitions.",
      "Squat. 8 répétitions.",
    ]);
  });
  test("sans dose : le détail écrit ; séance finie : rien", () => {
    const p = step("Marche");
    p.step = { ...p.step, detail: "tranquille." };
    expect(all([p])[0]![1]).toBe("Marche. Tranquille.");
    expect(spokenLine([p], { stepIndex: 1, segmentIndex: 0 } as PlayerState)).toBe("");
    expect(spokenLine([p], { stepIndex: 0, segmentIndex: 0, finished: true } as PlayerState)).toBe(
      "",
    );
  });
});

test("pickFrenchVoice : française et locale seulement, fr_FR compris, la France d'abord", () => {
  const v = (lang: string, localService: boolean) => ({ lang, localService });
  expect(pickFrenchVoice([])).toBeNull();
  expect(pickFrenchVoice([v("fr-FR", false), v("en-US", true)])).toBeNull();
  expect(pickFrenchVoice([v("fr-CA", true), v("fr_FR", true)])?.lang).toBe("fr_FR");
  expect(pickFrenchVoice([v("fr-CA", true)])?.lang).toBe("fr-CA");
  expect(pickFrenchVoice([v("fro", true)])).toBeNull();
});

test("unabbreviate : un détail écrit se lit en mots, le reste ne bouge pas", () => {
  expect(unabbreviate("3 × 20–30 s par jambe, sans forcer")).toBe(
    "3 fois 20 à 30 secondes par jambe, sans forcer",
  );
  expect(unabbreviate("2 × 10 rép. puis 5 min")).toBe("2 fois 10 répétitions puis 5 minutes");
  expect(unabbreviate("2 séries, demi-tour")).toBe("2 séries, demi-tour");
});
