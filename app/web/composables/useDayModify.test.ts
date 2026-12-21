// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test } from "vitest";
import { buildPlan, type PlayerState } from "../../domain/player";
import { bundleFixture } from "../../test/fixtures/bundle";
import { makeDb, type SportDb } from "../db";
import { appDeps, useAppStore } from "../stores/app";
import { useDayModify } from "./useDayModify";
import { useDayState } from "./useDayState";

// Programme de la fixture : départ lundi 2026-11-02, 4 semaines, « renfo » chaque lundi.
const TODAY = "2026-11-18"; // mercredi, semaine 3
const NEXT_MONDAY = "2026-11-23"; // semaine 4
const LAST_MONDAY = "2026-11-16";

let db: SportDb;

async function load(today = TODAY): Promise<void> {
  setActivePinia(createPinia());
  appDeps.today = () => today;
  await useAppStore().load();
}

beforeEach(async () => {
  db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.checkMs = 0;
  await db.bundle.put({
    id: "current",
    bundle: bundleFixture,
    importedAt: "2026-11-01T08:00:00.000Z",
  });
});

function modifyOf(date: string, onOther: () => void = () => {}) {
  const state = useDayState(() => date);
  return { state, modify: useDayModify(state, { onOther }) };
}

describe("« Modifier » d'un jour quelconque (lot 21b)", () => {
  test("jour à venir avec une séance prévue : reporter, changer, retirer", async () => {
    await load();
    const { modify } = modifyOf(NEXT_MONDAY);
    expect(modify.choices.value.map((c) => c.id)).toEqual(["move", "change", "drop"]);
  });

  test("retirer un jour à venir : un imprévu « dropped » à ce jour", async () => {
    await load();
    const store = useAppStore();
    const { modify } = modifyOf(NEXT_MONDAY);
    const drop = modify.choices.value.find((c) => c.id === "drop");
    expect(drop).toBeDefined();
    await modify.pick(drop!);
    const imprevus = store.journal.filter((e) => e.kind === "imprevu");
    expect(imprevus).toHaveLength(1);
    expect(imprevus[0]).toMatchObject({
      kind: "imprevu",
      date: NEXT_MONDAY,
      seance: "renfo",
      choice: "dropped",
    });
  });

  test("jour passé : jamais de report", async () => {
    await load();
    const { modify } = modifyOf(LAST_MONDAY);
    const ids = modify.choices.value.map((c) => c.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).not.toContain("move");
  });

  test("séance en cours : aucun choix", async () => {
    const plan = buildPlan({
      bundle: bundleFixture,
      seance: "renfo",
      day: "lun",
      week: 4,
      adjustments: [],
    });
    const startedAt = new Date(2026, 10, 23, 9).getTime();
    const state: PlayerState = {
      stepIndex: 1,
      segmentIndex: 0,
      timer: null,
      setsDone: [],
      skipped: [],
      finished: false,
      startedAt,
      pausedAt: null,
      pausedMs: 0,
      endedAt: null,
    };
    await db.session.put({
      id: "current",
      seance: "renfo",
      date: NEXT_MONDAY,
      week: 4,
      plan,
      state,
      lastSeenAt: startedAt,
    });
    await load(NEXT_MONDAY);
    const { state: day, modify } = modifyOf(NEXT_MONDAY);
    expect(day.card.value.state).toBe("running");
    expect(modify.choices.value).toEqual([]);
  });

  test("plusieurs choix : « Modifier » ouvre la feuille, sans quitter la page", async () => {
    await load();
    let other = 0;
    const { modify } = modifyOf(NEXT_MONDAY, () => other++);
    modify.modify();
    expect(modify.open.value).toBe(true);
    expect(other).toBe(0);
  });

  test("« Changer » mène à la page des choix", async () => {
    await load();
    let other = 0;
    const { modify } = modifyOf(NEXT_MONDAY, () => other++);
    const change = modify.choices.value.find((c) => c.id === "change");
    await modify.pick(change!);
    expect(other).toBe(1);
  });
});
