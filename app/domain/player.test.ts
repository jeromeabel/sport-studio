import { describe, expect, test } from "vitest";
import { bundleFixture as bundle } from "../test/fixtures/bundle.ts";
import { SeanceEntry, isCleanStep } from "./journal.ts";
import type { Dose, Step } from "./schema.ts";
import {
  PREP_SECONDS,
  SWITCH_SECONDS,
  buildPlan,
  buildSegments,
  createPlayer,
  currentSegment,
  hasProgress,
  isAtEnd,
  planEquipment,
  planPlace,
  reducePlayer,
  remainingSeconds,
  stepName,
  toSeanceEntry,
  type PlanStep,
  type PlayerEvent,
  type PlayerState,
  adjustStep,
} from "./player.ts";

const SEC = 1000;

/** Plan d'une étape par dose, sans exercice (texte seul). */
const planOf = (...doses: (Dose | undefined)[]): PlanStep[] =>
  doses.map((dose, i) => {
    const step: Step = { id: `etape-${i + 1}`, label: `Étape ${i + 1}`, dose };
    return {
      step,
      phase: "Corps",
      dose,
      adjusted: false,
      caution: false,
      segments: buildSegments(dose),
    };
  });

const run = (plan: PlanStep[], s: PlayerState, events: PlayerEvent[]): PlayerState =>
  events.reduce((acc, e) => reducePlayer(plan, acc, e), s);

const entryArgs = (now: number) => ({
  id: "e1",
  seance: "mixte",
  date: "2026-11-23",
  now,
});

describe("buildSegments", () => {
  test("tenu 2 × 30 s par côté, repos 30 s", () => {
    const segs = buildSegments({ sets: 2, hold: 30, side: true, rest: 30 });
    expect(segs.map((s) => s.kind)).toEqual([
      "start",
      "prep",
      "work",
      "switch",
      "work",
      "rest",
      "prep",
      "work",
      "switch",
      "work",
    ]);
    expect(segs[1]).toEqual({ kind: "prep", seconds: PREP_SECONDS });
    expect(segs[2]).toEqual({
      kind: "work",
      mode: "timer",
      seconds: 30,
      set: 1,
      sets: 2,
      side: "G",
    });
    expect(segs[3]).toEqual({ kind: "switch", seconds: SWITCH_SECONDS });
    expect(segs[4]).toMatchObject({ side: "D", set: 1 });
    expect(segs[5]).toEqual({ kind: "rest", seconds: 20 });
  });

  test("tenu avec repos : les 10 dernières secondes servent à se placer", () => {
    const segs = buildSegments({ sets: 2, hold: 20, rest: 45 });
    expect(segs.slice(3)).toEqual([
      { kind: "rest", seconds: 35 },
      { kind: "prep", seconds: 10 },
      { kind: "work", mode: "timer", seconds: 20, set: 2, sets: 2 },
    ]);
  });

  test("repos court avant un tenu : tout pour se placer, jamais moins de 5 s", () => {
    const between = (rest: number) => buildSegments({ sets: 2, hold: 20, rest }).slice(3, -1);
    expect(between(8)).toEqual([{ kind: "prep", seconds: 8 }]);
    expect(between(2)).toEqual([{ kind: "prep", seconds: 5 }]);
  });

  test("tenu sans repos : prep entre deux séries", () => {
    expect(buildSegments({ sets: 2, hold: 20 }).map((s) => s.kind)).toEqual([
      "start",
      "prep",
      "work",
      "prep",
      "work",
    ]);
  });

  test("durée : un seul long compte à rebours", () => {
    expect(buildSegments({ duration: 600 })).toEqual([
      { kind: "start" },
      { kind: "prep", seconds: PREP_SECONDS },
      { kind: "work", mode: "timer", seconds: 600, set: 1, sets: 1, moving: true },
    ]);
  });

  test("répétitions 3 × 10, repos 60 s : manuel puis repos auto", () => {
    const segs = buildSegments({ sets: 3, reps: 10, rest: 60 });
    expect(segs.map((s) => s.kind)).toEqual(["work", "rest", "work", "rest", "work"]);
    expect(segs[0]).toMatchObject({ mode: "manual", label: "Série faite", set: 1, sets: 3 });
    expect(segs[4]).toMatchObject({ set: 3, sets: 3 });
  });

  test("répétitions par côté : G puis D, manuelles", () => {
    const segs = buildSegments({ reps: 8, hold: 3, side: true });
    expect(segs).toEqual([
      { kind: "work", mode: "manual", label: "Série faite", set: 1, sets: 1, side: "G" },
      { kind: "work", mode: "manual", label: "Série faite", set: 1, sets: 1, side: "D" },
    ]);
  });

  test("dose absente ou non structurable → « Fait »", () => {
    const fait = [{ kind: "work", mode: "manual", label: "Fait", set: 1, sets: 1 }];
    expect(buildSegments(undefined)).toEqual(fait);
    expect(buildSegments({ rest: 60 })).toEqual(fait);
    expect(buildSegments({})).toEqual(fait);
  });

  test("intervalle : borne basse", () => {
    const segs = buildSegments({ sets: [2, 3], hold: [20, 30] });
    const work = segs.filter((s) => s.kind === "work");
    expect(work).toHaveLength(2);
    expect(work[0]).toMatchObject({ seconds: 20, sets: 2 });
  });
});

