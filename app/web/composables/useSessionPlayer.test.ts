// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { strToU8, zipSync } from "fflate";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { effectScope, type EffectScope } from "vue";
import { buildPlan, buildSegments, currentSegment, type PlanStep } from "../../domain/player";
import { RepereFrontmatter, releveEntry } from "../../domain/reperes";
import type { Dose } from "../../domain/schema";
import { bundleFixture } from "../../test/fixtures/bundle";
import { importBundle, makeDb, type SportDb } from "../db";
import { appDeps, useAppStore } from "../stores/app";
import { ABSENCE_LIMIT_MS, useSessionPlayer } from "./useSessionPlayer";

const SEC = 1000;
/** Horloge et minuteries simulées ; `setImmediate` reste réel pour fake-indexeddb. */
const FAKED: NonNullable<Parameters<typeof vi.useFakeTimers>[0]>["toFake"] = [
  "setTimeout",
  "clearTimeout",
  "setInterval",
  "clearInterval",
  "Date",
];

const planOf = (...doses: (Dose | undefined)[]): PlanStep[] =>
  doses.map((dose, i) => ({
    step: { id: `etape-${i + 1}`, label: `Étape ${i + 1}`, ...(dose ? { dose } : {}) },
    phase: "Corps",
    ...(dose ? { dose } : {}),
    adjusted: false,
    caution: false,
    segments: buildSegments(dose),
  }));

const startArgs = (plan: PlanStep[]) => ({
  seance: "renfo",
  plan,
  date: "2026-11-23",
  week: 4,
  programme: "base",
});

let db: SportDb;
let clock = 0;
const now = () => clock;
const scopes: EffectScope[] = [];

/** Une instance par « page » : sa propre portée, comme un composant monté. */
function player(n: () => number = now) {
  const scope = effectScope();
  scopes.push(scope);
  return scope.run(() => useSessionPlayer(db, n))!;
}

/** Rechargement de la page : les instances précédentes s'arrêtent, nouveau store. */
function reload() {
  scopes.splice(0).forEach((s) => s.stop());
  setActivePinia(createPinia());
}

const stored = async () => (await db.session.get("current"))!;

beforeEach(() => {
  db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  setActivePinia(createPinia());
  clock = 0;
});

afterEach(() => {
  scopes.splice(0).forEach((s) => s.stop());
  vi.useRealTimers();
});

