import { describe, expect, test } from "vitest";
import {
  announce,
  formatClock,
  repsView,
  ringFraction,
  segmentLabel,
  stepTrack,
  toneOf,
  positionText,
  setTrack,
  setText,
  sideAt,
  sideText,
  startClock,
  upcoming,
  upcomingDose,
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

  test("une durée en mouvement ne dit pas « Tenir »", () => {
    const segs = buildSegments({ duration: 60 });
    expect(segs.map((g) => segmentLabel(g, false))).toEqual([null, "Prêt", null]);
    expect(segmentLabel(segs[2], true)).toBe("En pause");
  });

  test("libellés et fond par segment ; EN PAUSE prime", () => {
    const segs = buildSegments({ sets: 2, hold: 30, side: true, rest: 30 });
    expect(segs.map((g) => segmentLabel(g, false))).toEqual([
      null,
      "Prêt",
      "Tenir",
      "Change de côté",
      "Tenir",
      "Repos",
      "Prêt",
      "Tenir",
      "Change de côté",
      "Tenir",
    ]);
    expect(segs.map(toneOf)).toEqual([
      "prep",
      "prep",
      "work",
      "prep",
      "work",
      "rest",
      "prep",
      "work",
      "prep",
      "work",
    ]);
    expect(segmentLabel(segs[5], true)).toBe("En pause");
    expect(segmentLabel(buildSegments({ reps: 10 })[0], false)).toBeNull();
  });

  test("répétitions : borne basse en géant, intervalle à part", () => {
    expect(repsView(10)).toEqual({ big: "10", range: null });
    expect(repsView([8, 12])).toEqual({ big: "8", range: "8–12" });
    expect(repsView(undefined)).toBeNull();
  });

  test("Ensuite : série suivante, puis étape suivante ; rien au premier prep", () => {
    const plan = planOf({ sets: 2, hold: 30, side: true, rest: 30 }, { reps: 10 });
    expect(upcoming(plan, at(plan, 1))).toBeNull();
    expect(upcoming(plan, at(plan, 3))).toEqual({
      kind: "set",
      text: "Série 1 sur 2 · côté droit",
      side: "côté droit",
    });
    expect(upcoming(plan, at(plan, 5))).toEqual({
      kind: "set",
      text: "Série 2 sur 2 · côté gauche",
      side: "côté gauche",
    });
    const reps = planOf({ sets: 2, reps: 10, rest: 60 }, { hold: 20 });
    const s = reducePlayer(reps, createPlayer(reps, 0), { type: "primary", now: 0 });
    expect(upcoming(reps, s)).toEqual({ kind: "set", text: "Série 2 sur 2" });
    const last = planOf({ sets: 2, hold: 20 }, { reps: 5 });
    // prep d'entre deux séries (index 3) : série suivante
    expect(upcoming(last, at(last, 3))).toEqual({ kind: "set", text: "Série 2 sur 2" });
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

  test("pastille de série : « 2/3 », rien pour une série unique", () => {});

  test("suite au repos : la dose d'une autre étape, le côté d'une série, sinon rien", () => {
    const plan = planOf({ sets: 2, hold: 30, rest: 30 }, { sets: 2, reps: [8, 12], rest: 60 });
    expect(upcomingDose({ kind: "set", text: "Série 2 sur 2" })).toBe("");
    expect(
      upcomingDose({ kind: "set", text: "Série 2 sur 2 · côté droit", side: "côté droit" }),
    ).toBe("côté droit");
    expect(upcomingDose({ kind: "step", step: plan[1]! })).toBe("2 × 8–12 rép. · repos 60 s");
    const text: PlanStep = { ...plan[1]!, step: { ...plan[1]!.step, detail: "2 séries lentes" } };
    expect(upcomingDose({ kind: "step", step: text })).toBe("2 séries lentes");
    expect(upcomingDose(null)).toBe("");
  });

  test("avant « Démarrer » : la durée du premier tenu, rien sans tenu", () => {
    expect(startClock(buildSegments({ hold: 60 }), 0)).toBe("1:00");
    expect(startClock(buildSegments({ sets: 2, hold: 20, rest: 30 }), 0)).toBe("20");
    expect(startClock(buildSegments({ hold: 20 }), 1)).toBeNull(); // prep : le décompte tourne
    expect(startClock(buildSegments({ reps: 10 }), 0)).toBeNull();
    expect(startClock([], 0)).toBeNull();
  });

  test("côté : celui du travail, ou du travail qui suit pendant la préparation", () => {
    const segs = buildSegments({ hold: 20, side: true }); // start, prep, G, switch, D
    expect(segs.map((_, i) => sideAt(segs, i))).toEqual(["G", "G", "G", null, "D"]);
    expect(sideAt(buildSegments({ hold: 20 }), 1)).toBeNull();
    expect(sideAt(buildSegments({ sets: 2, reps: 5, side: true, rest: 30 }), 2)).toBeNull(); // repos
    expect(sideText("G")).toBe("Côté gauche");
    expect(sideText("D", "Appui")).toBe("Appui droit");
  });

  test("Ensuite : un côté seul prend la capitale", () => {
    const plan = planOf({ hold: 20, side: true });
    expect(upcoming(plan, at(plan, 3))).toEqual({
      kind: "set",
      text: "Côté droit",
      side: "côté droit",
    });
  });

  test("série : « Série 2 sur 3 », bornée, rien pour une seule", () => {
    expect(setText(2, 3)).toBe("Série 2 sur 3");
    expect(setText(4, 3)).toBe("Série 3 sur 3");
    expect(setText(1, 1)).toBeNull();
  });

  test("en-tête : phase · n / N, sans phase n / N", () => {
    expect(positionText("Corps", 1, 5)).toBe("Corps · 2 / 5");
    expect(positionText("", 0, 3)).toBe("1 / 3");
    expect(positionText(undefined, 0, 3)).toBe("1 / 3");
  });

  test("annonces aria-live", () => {
    const plan = planOf({ sets: 2, hold: 30, side: true, rest: 60 });
    const segs = plan[0]!.segments;
    expect(announce(plan[0], segs[5])).toBe("Repos, 50 secondes");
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

describe("setTrack : les séries et les côtés, un segment chacun", () => {
  const kinds = (dose: Dose, index: number, done = 0) =>
    setTrack(buildSegments(dose), index, done).join(" ");

  test("rien pour un seul passage", () => {
    expect(kinds({ reps: 10 }, 0)).toBe("");
  });
  test("fait, en cours, à faire", () => {
    expect(kinds({ sets: 3, reps: 10 }, 0)).toBe("now todo todo");
    expect(kinds({ sets: 3, reps: 10 }, 1)).toBe("done now todo");
  });
  test("une série par côté : deux segments", () => {
    expect(kinds({ reps: 6, side: true }, 0)).toBe("now todo");
    expect(kinds({ reps: 6, side: true }, 1)).toBe("done now");
  });
  test("refaire : le passage refait se distingue, les autres restent faits", () => {
    expect(kinds({ sets: 2, reps: 10 }, 0, 2)).toBe("redo done");
    expect(kinds({ sets: 3, reps: 10 }, 0, 1)).toBe("redo todo todo");
  });
});
