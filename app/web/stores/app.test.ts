// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { createPinia, setActivePinia } from "pinia";
import { describe, expect, test } from "vitest";
import { bundleFixture, programmeFixture } from "../../test/fixtures/bundle";
import { adjustmentKey, makeDb } from "../db";
import { appDeps, useAppStore } from "./app";

describe("store : ajustements au changement de semaine", () => {
  test("load élague, en base aussi, un ajustement dont la base n'est plus la dose prévue", async () => {
    const db = makeDb(crypto.randomUUID());
    appDeps.db = db;
    appDeps.today = () => "2026-11-23"; // semaine 4 : pompes 3 × 12
    await db.bundle.put({
      id: "current",
      bundle: { ...bundleFixture, programme: programmeFixture },
      importedAt: "2026-11-01T08:00:00.000Z",
    });
    const mk = (step: string, basedOn: object) => ({
      seance: "renfo",
      step,
      basedOn,
      dose: { sets: 2, reps: 8, rest: 60 },
      key: adjustmentKey("renfo", step),
    });
    await db.adjustments.bulkPut([
      mk("pompes", { sets: 3, reps: 10, rest: 60 }), // dose de la semaine 1 : périmée
    ]);
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    expect(store.adjustments).toEqual([]);
    expect(await db.adjustments.count()).toBe(0);

    await db.adjustments.put(mk("pompes", { sets: 3, reps: 12, rest: 60 }));
    await store.load();
    expect(store.adjustments).toHaveLength(1);
    expect(await db.adjustments.count()).toBe(1);
  });
});