describe("buildPlan", () => {
  test("paused masquée, days filtrés, ordre conservé", () => {
    const plan = buildPlan({ bundle, seance: "mixte", day: "lun", week: null, adjustments: [] });
    expect(plan.map((p) => p.step.id)).toEqual(["echauffe", "pompes", "etire"]);
    expect(
      buildPlan({ bundle, seance: "mixte", day: "mar", week: null, adjustments: [] }).map(
        (p) => p.step.id,
      ),
    ).toEqual(["echauffe", "pompes", "tirage", "etire"]);
    expect(
      buildPlan({ bundle, seance: "mixte", day: "mer", week: null, adjustments: [] }).map(
        (p) => p.step.id,
      ),
    ).toEqual(["echauffe", "pompes"]);
  });

  test("caution affichée avec son avertissement ; exo et phase joints", () => {
    const plan = buildPlan({ bundle, seance: "mixte", day: "lun", week: null, adjustments: [] });
    expect(plan.map((p) => p.caution)).toEqual([false, false, true]);
    expect(plan[0]!.exo).toBeUndefined();
    expect(plan[1]!.exo?.slug).toBe("pompe");
    expect(plan.map((p) => p.phase)).toEqual(["Échauffement", "Corps", "Retour au calme"]);
    expect(plan[2]!.segments).toEqual(buildSegments({ hold: 30, side: true }));
  });

  test("étape qui vise un test : test joint, sans dose ; test absent du bundle : étape ordinaire", () => {
    const repere = { slug: "t", kind: "nombre", label: "Mon test", paliers: [5] };
    const seance = {
      slug: "bilan",
      title: "Bilan",
      phases: [
        {
          title: "Tout",
          steps: [
            { id: "echauf-1", label: "Marche" },
            { id: "test-1", repere: "t", label: "" },
          ],
        },
      ],
    };
    const b = {
      ...bundle,
      seances: [...bundle.seances, seance],
      reperes: [repere],
    } as unknown as typeof bundle;
    const plan = buildPlan({ bundle: b, seance: "bilan", day: "lun", week: null, adjustments: [] });
    expect(plan[0]!.repere).toBeUndefined();
    expect(plan[1]!.repere?.slug).toBe("t");
    expect(plan[1]!.dose).toBeUndefined();
    expect(stepName(plan[1]!)).toBe("Mon test");
    const bare = buildPlan({
      bundle: { ...b, reperes: undefined },
      seance: "bilan",
      day: "lun",
      week: null,
      adjustments: [],
    });
    expect(bare[1]!.repere).toBeUndefined();
    expect(bare[1]!.segments).toEqual(buildSegments(undefined));
  });

  test("aucune étape visible → []", () => {
    expect(
      buildPlan({ bundle, seance: "tout-en-pause", day: "lun", week: null, adjustments: [] }),
    ).toEqual([]);
    expect(
      buildPlan({ bundle, seance: "inconnue", day: "lun", week: null, adjustments: [] }),
    ).toEqual([]);
  });

  test("dose de la semaine (déjà bornée), jamais celle de l'exercice", () => {
    const w2 = buildPlan({ bundle, seance: "renfo", day: "lun", week: 2, adjustments: [] });
    expect(w2[0]!.dose).toEqual({ sets: 3, reps: 12, rest: 60 });
    expect(w2[1]!.dose).toBeUndefined();
    expect(w2[1]!.segments).toEqual(buildSegments(undefined));
    const base = buildPlan({
      bundle: { ...bundle, programme: null },
      seance: "renfo",
      day: "lun",
      week: null,
      adjustments: [],
    });
    expect(base[0]!.dose).toEqual({ sets: 3, reps: 10, rest: 60 });
  });

  test("ajustement appliqué seulement si sa base est la dose prévue", () => {
    const dose = { sets: 2, reps: 10, rest: 60 };
    const ok = buildPlan({
      bundle,
      seance: "renfo",
      day: "lun",
      week: 1,
      adjustments: [
        { seance: "renfo", step: "pompes", basedOn: { sets: 3, reps: 10, rest: 60 }, dose },
      ],
    });
    expect(ok[0]).toMatchObject({ dose, adjusted: true });
    expect(ok[0]!.segments.filter((s) => s.kind === "work")).toHaveLength(2);
    const stale = buildPlan({
      bundle,
      seance: "renfo",
      day: "lun",
      week: 2,
      adjustments: [
        { seance: "renfo", step: "pompes", basedOn: { sets: 3, reps: 10, rest: 60 }, dose },
      ],
    });
    expect(stale[0]).toMatchObject({ dose: { sets: 3, reps: 12, rest: 60 }, adjusted: false });
  });
});

describe("planEquipment / planPlace", () => {
  const materiel = buildPlan({
    bundle,
    seance: "materiel",
    day: "lun",
    week: null,
    adjustments: [],
  });
  const dehors = buildPlan({ bundle, seance: "dehors", day: "lun", week: null, adjustments: [] });

  test("deux exos à élastique et un au mur → union sans doublon, ordre de EQUIPMENT", () => {
    expect(planEquipment(materiel)).toEqual(["elastique", "mur"]);
    expect(planEquipment([...dehors, ...materiel])).toEqual(["elastique", "mur", "corde-a-sauter"]);
  });

  test("intérieur + extérieur → extérieur ; intérieur seul → intérieur", () => {
    expect(planPlace(materiel)).toBe("interieur");
    expect(planPlace([...materiel, ...dehors])).toBe("exterieur");
  });

  test("plan sans exo (texte seul) → [] / undefined", () => {
    const texte = planOf({ reps: 10 }, undefined);
    expect(planEquipment(texte)).toEqual([]);
    expect(planPlace(texte)).toBeUndefined();
    expect(planEquipment([])).toEqual([]);
    expect(planPlace([])).toBeUndefined();
  });
});

