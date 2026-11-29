import { describe, expect, test } from "vitest";
import {
  announce,
  formatClock,
  repsView,
  ringFraction,
  segmentLabel,
  setInfo,
  stepTrack,
  toneOf,
  upcoming,
} from "./player-view.ts";
import { buildSegments, createPlayer, reducePlayer, type PlanStep } from "./player.ts";
import type { Dose } from "./schema.ts";

const planOf = (...doses: Dose[]): PlanStep[] =>
  doses.map((dose, i) => ({
    step: { id: `etape-${i + 1}`, label: `Étape ${i + 1}`, dose },
    phase: "Corps",
    dose,
    adjusted: false,
    caution: false,
    segments: buildSegments(dose),
  }));

const at = (plan: PlanStep[], segmentIndex: number, stepIndex = 0) => ({
  ...createPlayer(plan, 0),
  stepIndex,
  segmentIndex,
});

describe("vue du lecteur", () => {
  test("formatClock : 45 sous la minute, 1:30 au-delà", () => {
    expect(formatClock(45)).toBe("45");
    expect(formatClock(59)).toBe("59");
    expect(formatClock(60)).toBe("1:00");
    expect(formatClock(90)).toBe("1:30");
    expect(formatClock(605)).toBe("10:05");
  });

  test("libellés et fond par segment ; EN PAUSE prime", () => {
    const segs = buildSegments({ sets: 2, hold: 30, side: true, rest: 30 });
    expect(segs.map((g) => segmentLabel(g, false))).toEqual([
      null,
      "PRÊT",
      "TENIR",
      "CHANGER DE CÔTÉ",
      "TENIR",
      "REPOS",
      "TENIR",
      "CHANGER DE CÔTÉ",
      "TENIR",
    ]);
    expect(segs.map(toneOf)).toEqual([
      "prep",
      "prep",
      "work",
      "prep",
      "work",
      "rest",
      "work",
      "prep",
      "work",
    ]);
    expect(segmentLabel(segs[5], true)).toBe("EN PAUSE");
    expect(segmentLabel(buildSegments({ reps: 10 })[0], false)).toBeNull();
  });

  test("répétitions : borne basse en géant, intervalle à part", () => {
    expect(repsView(10)).toEqual({ big: "10", range: null });
    expect(repsView([8, 12])).toEqual({ big: "8", range: "8–12" });
    expect(repsView(undefined)).toBeNull();
  });

  test("série et côté : en cours, ou à venir pendant prep / switch", () => {
    const plan = planOf({ sets: 2, hold: 30, side: true, rest: 30 });
    expect(setInfo(plan, at(plan, 1))).toBe("série 1/2 · côté gauche");
    expect(setInfo(plan, at(plan, 3))).toBe("série 1/2 · côté droit");
    expect(setInfo(plan, at(plan, 5))).toBeNull(); // repos : « Ensuite » le dit
    expect(setInfo(planOf({ hold: 30 }), at(planOf({ hold: 30 }), 2))).toBeNull();
  });

  test("Ensuite : série suivante, puis étape suivante ; rien au premier prep", () => {
    const plan = planOf({ sets: 2, hold: 30, side: true, rest: 30 }, { reps: 10 });
    expect(upcoming(plan, at(plan, 1))).toBeNull();
    expect(upcoming(plan, at(plan, 3))).toEqual({ kind: "set", text: "série 1/2 · côté droit" });
    expect(upcoming(plan, at(plan, 5))).toEqual({ kind: "set", text: "série 2/2 · côté gauche" });
    const reps = planOf({ sets: 2, reps: 10, rest: 60 }, { hold: 20 });
    const s = reducePlayer(reps, createPlayer(reps, 0), { type: "primary", now: 0 });
    expect(upcoming(reps, s)).toEqual({ kind: "set", text: "série 2/2" });
    const last = planOf({ sets: 2, hold: 20 }, { reps: 5 });
    // prep d'entre deux séries (index 3) : série suivante
    expect(upcoming(last, at(last, 3))).toEqual({ kind: "set", text: "série 2/2" });
  });

  test("Ensuite : étape suivante quand l'étape en cours n'a plus de série", () => {
    const plan = planOf({ sets: 2, reps: 10, rest: 60 }, { reps: 5 });
    // repos après la dernière série : impossible par buildSegments ; on teste par un repos final
    const tail: PlanStep[] = [
      { ...plan[0]!, segments: [...plan[0]!.segments, { kind: "rest", seconds: 30 }] },
      plan[1]!,
    ];
    const u = upcoming(tail, at(tail, tail[0]!.segments.length - 1));
    expect(u).toMatchObject({ kind: "step", step: { step: { label: "Étape 2" } } });
  });

  test("annonces aria-live", () => {
    const plan = planOf({ sets: 2, hold: 30, side: true, rest: 60 });
    const segs = plan[0]!.segments;
    expect(announce(plan[0], segs[5])).toBe("Repos, 60 secondes");
    expect(announce(plan[0], segs[4])).toBe("Côté droit, tenir 30 secondes");
    expect(announce(plan[0], segs[1])).toBe("Prêt, 5 secondes");
    expect(announce(undefined, undefined)).toBe("Séance terminée");
  });

  test("anneau : part restante bornée, null hors segment minuté", () => {
    const timer = { kind: "work", mode: "timer", seconds: 30, set: 1, sets: 1 } as const;
    expect(ringFraction(timer, 24)).toBe(0.8);
    expect(ringFraction(timer, 40)).toBe(1);
    expect(ringFraction(timer, -1)).toBe(0);
    expect(
      ringFraction({ kind: "work", mode: "manual", label: "Fait", set: 1, sets: 1 }, 5),
    ).toBeNull();
    expect(ringFraction({ kind: "start" }, 5)).toBeNull();
    expect(ringFraction(timer, null)).toBeNull();
    expect(ringFraction(undefined, 5)).toBeNull();
    expect(ringFraction({ kind: "rest", seconds: 0 }, 0)).toBeNull();
  });

  test("frise : fait, en cours, à faire ; fin de séance tout fait", () => {
    expect(stepTrack(4, 2)).toEqual(["done", "done", "now", "todo"]);
    expect(stepTrack(3, 3)).toEqual(["done", "done", "done"]);
    expect(stepTrack(0, 0)).toEqual([]);
  });
});
