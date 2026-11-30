import { describe, expect, test } from "vitest";
import { adjustFields, adjustPreview, adjustStep, applyValues, isNoChange } from "./adjust.ts";
import {
  buildSegments,
  createPlayer,
  currentSegment,
  reducePlayer,
  type PlanStep,
} from "./player.ts";
import type { Dose } from "./schema.ts";
import { painLine, sessionFacts } from "./session-end.ts";

describe("adjust", () => {
  test("un champ par valeur présente, borne basse, pas par type", () => {
    expect(adjustFields({ sets: 3, reps: [8, 12], rest: 60, side: true })).toEqual([
      { key: "sets", label: "Séries", step: 1, min: 1, value: 3 },
      { key: "reps", label: "Répétitions", step: 1, min: 1, value: 8 },
      { key: "rest", label: "Repos (s)", step: 5, min: 5, value: 60 },
    ]);
    expect(adjustFields({ duration: 120 })[0]).toMatchObject({ key: "duration", step: 30 });
    expect(adjustFields({ side: true })).toEqual([]);
    expect(adjustFields(undefined)).toEqual([]);
  });
  test("champ inchangé : intervalle conservé ; champ changé : nombre", () => {
    const planned = { sets: 3, reps: [8, 12] as [number, number], rest: 60 };
    expect(applyValues(planned, { sets: 2, reps: 8, rest: 60 })).toEqual({
      sets: 2,
      reps: [8, 12],
      rest: 60,
    });
    expect(applyValues(planned, { reps: 9 }).reps).toBe(9);
  });
  test("aperçu et absence de changement", () => {
    expect(adjustPreview({ sets: 3, reps: 10 }, { sets: 2, reps: 10 })).toBe(
      "Prévu : 3 × 10 rép. → Ajusté : 2 × 10 rép.",
    );
    expect(isNoChange({ sets: 3, reps: 10 }, { reps: 10, sets: 3 })).toBe(true);
    expect(isNoChange({ sets: 3, reps: 10 }, { sets: 2, reps: 10 })).toBe(false);
  });
});

describe("session-end", () => {
  const step = (state: "done" | "skipped") => ({ id: "abc", label: "x", state });
  test("faits", () => {
    expect(
      sessionFacts({
        durationSec: 24 * 60,
        steps: [...Array(10).fill(step("done")), step("skipped"), step("skipped")],
      }),
    ).toBe("24 min · 10 étapes faites · 2 passées");
    expect(sessionFacts({ durationSec: 20, steps: [step("done")] })).toBe(
      "moins d'1 min · 1 étape faite",
    );
  });
  test("douleur au-delà de 3 : ligne neutre", () => {
    expect(painLine(3)).toBeNull();
    expect(painLine(6)).toBe("Douleur notée : 6/10.");
  });
});

const planOf = (...doses: Dose[]): PlanStep[] =>
  doses.map((dose, i) => ({
    step: { id: `e${i}`, label: `E${i}`, dose },
    phase: "Corps",
    dose,
    adjusted: false,
    caution: false,
    segments: buildSegments(dose),
  }));

describe("adjustStep", () => {
  test("3 × 10 avec repos, 1 série faite → 3 × 8 : reprise sur le repos avant la série 2", () => {
    const plan = planOf({ sets: 3, reps: 10, rest: 60 }, { reps: 5 });
    const s = reducePlayer(plan, createPlayer(plan, 0), { type: "primary", now: 0 });
    const r = adjustStep(plan, s, { sets: 3, reps: 8, rest: 60 }, 1000);
    expect(r.plan[0]).toMatchObject({ dose: { sets: 3, reps: 8 }, adjusted: true });
    expect(r.plan[1]).toBe(plan[1]);
    expect(currentSegment(r.plan, r.state)).toEqual({ kind: "rest", seconds: 60 });
    expect(r.state.timer).toEqual({ endsAt: 61_000 });
    expect(r.state.setsDone[0]).toBe(1);
  });

  test("sans repos : reprise sur la série suivante", () => {
    const plan = planOf({ sets: 3, reps: 10 });
    const s = reducePlayer(plan, createPlayer(plan, 0), { type: "primary", now: 0 });
    const r = adjustStep(plan, s, { sets: 2, reps: 8 }, 1000);
    expect(currentSegment(r.plan, r.state)).toMatchObject({ kind: "work", set: 2, sets: 2 });
  });

  test("2 séries faites, nouvelle dose 2 × 8 : étape close, étape suivante", () => {
    const plan = planOf({ sets: 3, reps: 10 }, { reps: 5 });
    const s = [0, 1].reduce(
      (acc, t) => reducePlayer(plan, acc, { type: "primary", now: t }),
      createPlayer(plan, 0),
    );
    expect(s.setsDone[0]).toBe(2);
    const r = adjustStep(plan, s, { sets: 2, reps: 8 }, 1000);
    expect(r.state.stepIndex).toBe(1);
    expect(r.state.segmentIndex).toBe(0);
  });

  test("tenu pendant le prep, aucune série faite : reprise au départ de l'étape", () => {
    const plan = planOf({ sets: 2, hold: 30 });
    const s = reducePlayer(plan, createPlayer(plan, 0), { type: "primary", now: 0 });
    expect(currentSegment(plan, s)?.kind).toBe("prep");
    const r = adjustStep(plan, s, { sets: 2, hold: 20 }, 1000);
    expect(r.state.segmentIndex).toBe(0);
    expect(currentSegment(r.plan, r.state)).toEqual({ kind: "start" });
  });

  test("ni passé ni notes touchés", () => {
    const plan = planOf({ reps: 5 }, { sets: 2, reps: 10 });
    let s = reducePlayer(plan, createPlayer(plan, 0), { type: "skip", now: 0 });
    s = reducePlayer(plan, s, { type: "note", now: 0, step: 1, note: { note: "x" } });
    const r = adjustStep(plan, s, { sets: 1, reps: 10 }, 1000);
    expect(r.state.skipped).toEqual(s.skipped);
    expect(r.state.notes).toEqual(s.notes);
  });
});