describe("lecteur", () => {
  test("Démarrer puis enchaînement minuté, endsAt = entrée + secondes", () => {
    const plan = planOf({ hold: 30 });
    const s0 = createPlayer(plan, 0);
    expect(currentSegment(plan, s0)).toEqual({ kind: "start" });
    expect(remainingSeconds(s0, 0)).toBeNull();
    const s1 = reducePlayer(plan, s0, { type: "primary", now: 2 * SEC });
    expect(currentSegment(plan, s1)?.kind).toBe("prep");
    expect(s1.timer).toEqual({ endsAt: 7 * SEC });
    expect(remainingSeconds(s1, 2.5 * SEC)).toBe(5); // arrondi au supérieur
    const s2 = reducePlayer(plan, s1, { type: "tick", now: 8 * SEC });
    expect(currentSegment(plan, s2)?.kind).toBe("work");
    expect(s2.timer).toEqual({ endsAt: 37 * SEC }); // depuis l'endsAt précédent, pas depuis now
  });

  test("tick après une longue absence rattrape les segments minutés (tenu + repos)", () => {
    const plan = planOf({ sets: 2, hold: 30, rest: 30 });
    const now = (5 + 30 + 20 + 10 + 10) * SEC; // prep, tenu, repos (20 + 10 pour se placer), 10 s de tenu
    let s = reducePlayer(plan, createPlayer(plan, 0), { type: "primary", now: 0 }); // Démarrer
    s = reducePlayer(plan, s, { type: "tick", now });
    expect(plan[0]!.segments[s.segmentIndex]!.kind).toBe("work");
    expect(remainingSeconds(s, now)).toBe(20);
    expect(s.setsDone[0]).toBe(1);
  });

  test("tick après une longue absence s'arrête sur un segment manuel", () => {
    const plan = planOf({ hold: 30 }, { reps: 10 });
    let s = reducePlayer(plan, createPlayer(plan, 0), { type: "primary", now: 0 });
    s = reducePlayer(plan, s, { type: "tick", now: 3600 * SEC });
    expect(s.stepIndex).toBe(1);
    expect(currentSegment(plan, s)).toMatchObject({ mode: "manual", label: "Série faite" });
    expect(s.timer).toBeNull();
    expect(s.setsDone).toEqual([1, 0]);
    expect(s.finished).toBe(false);
  });

  test("tick après une longue absence : fin de séance atteinte, jamais terminée seule", () => {
    const plan = planOf({ hold: 30 });
    let s = reducePlayer(plan, createPlayer(plan, 0), { type: "primary", now: 0 });
    s = reducePlayer(plan, s, { type: "tick", now: 3600 * SEC });
    expect(isAtEnd(plan, s)).toBe(true);
    expect(s.finished).toBe(false);
    expect(s.endedAt).toBe(35 * SEC); // fin logique du dernier segment
    s = reducePlayer(plan, s, { type: "primary", now: 3700 * SEC }); // Terminer
    expect(s.finished).toBe(true);
    const entry = toSeanceEntry(plan, s, entryArgs(3800 * SEC));
    expect(entry.durationSec).toBe(35);
  });

  test("journal : pas de clé `pain` sur une étape passée sans douleur", () => {
    const plan = planOf({ reps: 10 }, { reps: 10 });
    let s = reducePlayer(plan, createPlayer(plan, 0), { type: "skip", now: 1, reason: "time" });
    s = reducePlayer(plan, s, { type: "skip", now: 2, reason: "pain", pain: 5 });
    const steps = toSeanceEntry(plan, s, entryArgs(10 * SEC)).steps;
    expect("pain" in steps[0]!).toBe(false);
    expect(steps[0]).toMatchObject({ state: "skipped", reason: "time" });
    expect(steps[1]).toMatchObject({ reason: "pain", pain: 5 });
  });

  test("répétitions : « Série faite » puis repos auto, skipRest termine le repos", () => {
    const plan = planOf({ sets: 2, reps: 10, rest: 60 });
    let s = createPlayer(plan, 0);
    expect(s.timer).toBeNull();
    s = reducePlayer(plan, s, { type: "primary", now: 20 * SEC });
    expect(s.setsDone[0]).toBe(1);
    expect(currentSegment(plan, s)?.kind).toBe("rest");
    expect(s.timer).toEqual({ endsAt: 80 * SEC });
    expect(reducePlayer(plan, s, { type: "primary", now: 30 * SEC })).toBe(s); // pas d'action
    s = reducePlayer(plan, s, { type: "skipRest", now: 30 * SEC });
    expect(currentSegment(plan, s)).toMatchObject({ kind: "work", set: 2 });
    expect(reducePlayer(plan, s, { type: "skipRest", now: 31 * SEC })).toBe(s); // pas un repos
    s = reducePlayer(plan, s, { type: "primary", now: 50 * SEC });
    expect(s.setsDone[0]).toBe(2);
    expect(isAtEnd(plan, s)).toBe(true);
    expect(s.finished).toBe(false);
  });

  test("par côté : la série compte quand le dernier côté est fini", () => {
    const plan = planOf({ reps: 8, side: true });
    let s = reducePlayer(plan, createPlayer(plan, 0), { type: "primary", now: 0 });
    expect(s.setsDone[0]).toBe(0);
    s = reducePlayer(plan, s, { type: "primary", now: 1 });
    expect(s.setsDone[0]).toBe(1);
  });

  test("pause gèle le temps restant", () => {
    const plan = planOf({ hold: 30 }, { reps: 10 });
    // Démarrer à 0, prep finie à 5 s, tenu jusqu'à 35 s ; pause à 15 s (20 s restantes).
    let s = run(plan, createPlayer(plan, 0), [
      { type: "primary", now: 0 },
      { type: "tick", now: 5 * SEC },
      { type: "pause", now: 15 * SEC },
    ]);
    expect(s.timer).toEqual({ remainingMs: 20 * SEC });
    s = reducePlayer(plan, s, { type: "tick", now: 75 * SEC });
    expect(remainingSeconds(s, 75 * SEC)).toBe(20);
    expect(s.stepIndex).toBe(0);
    s = reducePlayer(plan, s, { type: "resume", now: 75 * SEC });
    expect(s.timer).toEqual({ endsAt: 95 * SEC });
    expect(remainingSeconds(s, 85 * SEC)).toBe(10);
    s = reducePlayer(plan, s, { type: "tick", now: 95 * SEC });
    expect(s.stepIndex).toBe(1);
    expect(s.setsDone[0]).toBe(1);
    // Temps actif : 15 s + 20 s + 5 s = 40 s (les 60 s de pause sont exclues).
    s = reducePlayer(plan, s, { type: "finish", now: 100 * SEC });
    expect(toSeanceEntry(plan, s, entryArgs(200 * SEC)).durationSec).toBe(40);
  });

  test("pause sur un segment manuel : le temps de pause est exclu de la durée", () => {
    const plan = planOf({ reps: 10 });
    const s = run(plan, createPlayer(plan, 0), [
      { type: "pause", now: 10 * SEC },
      { type: "primary", now: 20 * SEC }, // ignoré en pause
      { type: "resume", now: 70 * SEC },
      { type: "primary", now: 80 * SEC },
      { type: "primary", now: 85 * SEC }, // Terminer
    ]);
    expect(s.finished).toBe(true);
    expect(s.setsDone[0]).toBe(1);
    expect(toSeanceEntry(plan, s, entryArgs(90 * SEC)).durationSec).toBe(20);
  });

  test("finish pendant une pause clôt la pause", () => {
    const plan = planOf({ reps: 10 });
    const s = run(plan, createPlayer(plan, 0), [
      { type: "pause", now: 10 * SEC },
      { type: "finish", now: 50 * SEC },
    ]);
    expect(s.finished).toBe(true);
    expect(s.pausedAt).toBeNull();
    expect(toSeanceEntry(plan, s, entryArgs(60 * SEC)).durationSec).toBe(10);
  });

  test("skip avec douleur : étape passée, raison et douleur gardées", () => {
    const plan = planOf({ sets: 2, reps: 10 }, { reps: 5 });
    let s = reducePlayer(plan, createPlayer(plan, 0), {
      type: "skip",
      now: 5 * SEC,
      reason: "pain",
      pain: 5,
    });
    expect(s.stepIndex).toBe(1);
    expect(s.segmentIndex).toBe(0);
    expect(s.skipped[0]).toEqual({ reason: "pain", pain: 5 });
    s = run(plan, s, [
      { type: "primary", now: 10 * SEC },
      { type: "primary", now: 11 * SEC },
    ]);
    const entry = toSeanceEntry(plan, s, entryArgs(12 * SEC));
    expect(entry.steps[0]).toEqual({
      id: "etape-1",
      label: "Étape 1",
      state: "skipped",
      planned: { sets: 2, reps: 10 },
      reason: "pain",
      pain: 5,
    });
    expect(entry.steps[1]).toMatchObject({ state: "done", done: { reps: 5 } });
    expect(entry.steps[1]).not.toHaveProperty("pain");
  });

  test("skip sans douleur : aucune clé pain", () => {
    const plan = planOf({ reps: 5 });
    const s = reducePlayer(plan, createPlayer(plan, 0), { type: "skip", now: 1, reason: "time" });
    expect(s.skipped[0]).toEqual({ reason: "time" });
    expect(isAtEnd(plan, s)).toBe(true);
  });

  test("toSeanceEntry : dose faite = séries finies, étapes non atteintes passées sans raison", () => {
    const plan = planOf({ sets: 3, reps: 10, rest: 60 }, { hold: 30 }, undefined);
    plan[0] = { ...plan[0]!, adjusted: true };
    let s = createPlayer(plan, 1_000_000);
    s = run(plan, s, [
      { type: "primary", now: 1_010_000 },
      { type: "skipRest", now: 1_011_000 },
      { type: "primary", now: 1_020_000 },
      { type: "finish", now: 1_030_400 },
    ]);
    const entry = toSeanceEntry(plan, s, {
      ...entryArgs(1_100_000),
      programme: "base",
      week: 2,
    });
    expect(SeanceEntry.safeParse(entry).success).toBe(true);
    expect(entry).toMatchObject({
      kind: "seance",
      id: "e1",
      date: "2026-11-23",
      startedAt: new Date(1_000_000).toISOString(),
      seance: "mixte",
      programme: "base",
      week: 2,
      durationSec: 30,
      note: "",
      updatedAt: new Date(1_100_000).toISOString(),
    });
    expect(entry).not.toHaveProperty("pain");
    expect(entry).not.toHaveProperty("status");
    expect(entry.steps[0]).toEqual({
      id: "etape-1",
      label: "Étape 1",
      state: "done",
      planned: { sets: 3, reps: 10, rest: 60 },
      done: { sets: 2, reps: 10, rest: 60 },
      adjusted: true,
    });
    expect(entry.steps[1]).toEqual({
      id: "etape-2",
      label: "Étape 2",
      state: "skipped",
      planned: { hold: 30 },
    });
    expect(entry.steps[2]).toEqual({ id: "etape-3", label: "Étape 3", state: "skipped" });
  });

  test("toSeanceEntry : étape courante sans série finie → passée sans raison ; étape finie complète", () => {
    const plan = planOf({ hold: 30 }, { sets: 2, hold: 20 });
    const s = run(plan, createPlayer(plan, 0), [
      { type: "primary", now: 0 },
      { type: "tick", now: 40 * SEC },
      { type: "primary", now: 41 * SEC },
      { type: "finish", now: 42 * SEC },
    ]);
    const entry = toSeanceEntry(plan, s, entryArgs(50 * SEC));
    expect(entry.steps[0]).toMatchObject({ state: "done", done: { hold: 30 } });
    expect(entry.steps[0]!.done).not.toHaveProperty("sets");
    expect(entry.steps[1]).toEqual({
      id: "etape-2",
      label: "Étape 2",
      state: "skipped",
      planned: { sets: 2, hold: 20 },
    });
    expect(entry).not.toHaveProperty("programme");
    expect(entry).not.toHaveProperty("week");
  });

  test("plan vide : état « Aucune étape aujourd'hui », « Fait » termine", () => {
    const s0 = createPlayer([], 0);
    expect(isAtEnd([], s0)).toBe(true);
    expect(currentSegment([], s0)).toBeUndefined();
    expect(remainingSeconds(s0, 10)).toBeNull();
    expect(reducePlayer([], s0, { type: "tick", now: 5 })).toBe(s0);
    const s1 = reducePlayer([], s0, { type: "primary", now: 5 * SEC });
    expect(s1.finished).toBe(true);
    expect(toSeanceEntry([], s1, entryArgs(9 * SEC)).steps).toEqual([]);
  });

  test("dose non structurable : « Fait » puis fin", () => {
    const plan = planOf({ rest: 60 });
    const s = reducePlayer(plan, createPlayer(plan, 0), { type: "primary", now: 3 * SEC });
    expect(isAtEnd(plan, s)).toBe(true);
    expect(toSeanceEntry(plan, s, entryArgs(4 * SEC)).steps[0]).toMatchObject({
      state: "done",
      done: { rest: 60 },
    });
  });

  test("après finished, plus aucun événement n'agit", () => {
    const plan = planOf({ reps: 10 });
    const s = reducePlayer(plan, createPlayer(plan, 0), { type: "finish", now: 1 });
    for (const type of ["tick", "primary", "pause", "resume", "skipRest", "finish"] as const) {
      expect(reducePlayer(plan, s, { type, now: 99 })).toBe(s);
    }
    expect(reducePlayer(plan, s, { type: "skip", now: 99, reason: "other" })).toBe(s);
  });
});

