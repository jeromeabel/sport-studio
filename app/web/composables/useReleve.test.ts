// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test } from "vitest";
import { bundleFixture } from "../../test/fixtures/bundle";
import { releveEntry, relevesOf, repereView, type Repere } from "../../domain/reperes";
import { makeDb } from "../db";
import { appDeps, useAppStore } from "../stores/app";
import { useReleve } from "./useReleve";

const TODAY = "2026-12-02";
const lacets: Repere = {
  slug: "lacets",
  kind: "palier",
  label: "Lacets",
  how: [],
  paliers: ["Assis", "Debout"],
  every: 1,
  order: 1,
  part: "geste",
};

beforeEach(async () => {
  setActivePinia(createPinia());
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => TODAY;
  await db.bundle.put({
    id: "current",
    bundle: { ...bundleFixture, reperes: [lacets] },
    importedAt: "2026-11-01T08:00:00.000Z",
  });
  await useAppStore().load();
});

describe("corriger un relevé déclaré (lot 18, P3)", () => {
  test("le mode et la quantité sont gardés : jamais un palier atteint", async () => {
    const store = useAppStore();
    const declared = releveEntry({
      repere: lacets,
      date: "2026-11-20",
      value: 2,
      mode: "declare",
      now: "2026-11-20T08:00:00.000Z",
    });
    await store.saveEntries([declared]);
    const releve = useReleve();
    releve.open({ repere: lacets } as never, declared);
    await releve.save({ value: 1, date: "2026-11-20", note: "Corrigé" });
    const [saved] = relevesOf(store.journal, "lacets");
    expect(saved).toMatchObject({ value: 1, mode: "declare", note: "Corrigé" });
    expect(repereView(lacets, store.journal, TODAY).reached).toBe(0);
  });
});

describe("corriger un « je ne sais pas » ou un « je passe » (lot 18)", () => {
  for (const mode of ["inconnu", "passe"] as const) {
    test(`${mode} corrigé par une vraie valeur : le mode tombe`, async () => {
      const store = useAppStore();
      const first = releveEntry({
        repere: lacets,
        date: "2026-11-20",
        value: 0,
        mode,
        now: "2026-11-20T08:00:00.000Z",
      });
      await store.saveEntries([first]);
      const releve = useReleve();
      releve.open({ repere: lacets } as never, first);
      await releve.save({ value: 2, date: "2026-11-20", note: "" });
      const [saved] = relevesOf(store.journal, "lacets");
      expect(saved).toMatchObject({ value: 2 });
      expect(saved).not.toHaveProperty("mode");
    });
  }
});