describe("useSessionPlayer", () => {
  test("constantes", () => {
    expect(ABSENCE_LIMIT_MS).toBe(120_000);
  });

  test("chaque événement est persisté", async () => {
    const p = player();
    await p.start(startArgs(planOf({ reps: 10 }, { reps: 8 })));
    const row = await stored();
    expect(row).toMatchObject({ seance: "renfo", date: "2026-11-23", week: 4, programme: "base" });
    expect(row.state.segmentIndex).toBe(0);
    clock = 3 * SEC;
    await p.send({ type: "primary" });
    expect((await stored()).state.stepIndex).toBe(1);
    expect((await stored()).lastSeenAt).toBe(3 * SEC);
  });

  test("instance dont la portée est close : start écrit la séance mais ne lance aucune boucle", async () => {
    vi.useFakeTimers({ toFake: FAKED });
    const p = player();
    scopes.splice(0).forEach((s) => s.stop()); // l'écran qui l'a créée est démonté
    await p.start(startArgs(planOf({ hold: 20 })));
    expect((await stored()).seance).toBe("renfo");
    expect(vi.getTimerCount()).toBe(0);
  });

  test("la séance du store suit le lecteur (start, send, discard)", async () => {
    const store = useAppStore();
    const p = player();
    await p.start(startArgs(planOf({ reps: 10 }, { reps: 8 })));
    expect(store.session?.seance).toBe("renfo");
    await p.send({ type: "primary" });
    expect(store.session?.state.stepIndex).toBe(1);
    await p.discard();
    expect(store.session).toBeNull();
    expect(p.session.value).toBeNull();
    expect(await db.session.get("current")).toBeUndefined();
  });

  test("finish applique tick d'abord : un tenu écoulé compte, la fin est datée de sa fin", async () => {
    const p = player();
    await p.start(startArgs(planOf({ hold: 20 })));
    await p.send({ type: "primary" }); // prep 5 s puis tenu 20 s : fin à 25 s
    clock = 100 * SEC;
    await p.send({ type: "finish" });
    const s = (await stored()).state;
    expect(s.finished).toBe(true);
    expect(s.setsDone).toEqual([1]);
    expect(s.endedAt).toBe(25 * SEC);
  });

  test("send applique tick avant l'événement : pas d'action sur un segment périmé", async () => {
    // Repos de 60 s, puis série 2 manuelle. À 70 s, le repos est fini : skipRest ne fait rien,
    // mais primary valide la série 2 (et non le repos déjà écoulé).
    const p = player();
    await p.start(startArgs(planOf({ sets: 2, reps: 10, rest: 60 })));
    await p.send({ type: "primary" }); // repos jusqu'à 60 s
    clock = 70 * SEC;
    await p.send({ type: "skipRest" });
    const s = p.session.value!;
    expect(currentSegment(s.plan, s.state)).toMatchObject({ kind: "work", set: 2 });
    await p.send({ type: "primary" });
    expect(p.session.value!.state.setsDone[0]).toBe(2);
  });

  test("send : pause tardive gèle le bon segment", async () => {
    const p = player();
    await p.start(startArgs(planOf({ hold: 30 })));
    await p.send({ type: "primary" }); // prep 0–5, tenu 5–35
    clock = 15 * SEC;
    await p.send({ type: "pause" });
    const s = p.session.value!.state;
    expect(currentSegment(p.session.value!.plan, s)).toMatchObject({ kind: "work" });
    expect(s.timer).toEqual({ remainingMs: 20 * SEC });
  });

  test("send : skip tardif passe l'étape réellement en cours, avec raison et douleur", async () => {
    const p = player();
    await p.start(startArgs(planOf({ hold: 10 }, { reps: 10 }, { reps: 5 })));
    await p.send({ type: "primary" }); // tenu fini à 15 s → étape 2
    clock = 20 * SEC;
    await p.send({ type: "skip", reason: "pain", pain: 5 });
    const s = p.session.value!.state;
    expect(s.skipped).toEqual([null, { reason: "pain", pain: 5 }, null]);
    expect(s.stepIndex).toBe(2);
  });

  test("reprise après rechargement : même étape, minuteur recalculé", async () => {
    const a = player();
    await a.start(startArgs(planOf({ hold: 30 }, { reps: 10 })));
    await a.send({ type: "primary" }); // Démarrer à t=0
    clock = 12 * SEC;
    reload();
    const b = player();
    expect(await b.resume()).toBe(true);
    expect(b.session.value!.state.stepIndex).toBe(0);
    expect(b.remaining.value).toBe(30 - (12 - 5));
    expect(useAppStore().session?.seance).toBe("renfo");
  });

  test("reprise après un nouvel import : l'instantané du plan sert toujours", async () => {
    const bundle = bundleFixture;
    const plan = buildPlan({ bundle, seance: "mixte", day: "lun", week: 1, adjustments: [] });
    const a = player();
    await a.start({ ...startArgs(plan), seance: "mixte" });
    const json = (v: unknown) => strToU8(JSON.stringify(v));
    const zip = zipSync({
      "manifest.json": json(bundle.manifest),
      "exos.json": json(bundle.exos),
      "seances.json": json(bundle.seances.filter((s) => s.slug !== "mixte")),
      "programme.json": json(null),
      "conseils.json": json([]),
    });
    expect((await importBundle(db, zip, "2026-11-23")).ok).toBe(true);
    reload();
    const b = player();
    expect(await b.resume()).toBe(true);
    expect(b.session.value!.plan).toEqual(plan);
  });

  test("resume sans séance en cours → false", async () => {
    expect(await player().resume()).toBe(false);
  });

  test("discard vide la séance en cours", async () => {
    const p = player();
    await p.start(startArgs(planOf({ reps: 10 })));
    await p.discard();
    expect(await db.session.get("current")).toBeUndefined();
    reload();
    expect(await player().resume()).toBe(false);
  });

  test("absence longue : en pause là où on l'a quitté", async () => {
    const a = player();
    await a.start(startArgs(planOf({ hold: 30 }, { reps: 10 })));
    await a.send({ type: "primary" }); // Démarrer à t=0
    reload();
    await db.session.update("current", { lastSeenAt: 12 * SEC });
    clock = 10 * 60 * SEC;
    const b = player();
    expect(await b.resume()).toBe(true);
    const s = b.session.value!.state;
    expect(s.stepIndex).toBe(0);
    expect(s.pausedAt).toBe(12 * SEC);
    expect(s.timer).toEqual({ remainingMs: 23 * SEC });
    expect(b.remaining.value).toBe(23);
    expect(s.finished).toBe(false);
    expect(s.setsDone[0]).toBe(0);
  });

  test("absence courte (≤ 120 s) : rattrapage, pas de pause", async () => {
    const a = player();
    await a.start(startArgs(planOf({ sets: 2, hold: 30, rest: 30 }, { reps: 10 })));
    await a.send({ type: "primary" });
    clock = 85 * SEC; // prep 5, tenu 30, repos 30 (se placer compris) → série 2 à 65 s, 10 s restantes
    reload();
    const b = player();
    expect(await b.resume()).toBe(true);
    const s = b.session.value!.state;
    expect(s.pausedAt).toBeNull();
    expect(s.setsDone[0]).toBe(1);
    expect(b.remaining.value).toBe(10);
  });

  test("quitter l'écran sur un segment manuel : pause, la durée active ne compte pas l'absence", async () => {
    const p = player();
    await p.start(startArgs(planOf(undefined, { reps: 10 })));
    clock = 30 * SEC;
    await p.leave();
    expect(p.session.value!.state.pausedAt).toBe(30 * SEC);
    clock = 90 * SEC;
    await p.send({ type: "resume" });
    const s = p.session.value!.state;
    expect(s.pausedAt).toBeNull();
    expect(clock - s.startedAt - s.pausedMs).toBe(30 * SEC);
  });

  test("témoin : écran verrouillé (onHidden) puis retour sous 120 s, pas de pause", async () => {
    const p = player();
    await p.start(startArgs(planOf(undefined, { reps: 10 })));
    clock = 30 * SEC;
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(async () => expect((await stored()).lastSeenAt).toBe(30 * SEC));
    clock = 90 * SEC;
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(async () => expect((await stored()).lastSeenAt).toBe(90 * SEC));
    const s = p.session.value!.state;
    expect(s.pausedAt).toBeNull();
    expect(clock - s.startedAt - s.pausedMs).toBe(90 * SEC);
  });

  test("quitter à la fin de la séance : pas de pause", async () => {
    const p = player();
    await p.start(startArgs(planOf(undefined)));
    await p.send({ type: "primary" }); // étape faite, fin atteinte
    clock = 10 * SEC;
    await p.leave();
    expect(p.session.value!.state.pausedAt).toBeNull();
  });

  test("retour visible après une absence longue : pause datée de lastSeenAt", async () => {
    const p = player();
    await p.start(startArgs(planOf({ hold: 30 }, { reps: 10 })));
    await p.send({ type: "primary" });
    clock = 12 * SEC;
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(async () => expect((await stored()).lastSeenAt).toBe(12 * SEC));
    clock = 12 * SEC + ABSENCE_LIMIT_MS + 1;
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => expect(p.session.value!.state.pausedAt).toBe(12 * SEC));
    expect(p.remaining.value).toBe(23);
  });

  test("passer : lastSkip porte l'étape passée ; undoSkip rétablit l'état d'avant ; effacé au prochain send", async () => {
    const p = player();
    await p.start(startArgs(planOf({ reps: 10 }, { reps: 5 })));
    const before = p.session.value!.state;
    await p.send({ type: "skip" });
    expect(p.session.value!.state.stepIndex).toBe(1);
    expect(p.lastSkip.value).toEqual({ step: 0, label: "Étape 1" });
    await p.undoSkip();
    expect(p.session.value!.state).toEqual(before);
    expect(p.lastSkip.value).toBeNull();
    expect((await stored()).state).toEqual(before);

    await p.send({ type: "skip" });
    await p.send({ type: "primary" });
    expect(p.lastSkip.value).toBeNull();
    await p.undoSkip(); // plus rien à annuler
    expect(p.session.value!.state.stepIndex).toBe(2);
  });

  test("replace : nouveau plan et nouvel état persistés", async () => {
    const p = player();
    const plan = planOf({ reps: 10 });
    await p.start(startArgs(plan));
    const plan2 = planOf({ sets: 2, reps: 8 });
    const state2 = { ...p.session.value!.state, setsDone: [1] };
    await p.replace(plan2, state2);
    expect(p.session.value!.plan).toEqual(plan2);
    expect((await stored()).plan).toEqual(plan2);
    expect((await stored()).state.setsDone).toEqual([1]);
  });

  test("séance réglée par le store (jour passé) : le lecteur la lâche et ne la réécrit pas", async () => {
    const store = useAppStore();
    const p = player();
    await p.start(startArgs(planOf({ reps: 10 }, { reps: 8 })));
    await store.discard();
    expect(p.session.value).toBeNull();
    clock = 5 * SEC;
    await p.send({ type: "primary" });
    expect(store.session).toBeNull();
    expect(await db.session.get("current")).toBeUndefined();
  });

  test("leave met en pause un minuteur qui tourne ou un segment manuel", async () => {
    const p = player();
    await p.start(startArgs(planOf({ hold: 30 })));
    await p.leave(); // segment « Démarrer » (manuel) : en pause aussi
    expect(p.session.value!.state.pausedAt).toBe(0);
    await p.send({ type: "resume" });
    await p.send({ type: "primary" });
    clock = 8 * SEC;
    await p.leave();
    expect(p.session.value!.state.pausedAt).toBe(8 * SEC);
    expect((await stored()).state.pausedAt).toBe(8 * SEC);
    await p.leave(); // déjà en pause : inchangé
    expect(p.session.value!.state.pausedAt).toBe(8 * SEC);
  });

  test("countdown : 3, 2, 1 puis null au segment suivant", async () => {
    vi.useFakeTimers({ toFake: FAKED });
    vi.setSystemTime(0);
    const p = player(() => Date.now());
    await p.start(startArgs(planOf({ hold: 10 }, { reps: 5 })));
    await p.send({ type: "primary" }); // prep 0–5 s
    expect(p.countdown.value).toBeNull();
    const seen: (number | null)[] = [];
    for (let t = 1; t <= 6; t++) {
      await vi.advanceTimersByTimeAsync(SEC);
      seen.push(p.countdown.value);
    }
    // t = 1..4 : 4, 3, 2, 1 restantes → null, 3, 2, 1 ; t = 5 : tenu (10 s) → null ; t = 6 → null
    expect(seen).toEqual([null, 3, 2, 1, null, null]);
    expect(p.segmentEnds.value).toBe(1);
  });

  test("la boucle envoie tick : le segment suivant arrive tout seul et se persiste", async () => {
    vi.useFakeTimers({ toFake: FAKED });
    vi.setSystemTime(0);
    const p = player(() => Date.now());
    await p.start(startArgs(planOf({ hold: 10 }, { reps: 5 })));
    await p.send({ type: "primary" });
    await vi.advanceTimersByTimeAsync(16 * SEC);
    expect(p.session.value!.state.stepIndex).toBe(1);
    expect(p.remaining.value).toBeNull();
    expect(p.segmentEnds.value).toBe(2);
    vi.useRealTimers();
    await vi.waitFor(async () => expect((await stored()).state.stepIndex).toBe(1));
  });

  test("finish : séance terminée gardée telle quelle", async () => {
    const p = player();
    await p.start(startArgs(planOf({ reps: 10 }, { reps: 5 })));
    await p.send({ type: "primary" });
    await p.send({ type: "finish" });
    expect(p.session.value!.state.finished).toBe(true);
    expect((await stored()).state.finished).toBe(true);
  });
});