test("« Fait » sur une dose non structurable avec séries : dose prévue gardée", () => {
  const plan = planOf({ sets: 3, rest: 60 });
  const s = reducePlayer(plan, createPlayer(plan, 0), { type: "primary", now: 1 });
  expect(toSeanceEntry(plan, s, entryArgs(2)).steps[0]).toMatchObject({
    state: "done",
    done: { sets: 3, rest: 60 },
  });
});

test("« Passer » pendant une pause : pause close, étape suivante démarrée normalement", () => {
  const plan = planOf({ hold: 30 }, { hold: 20 });
  let s = run(plan, createPlayer(plan, 0), [
    { type: "primary", now: 0 },
    { type: "tick", now: 5 * SEC },
    { type: "pause", now: 10 * SEC },
  ]);
  s = reducePlayer(plan, s, { type: "skip", now: 40 * SEC, reason: "pain", pain: 6 });
  expect(s.skipped[0]).toEqual({ reason: "pain", pain: 6 });
  expect(s.stepIndex).toBe(1);
  expect(s.pausedAt).toBeNull();
  expect(s.pausedMs).toBe(30 * SEC);
  // La suite commence par « Démarrer » : aucun compte à rebours lancé en l'absence de l'utilisateur.
  expect(currentSegment(plan, s)).toEqual({ kind: "start" });
  expect(s.timer).toBeNull();
  s = reducePlayer(plan, s, { type: "finish", now: 50 * SEC });
  expect(toSeanceEntry(plan, s, entryArgs(60 * SEC)).durationSec).toBe(20);
});

