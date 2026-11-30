import { describe, expect, test } from "vitest";
import {
  buildSegments,
  createPlayer,
  reducePlayer,
  type PlanStep,
  type PlayerState,
} from "./player.ts";
import type { Dose } from "./schema.ts";
import { entryIdOf, settle, type SessionLike } from "./settle.ts";

const planOf = (...doses: Dose[]): PlanStep[] =>
  doses.map((dose, i) => ({
    step: { id: `e${i}`, label: `E${i}`, dose },
    phase: "Corps",
    dose,
    adjusted: false,
    caution: false,
    segments: buildSegments(dose),
  }));

const plan = planOf({ reps: 5 }, { reps: 5 }, { reps: 5 }, { reps: 5 }, { reps: 5 });
const taps = (n: number): PlayerState => {
  let s = createPlayer(plan, 1000);
  for (let i = 0; i < n; i++) s = reducePlayer(plan, s, { type: "primary", now: 1000 + i });
  return s;
};
const row = (state: PlayerState, date = "2026-11-30"): SessionLike => ({
  seance: "renfo",
  date,
  week: 2,
  programme: "prog",
  plan,
  state,
});

describe("settle", () => {
  test("au bout du plan : entrée complète, id stable, séance jetée", () => {
    const r = row(taps(5));
    const a = settle(r, "2026-11-30", 9000);
    expect(a.discard).toBe(true);
    expect(a.entry).toMatchObject({
      id: entryIdOf(r),
      seance: "renfo",
      date: "2026-11-30",
      week: 2,
    });
    expect(a.entry!.status).toBeUndefined();
    expect(a.entry!.steps).toHaveLength(5);
    expect(settle(r, "2026-11-30", 9500).entry!.id).toBe(a.entry!.id);
  });

  test("séance d'hier à l'étape 4 : arrêtée, datée d'hier", () => {
    const a = settle(row(taps(3), "2026-11-29"), "2026-11-30", 9000);
    expect(a.discard).toBe(true);
    expect(a.entry).toMatchObject({ date: "2026-11-29", status: "stopped", plannedSteps: 5 });
  });

  test("étapes déjà franchies sans trace de série : c'est un progrès", () => {
    const st = { ...taps(0), stepIndex: 2 };
    expect(settle(row(st, "2026-11-29"), "2026-11-30", 9000).entry).toMatchObject({
      status: "stopped",
    });
  });

  test("séance d'hier sans progrès : rien d'écrit, jetée", () => {
    expect(settle(row(taps(0), "2026-11-29"), "2026-11-30", 9000)).toEqual({
      entry: null,
      discard: true,
    });
  });

  test("appli tuée pendant la dernière tenue : finie au chargement, écrite et jetée", () => {
    const p2 = planOf({ reps: 5 }, { hold: 30 });
    let s = createPlayer(p2, 1000);
    for (let i = 0; i < 2; i++) s = reducePlayer(p2, s, { type: "primary", now: 1000 + i });
    expect(s.stepIndex).toBe(1);
    expect(s.finished).toBe(false);
    const a = settle({ ...row(s), plan: p2 }, "2026-11-30", 1000 + 10 * 60_000);
    expect(a.discard).toBe(true);
    expect(a.entry?.status).toBeUndefined();
    expect(a.entry?.steps).toHaveLength(2);
  });

  test("dernière tenue pas encore finie : gardée", () => {
    const p2 = planOf({ reps: 5 }, { hold: 30 });
    let s = createPlayer(p2, 1000);
    for (let i = 0; i < 2; i++) s = reducePlayer(p2, s, { type: "primary", now: 1000 + i });
    expect(settle({ ...row(s), plan: p2 }, "2026-11-30", 2000)).toEqual({
      entry: null,
      discard: false,
    });
  });

  test("séance du jour en cours : gardée", () => {
    expect(settle(row(taps(2)), "2026-11-30", 9000)).toEqual({ entry: null, discard: false });
  });
});