describe("useSessionPlayer : tests d'un bilan", () => {
  const repere = RepereFrontmatter.parse({
    label: "Planche",
    kind: "palier",
    paliers: ["Genoux", "Pieds"],
  });
  const planche = { ...repere, slug: "planche" };
  const bilanPlan = (): PlanStep[] => [
    planOf(undefined)[0]!,
    {
      step: { id: "t1", label: "", repere: "planche" },
      phase: "Bilan",
      repere: planche,
      adjusted: false,
      caution: false,
      segments: buildSegments(undefined),
    },
  ];
  const morning = releveEntry({
    repere: planche,
    date: "2026-11-23",
    value: 1,
    note: "Matin",
    now: "2026-11-23T07:00:00.000Z",
  });
  const releves = async () => (await db.journal.toArray()).filter((e) => e.kind === "releve");

  async function atTest() {
    const p = player();
    await p.start(startArgs(bilanPlan()));
    await p.send({ type: "primary" });
    return p;
  }

  test("valider : état et relevé en base, journal du store relu", async () => {
    const store = useAppStore();
    const p = await atTest();
    await p.answerTest(2);
    expect((await stored()).state.tests?.t1).toEqual({ before: null, value: 2 });
    expect(await releves()).toMatchObject([{ repere: "planche", value: 2, date: "2026-11-23" }]);
    expect(store.journal).toMatchObject([{ kind: "releve", value: 2 }]);
    expect(p.lastSkip.value).toBeNull();
  });

  test("passer d'emblée : relevé du matin intact, pas de bandeau « Annuler »", async () => {
    const store = useAppStore();
    await store.saveEntries([morning]);
    const p = await atTest();
    await p.answerTest(null);
    expect(await releves()).toEqual([morning]);
    expect((await stored()).state.skipped[1]).toEqual({});
    expect(p.lastSkip.value).toBeNull();
  });

  test("valider → précédent → passer : relevé du matin rétabli ; discard le laisse", async () => {
    const store = useAppStore();
    await store.saveEntries([morning]);
    const p = await atTest();
    clock = 5 * SEC;
    await p.answerTest(2);
    await p.send({ type: "previous" });
    clock = 9 * SEC;
    await p.answerTest(null);
    expect(await releves()).toEqual([{ ...morning, updatedAt: new Date(9 * SEC).toISOString() }]);
    await p.discard();
    expect(await releves()).toHaveLength(1);
  });

  test("reprise après fermeture : `before` gardé, passer efface le relevé du bilan", async () => {
    const p = await atTest();
    await p.answerTest(2);
    await p.send({ type: "previous" });
    reload();
    const store = useAppStore();
    await store.refreshJournal(db);
    const q = player();
    expect(await q.resume()).toBe(true);
    expect(q.session.value!.state.tests?.t1).toEqual({ before: null, value: 2 });
    await q.answerTest(null);
    expect(await releves()).toMatchObject([{ removed: true }]);
    expect(store.journal.filter((e) => e.kind === "releve")).toEqual([]);
  });

  test("écriture refusée : l'erreur remonte, l'état reste, on peut réessayer", async () => {
    const p = await atTest();
    const before = await stored();
    const spy = vi.spyOn(db.session, "put").mockRejectedValueOnce(new Error("quota"));
    await expect(p.answerTest(2)).rejects.toThrow("quota");
    spy.mockRestore();
    expect(p.session.value!.state.tests).toBeUndefined();
    expect(await stored()).toEqual(before);
    await p.answerTest(2);
    expect((await stored()).state.tests?.t1).toEqual({ before: null, value: 2 });
    expect(await releves()).toHaveLength(1);
  });

  test("hors étape de test : rien ne se passe", async () => {
    const p = player();
    await p.start(startArgs(bilanPlan()));
    const before = await stored();
    await p.answerTest(1);
    expect(await stored()).toEqual(before);
    expect(await releves()).toEqual([]);
  });
});