describe("lecteur : persistance et rattrapage", () => {
  test("PlayerState survit à un aller-retour JSON : même comportement ensuite", () => {
    const plan = planOf({ sets: 2, hold: 30, side: true, rest: 20 }, { reps: 10 });
    const s = run(plan, createPlayer(plan, 0), [
      { type: "primary", now: 0 },
      { type: "tick", now: 12 * SEC },
      { type: "pause", now: 14 * SEC },
    ]);
    const restored = JSON.parse(JSON.stringify(s)) as PlayerState;
    expect(restored).toEqual(s);
    const after: PlayerEvent[] = [
      { type: "resume", now: 50 * SEC },
      { type: "tick", now: 200 * SEC },
      { type: "primary", now: 201 * SEC },
    ];
    expect(run(plan, restored, after)).toEqual(run(plan, s, after));
    expect(remainingSeconds(restored, 60 * SEC)).toBe(remainingSeconds(s, 60 * SEC));
  });

  test("pause pendant un repos : le repos est gelé, puis reprend où il était", () => {
    const plan = planOf({ sets: 2, reps: 10, rest: 60 });
    let s = reducePlayer(plan, createPlayer(plan, 0), { type: "primary", now: 0 }); // repos → 60 s
    s = reducePlayer(plan, s, { type: "pause", now: 20 * SEC });
    expect(currentSegment(plan, s)?.kind).toBe("rest");
    expect(s.timer).toEqual({ remainingMs: 40 * SEC });
    s = reducePlayer(plan, s, { type: "tick", now: 500 * SEC });
    expect(currentSegment(plan, s)?.kind).toBe("rest");
    expect(remainingSeconds(s, 500 * SEC)).toBe(40);
    expect(reducePlayer(plan, s, { type: "skipRest", now: 500 * SEC })).toBe(s); // en pause
    s = reducePlayer(plan, s, { type: "resume", now: 500 * SEC });
    expect(s.timer).toEqual({ endsAt: 540 * SEC });
    s = reducePlayer(plan, s, { type: "tick", now: 540 * SEC });
    expect(currentSegment(plan, s)).toMatchObject({ kind: "work", mode: "manual", set: 2 });
    expect(s.pausedMs).toBe(480 * SEC);
  });

  test("tenu G → D : rattrapage après une longue absence", () => {
    const plan = planOf({ hold: 30, side: true }, { reps: 10 });
    const start = reducePlayer(plan, createPlayer(plan, 0), { type: "primary", now: 0 });
    // prep 5 → G 30 (fin 35) → switch 5 (fin 40) → D 30 (fin 70).
    const mid = reducePlayer(plan, start, { type: "tick", now: 50 * SEC });
    expect(currentSegment(plan, mid)).toMatchObject({ kind: "work", side: "D" });
    expect(remainingSeconds(mid, 50 * SEC)).toBe(20);
    expect(mid.setsDone[0]).toBe(0); // le côté gauche seul ne compte pas la série
    const late = reducePlayer(plan, start, { type: "tick", now: 3600 * SEC });
    expect(late.stepIndex).toBe(1);
    expect(late.setsDone).toEqual([1, 0]);
    expect(late.timer).toBeNull();
    expect(late.finished).toBe(false);
  });
});

describe("toSeanceEntry : remplacement", () => {
  test("`replaces` recopié s'il est donné, absent sinon", () => {
    const plan = planOf({ reps: 10 });
    const s = createPlayer(plan, 0);
    const with_ = toSeanceEntry(plan, s, { ...entryArgs(SEC), replaces: "renfo" });
    expect(with_.replaces).toBe("renfo");
    expect(SeanceEntry.parse(with_).replaces).toBe("renfo");
    expect("replaces" in toSeanceEntry(plan, s, entryArgs(SEC))).toBe(false);
  });
});

describe("lot 11c : passer, note, précédent, repos ±15 s, arrêt", () => {
  test("skip sans raison : marque vide, StepLog sans raison ni douleur", () => {
    const plan = planOf({ reps: 10 }, { reps: 10 });
    const s = reducePlayer(plan, createPlayer(plan, 0), { type: "skip", now: 1 });
    expect(s.skipped[0]).toEqual({});
    const step = toSeanceEntry(plan, s, entryArgs(SEC)).steps[0]!;
    expect(step.state).toBe("skipped");
    expect(step).not.toHaveProperty("reason");
    expect(step).not.toHaveProperty("pain");
  });

  test("note sur une étape : écrite dans le StepLog, étape plus propre si douleur", () => {
    const plan = planOf({ reps: 10 }, { reps: 10 }, { reps: 10 });
    let s = createPlayer(plan, 0);
    s = reducePlayer(plan, s, { type: "note", now: 1, step: 2, note: { note: "Dur", pain: 5 } });
    expect(s.notes?.[2]).toEqual({ note: "Dur", pain: 5 });
    s = run(plan, s, [
      { type: "primary", now: 2 },
      { type: "primary", now: 3 },
      { type: "primary", now: 4 },
    ]);
    const entry = toSeanceEntry(plan, s, entryArgs(SEC));
    expect(entry.steps[2]).toMatchObject({ state: "done", note: "Dur", pain: 5 });
    expect(isCleanStep(entry.steps[2]!, entry)).toBe(false);
    expect(entry.steps[0]).not.toHaveProperty("note");
  });

  test("note pendant une pause : agit, la pause reste", () => {
    const plan = planOf({ reps: 10 });
    let s = reducePlayer(plan, createPlayer(plan, 0), { type: "pause", now: 1 });
    s = reducePlayer(plan, s, { type: "note", now: 2, step: 0, note: { note: "x" } });
    expect(s.notes?.[0]).toEqual({ note: "x" });
    expect(s.pausedAt).toBe(1);
  });

  test("previous : revient à l'étape d'avant, efface « passé », garde une étape faite et sa note", () => {
    const plan = planOf({ sets: 2, reps: 10 }, { reps: 10 }, { reps: 10 }, { reps: 10 });
    let s = run(plan, createPlayer(plan, 0), [
      { type: "primary", now: 1 },
      { type: "primary", now: 2 },
      { type: "note", now: 3, step: 1, note: { note: "n" } },
      { type: "primary", now: 4 },
      { type: "skip", now: 5 },
    ]);
    expect(s.stepIndex).toBe(3);
    s = reducePlayer(plan, s, { type: "previous", now: 6 });
    expect(s.stepIndex).toBe(2);
    expect(s.segmentIndex).toBe(0);
    expect(s.skipped[2]).toBeNull();
    s = reducePlayer(plan, s, { type: "previous", now: 7 });
    expect(s.stepIndex).toBe(1);
    expect(s.setsDone[1]).toBe(1);
    expect(s.notes?.[1]).toEqual({ note: "n" });
  });

  describe("revenir sur un exercice fait", () => {
    const plan = planOf({ sets: 2, reps: 10 }, { reps: 10 }, { reps: 10 });
    /** Les deux premiers faits, puis deux fois « Préc. » : retour sur le premier. */
    const back = () =>
      run(plan, createPlayer(plan, 0), [
        { type: "primary", now: 1 },
        { type: "primary", now: 2 },
        { type: "primary", now: 3 },
        { type: "previous", now: 4 },
        { type: "previous", now: 5 },
      ]);

    test("« Suiv. » le laisse fait, avec toutes ses séries", () => {
      const s = run(plan, back(), [{ type: "skip", now: 6 }]);
      expect(s.stepIndex).toBe(1);
      expect(s.skipped[0]).toBeNull();
      const entry = toSeanceEntry(plan, s, entryArgs(SEC));
      expect(entry.steps[0]).toMatchObject({ state: "done", done: { sets: 2 } });
    });

    test("une série refaite puis « Suiv. » : toujours toutes ses séries", () => {
      const s = run(plan, back(), [
        { type: "primary", now: 6 },
        { type: "skip", now: 7 },
      ]);
      expect(toSeanceEntry(plan, s, entryArgs(SEC)).steps[0]).toMatchObject({
        state: "done",
        done: { sets: 2 },
      });
    });

    test("séance arrêtée là : les exercices faits plus loin restent au journal", () => {
      const entry = toSeanceEntry(plan, back(), { ...entryArgs(SEC), stopped: true });
      expect(entry.steps.map((x) => x.state)).toEqual(["done", "done"]);
    });

    test("ajuster sa dose le reprend au début, sans sauter au suivant", () => {
      const { state } = adjustStep(plan, back(), { sets: 3, reps: 10 }, 6);
      expect(state).toMatchObject({ stepIndex: 0, segmentIndex: 0 });
    });

    test("« Refaire » le garde fait", () => {
      expect(run(plan, back(), [{ type: "restart", now: 6 }]).setsDone[0]).toBe(2);
    });
  });

  test("previous à l'étape 0 : recommence l'étape 0 ; au bout du plan : dernière étape", () => {
    const plan = planOf({ sets: 2, reps: 10 }, { hold: 30 });
    let s = reducePlayer(plan, createPlayer(plan, 0), { type: "primary", now: 1 });
    expect(s.setsDone[0]).toBe(1);
    s = reducePlayer(plan, s, { type: "previous", now: 2 });
    expect(s.stepIndex).toBe(0);
    expect(s.setsDone[0]).toBe(0);
    expect(s.segmentIndex).toBe(0);
    const end = run(plan, createPlayer(plan, 0), [
      { type: "skip", now: 1 },
      { type: "skip", now: 2 },
    ]);
    expect(isAtEnd(plan, end)).toBe(true);
    const back = reducePlayer(plan, end, { type: "previous", now: 3 });
    expect(back.stepIndex).toBe(1);
    expect(currentSegment(plan, back)).toEqual({ kind: "start" });
    expect(back.endedAt).toBeNull();
  });

  test("previous en pause : la pause est close", () => {
    const plan = planOf({ reps: 10 }, { reps: 10 });
    let s = reducePlayer(plan, createPlayer(plan, 0), { type: "primary", now: 0 });
    s = reducePlayer(plan, s, { type: "pause", now: 10 * SEC });
    s = reducePlayer(plan, s, { type: "previous", now: 30 * SEC });
    expect(s.stepIndex).toBe(0);
    expect(s.pausedAt).toBeNull();
    expect(s.pausedMs).toBe(20 * SEC);
  });

  test("restart : l'étape en cours repart de son début, les séries faites et la note restent", () => {
    const plan = planOf({ reps: 10 }, { sets: 3, reps: 10 }, { reps: 10 });
    let s = run(plan, createPlayer(plan, 0), [
      { type: "primary", now: 1 },
      { type: "primary", now: 2 },
      { type: "primary", now: 3 },
      { type: "note", now: 4, step: 1, note: { note: "n" } },
    ]);
    expect(s.stepIndex).toBe(1);
    expect(s.setsDone).toEqual([1, 2, 0]);
    s = reducePlayer(plan, s, { type: "restart", now: 5 });
    expect(s.stepIndex).toBe(1);
    expect(s.segmentIndex).toBe(0);
    expect(s.setsDone).toEqual([1, 2, 0]);
    expect(s.notes?.[1]).toEqual({ note: "n" });
  });

  test("refaire : le premier passage reste, les séries refaites sont comptées en plus", () => {
    const plan = planOf({ sets: 3, reps: 10 }, { reps: 10 });
    const go = (s: PlayerState, n: number) =>
      run(
        plan,
        s,
        Array.from({ length: n }, (_, i) => ({ type: "primary" as const, now: 10 + i })),
      );
    const entry = (s: PlayerState) =>
      toSeanceEntry(plan, s, { id: "e", seance: "x", date: "2026-12-29", now: 100 }).steps[0]!;
    let s = go(createPlayer(plan, 0), 2);
    s = reducePlayer(plan, s, { type: "restart", now: 5 });
    s = go(s, 2);
    expect(s.setsDone[0]).toBe(2);
    expect(s.redone).toEqual([2, 0]);
    // La troisième n'avait pas été faite : elle compte normalement.
    s = go(s, 1);
    expect(entry(s)).toMatchObject({ state: "done", done: { sets: 3, reps: 10 }, redone: 2 });
    expect(entry(go(createPlayer(plan, 0), 3))).not.toHaveProperty("redone");
  });

  test("refaire un côté gauche seul : rien en plus tant que le droit n'est pas fait", () => {
    const plan = planOf({ reps: 10, side: true }, { reps: 10 });
    let s = run(plan, createPlayer(plan, 0), [
      { type: "primary", now: 1 },
      { type: "tick", now: 20 * SEC },
      { type: "primary", now: 21 * SEC },
      { type: "previous", now: 22 * SEC },
      { type: "primary", now: 23 * SEC },
    ]);
    expect(s.setsDone[0]).toBe(1);
    expect(s.redone ?? [0]).toEqual(expect.arrayContaining([0]));
    s = run(plan, s, [
      { type: "tick", now: 40 * SEC },
      { type: "primary", now: 41 * SEC },
    ]);
    expect(s.redone?.[0]).toBe(1);
  });

  test("restart sur un tenu : retour à « Démarrer », minuteur éteint ; en pause : la pause est close", () => {
    const plan = planOf({ hold: 30 });
    let s = run(plan, createPlayer(plan, 0), [
      { type: "primary", now: 0 },
      { type: "tick", now: 6 * SEC },
    ]);
    expect(currentSegment(plan, s)).toMatchObject({ kind: "work" });
    s = reducePlayer(plan, s, { type: "pause", now: 10 * SEC });
    s = reducePlayer(plan, s, { type: "restart", now: 30 * SEC });
    expect(currentSegment(plan, s)).toEqual({ kind: "start" });
    expect(s.timer).toBeNull();
    expect(s.pausedAt).toBeNull();
    expect(s.pausedMs).toBe(20 * SEC);
  });

  test("restart au bout du plan : même référence", () => {
    const plan = planOf({ reps: 10 });
    const end = reducePlayer(plan, createPlayer(plan, 0), { type: "skip", now: 1 });
    expect(isAtEnd(plan, end)).toBe(true);
    expect(reducePlayer(plan, end, { type: "restart", now: 2 })).toBe(end);
  });

  test("restDelta : +15 allonge le repos, −15 sous le reste termine le repos", () => {
    const plan = planOf({ sets: 2, reps: 10, rest: 60 });
    const r = reducePlayer(plan, createPlayer(plan, 0), { type: "primary", now: 0 });
    expect(r.timer).toEqual({ endsAt: 60 * SEC });
    const plus = reducePlayer(plan, r, { type: "restDelta", now: SEC, seconds: 15 });
    expect(plus.timer).toEqual({ endsAt: 75 * SEC });
    const minus = reducePlayer(plan, r, { type: "restDelta", now: 50 * SEC, seconds: -15 });
    expect(currentSegment(plan, minus)).toMatchObject({ kind: "work", set: 2 });
    const paused = reducePlayer(plan, r, { type: "pause", now: 20 * SEC });
    const pm = reducePlayer(plan, paused, { type: "restDelta", now: 21 * SEC, seconds: 15 });
    expect(pm.timer).toEqual({ remainingMs: 55 * SEC });
  });

  test("restDelta hors repos : même référence", () => {
    const plan = planOf({ hold: 30 });
    const s = run(plan, createPlayer(plan, 0), [{ type: "primary", now: 0 }]);
    expect(reducePlayer(plan, s, { type: "restDelta", now: 1, seconds: 15 })).toBe(s);
  });

  test("toSeanceEntry stopped : étapes atteintes seulement, plannedSteps = plan", () => {
    const doses = Array.from({ length: 9 }, () => ({ sets: 2, reps: 10 }) as Dose);
    const plan = planOf(...doses);
    const upTo = (n: number) =>
      Array.from({ length: n }, (_, i): PlayerEvent => ({ type: "primary", now: i + 1 }));
    // 3 étapes finies (6 séries), puis 1 série de la 4e.
    const s = run(plan, createPlayer(plan, 0), upTo(7));
    const e = toSeanceEntry(plan, s, { ...entryArgs(SEC), stopped: true });
    expect(e).toMatchObject({ status: "stopped", plannedSteps: 9 });
    expect(e.steps).toHaveLength(4);
    expect(SeanceEntry.safeParse(e).success).toBe(true);
    const s2 = run(plan, createPlayer(plan, 0), upTo(6));
    expect(toSeanceEntry(plan, s2, { ...entryArgs(SEC), stopped: true }).steps).toHaveLength(3);
  });

  test("toSeanceEntry stopped : étape courante passée comptée", () => {
    const plan = planOf({ reps: 10 }, { reps: 10 }, { reps: 10 });
    const s = run(plan, createPlayer(plan, 0), [
      { type: "primary", now: 1 },
      { type: "skip", now: 2 },
      { type: "previous", now: 3 },
      { type: "skip", now: 4 },
    ]);
    expect(toSeanceEntry(plan, s, { ...entryArgs(SEC), stopped: true }).steps).toHaveLength(2);
  });

  test("toSeanceEntry stopped : note de douleur sur l'étape courante gardée", () => {
    const plan = planOf({ reps: 10 }, { reps: 10 }, { reps: 10 });
    const s = run(plan, createPlayer(plan, 0), [
      { type: "primary", now: 1 },
      { type: "note", now: 2, step: 1, note: { note: "Mal", pain: 6 } },
    ]);
    const e = toSeanceEntry(plan, s, { ...entryArgs(SEC), stopped: true });
    expect(e.steps).toHaveLength(2);
    expect(e.steps[1]).toMatchObject({ note: "Mal", pain: 6 });
  });

  test("état d'avant 11c (sans notes, skipped avec raison) : lu sans planter", () => {
    const plan = planOf({ reps: 10 }, { reps: 10 }, { reps: 10 });
    const old = {
      ...reducePlayer(plan, createPlayer(plan, 0), { type: "skip", now: 1 }),
      skipped: [{ reason: "time" as const }, null, null],
      notes: undefined,
    };
    const s = run(plan, old, [
      { type: "note", now: 2, step: 1, note: { note: "x" } },
      { type: "primary", now: 3 },
      { type: "previous", now: 4 },
    ]);
    expect(s.stepIndex).toBe(1);
    const e = toSeanceEntry(plan, s, entryArgs(SEC));
    expect(e.steps[0]).toMatchObject({ state: "skipped", reason: "time" });
    expect(e.steps[1]).toMatchObject({ note: "x" });
  });

  test("hasProgress : faux au départ, vrai après une série ou un passage", () => {
    const plan = planOf({ reps: 10 }, { reps: 10 });
    const s0 = createPlayer(plan, 0);
    expect(hasProgress(s0)).toBe(false);
    expect(hasProgress(reducePlayer(plan, s0, { type: "primary", now: 1 }))).toBe(true);
    expect(hasProgress(reducePlayer(plan, s0, { type: "skip", now: 1 }))).toBe(true);
  });
});

describe("étape de test (lot 17b, relectures)", () => {
  const repere = { slug: "t", kind: "nombre", label: "Mon test", paliers: [5] } as never;
  const plan = (): PlanStep[] => [
    ...planOf({ reps: 10 }),
    {
      step: { id: "test-1", label: "", repere: "t" },
      phase: "Bilan",
      repere,
      adjusted: false,
      caution: false,
      segments: buildSegments(undefined),
    },
  ];

  test("journal : une étape de test porte le nom du test, jamais un libellé vide", () => {
    const p = plan();
    const s = run(p, createPlayer(p, 0), [{ type: "primary", now: 1 }]);
    const steps = toSeanceEntry(p, s, entryArgs(10 * SEC)).steps;
    expect(steps[1]!.label).toBe("Mon test");
  });

  test("previous sur un test répondu garde sa réponse : l'arrêt le compte fait, le relevé reste cohérent", () => {
    const p = plan();
    let s = run(p, createPlayer(p, 0), [{ type: "primary", now: 1 }]);
    s = reducePlayer(p, s, { type: "test", now: 2, id: "test-1", before: null, value: 3 });
    s = reducePlayer(p, s, { type: "previous", now: 3 });
    expect(s.stepIndex).toBe(1);
    const e = toSeanceEntry(p, s, { ...entryArgs(10 * SEC), stopped: true });
    expect(e.steps[1]).toMatchObject({ id: "test-1", state: "done" });
  });

  test("previous sur un test passé garde « passé »", () => {
    const p = plan();
    let s = run(p, createPlayer(p, 0), [{ type: "primary", now: 1 }]);
    s = reducePlayer(p, s, { type: "test", now: 2, id: "test-1", before: null, value: null });
    s = reducePlayer(p, s, { type: "previous", now: 3 });
    const e = toSeanceEntry(p, s, { ...entryArgs(10 * SEC), stopped: true });
    expect(e.steps[1]).toMatchObject({ state: "skipped" });
  });
});
