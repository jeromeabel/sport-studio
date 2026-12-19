// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { createPinia, setActivePinia } from "pinia";
import { describe, expect, test, vi } from "vitest";
import { declaredSeanceEntry, dropEntry } from "../../domain/gestures";
import type { JournalEntry } from "../../domain/journal";
import { mergeJournal } from "../../domain/journal-note";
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

const staleAdj = (basedOn: object) => ({
  seance: "renfo",
  step: "pompes",
  basedOn,
  dose: { sets: 2, reps: 8, rest: 60 },
  key: adjustmentKey("renfo", "pompes"),
});

async function seeded(today: string) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => today;
  await db.bundle.put({
    id: "current",
    bundle: { ...bundleFixture, programme: programmeFixture },
    importedAt: "2026-11-01T08:00:00.000Z",
  });
  return db;
}

describe("store : élagage qui échoue", () => {
  test("bulkDelete rejeté : load réussit, la liste filtrée vaut en mémoire", async () => {
    const db = await seeded("2026-11-23");
    await db.adjustments.put(staleAdj({ sets: 3, reps: 10, rest: 60 }));
    db.adjustments.bulkDelete = vi.fn(() => Promise.reject(new Error("quota"))) as never;
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    expect(store.status).toBe("ready");
    expect(store.loadError).toBeNull();
    expect(store.adjustments).toEqual([]);
  });
});

describe("store : aujourd'hui relu", () => {
  test("refreshToday : nouvelle date, ajustement périmé élagué", async () => {
    const db = await seeded("2026-11-08"); // semaine 1 : pompes 3 × 10
    await db.adjustments.put(staleAdj({ sets: 3, reps: 10, rest: 60 }));
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    expect(store.adjustments).toHaveLength(1);
    expect(store.currentWeek).toBe(1);

    appDeps.today = () => "2026-11-09"; // semaine 2 : pompes 3 × 12
    await store.refreshToday();
    expect(store.today).toBe("2026-11-09");
    expect(store.currentWeek).toBe(2);
    expect(store.adjustments).toEqual([]);
    expect(await db.adjustments.count()).toBe(0);
  });
});

describe("store : bundle relu de la base", () => {
  test("exercice sans equipment (import ancien) : défaut [] appliqué", async () => {
    const db = await seeded("2026-11-09");
    const exos = bundleFixture.exos.map((e) =>
      Object.fromEntries(Object.entries(e).filter(([k]) => k !== "equipment")),
    );
    await db.bundle.put({
      id: "current",
      bundle: { ...bundleFixture, exos } as never,
      importedAt: "2026-11-01T08:00:00.000Z",
    });
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    expect(store.bundle?.exos.every((e) => Array.isArray(e.equipment))).toBe(true);
  });
});

describe("store : bundle format 1", () => {
  test("normalize d'un bundle format 1 : conseils vaut [], accueil non vide", async () => {
    const db = makeDb(crypto.randomUUID());
    appDeps.db = db;
    appDeps.today = () => "2026-11-23";
    const old: Partial<typeof bundleFixture> = { ...bundleFixture, programme: programmeFixture };
    delete old.conseils;
    await db.bundle.put({
      id: "current",
      bundle: old as unknown as typeof bundleFixture,
      importedAt: "2026-11-01T08:00:00.000Z",
    });
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    expect(store.status).toBe("ready");
    expect(store.bundle?.conseils).toEqual([]);
    expect(store.bundle?.seances.length).toBeGreaterThan(0);
  });
});

describe("store : ajustement « Cette fois »", () => {
  test("daté et durable coexistent ; effacer le daté garde le durable", async () => {
    const db = await seeded("2026-11-23");
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    const base = {
      seance: "renfo",
      step: "pompes",
      basedOn: { sets: 3, reps: 12, rest: 60 },
      dose: { sets: 2, reps: 8, rest: 60 },
    };
    await store.setAdjustment(base);
    await store.setAdjustment({
      ...base,
      dose: { sets: 1, reps: 8, rest: 60 },
      date: "2026-11-23",
    });
    expect(store.adjustments).toHaveLength(2);
    expect(await db.adjustments.get(adjustmentKey("renfo", "pompes", "2026-11-23"))).toBeTruthy();
    await store.clearAdjustment("renfo", "pompes", "2026-11-23");
    expect(store.adjustments).toHaveLength(1);
    expect(store.adjustments[0]).toMatchObject(base);
    expect(store.adjustments[0]!.date).toBeUndefined();
    expect(await db.adjustments.count()).toBe(1);
  });

  test("le lendemain, le daté est élagué", async () => {
    const db = await seeded("2026-11-23");
    await db.adjustments.put({
      seance: "renfo",
      step: "pompes",
      basedOn: { sets: 3, reps: 12, rest: 60 },
      dose: { sets: 1, reps: 8, rest: 60 },
      date: "2026-11-22",
      key: adjustmentKey("renfo", "pompes", "2026-11-22"),
    });
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    expect(store.adjustments).toEqual([]);
    expect(await db.adjustments.count()).toBe(0);
  });
});

describe("store : séance réglée au chargement", () => {
  const sessionRow = async (date: string, taps: number) => {
    const { buildPlan, createPlayer, reducePlayer } = await import("../../domain/player");
    const plan = buildPlan({
      bundle: { ...bundleFixture, programme: programmeFixture },
      seance: "renfo",
      day: "lun",
      week: null,
      adjustments: [],
    });
    let state = createPlayer(plan, 1000);
    // Saute chaque étape : progrès sans dépendre des doses.
    for (let i = 0; i < taps; i++)
      state = reducePlayer(plan, state, { type: "skip", now: 2000 + i });
    return {
      id: "current" as const,
      seance: "renfo",
      date,
      week: null,
      plan,
      state,
      lastSeenAt: 0,
    };
  };

  test("séance finie non écrite (appli tuée à la fin) : écrite, puis jetée", async () => {
    const db = await seeded("2026-11-23");
    const r = await sessionRow("2026-11-23", 99);
    await db.session.put(r);
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    expect(store.session).toBeNull();
    expect(await db.session.count()).toBe(0);
    expect(store.journal.map((e) => e.id)).toEqual([`renfo-${r.state.startedAt}`]);
  });

  test("séance d'hier en cours : écrite arrêtée au jour d'hier", async () => {
    const db = await seeded("2026-11-23");
    await db.session.put(await sessionRow("2026-11-22", 1));
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    expect(store.session).toBeNull();
    expect(store.journal).toHaveLength(1);
    expect(store.journal[0]).toMatchObject({ date: "2026-11-22", status: "stopped" });
  });

  test("séance du jour en cours : gardée", async () => {
    const db = await seeded("2026-11-23");
    await db.session.put(await sessionRow("2026-11-23", 1));
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    expect(store.session).not.toBeNull();
    expect(store.journal).toHaveLength(0);
  });

  test("passage de minuit, appli ouverte : refreshToday règle la séance d'hier", async () => {
    const db = await seeded("2026-11-23");
    await db.session.put(await sessionRow("2026-11-23", 1));
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    appDeps.today = () => "2026-11-24";
    await store.refreshToday();
    expect(store.session).toBeNull();
    expect(store.journal[0]).toMatchObject({ date: "2026-11-23", status: "stopped" });
  });
});

describe("store : entrées effacées", () => {
  const live = {
    kind: "note",
    id: "note-2026-11-23",
    date: "2026-11-23",
    text: "a",
    updatedAt: "2026-11-23T08:00:00.000Z",
  } as const;
  const gone = { ...live, text: "", updatedAt: "2026-11-23T09:00:00.000Z", removed: true } as const;

  test("disparaît de journal, reste dans l'export", async () => {
    const db = makeDb(crypto.randomUUID());
    appDeps.db = db;
    appDeps.today = () => "2026-11-23";
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    await store.saveEntries([live]);
    expect(store.journal).toEqual([live]);
    await store.saveEntries([gone]);
    expect(store.journal).toEqual([]);
    expect(await store.exportEntries()).toEqual([gone]);
    await store.load();
    expect(store.journal).toEqual([]);
    await store.addEntry({ ...live, updatedAt: "2026-11-23T10:00:00.000Z" });
    expect(store.journal).toHaveLength(1);
  });

  test.each([
    {
      kind: "activity",
      id: "x",
      date: "2026-11-23",
      label: "Marche",
      updatedAt: "2026-11-23T08:00:00.000Z",
    },
    declaredSeanceEntry({
      id: "x",
      date: "2026-11-23",
      seance: "renfo",
      now: "2026-11-23T08:00:00.000Z",
    }),
    dropEntry({ date: "2026-11-23", seance: "renfo", now: "2026-11-23T08:00:00.000Z" }),
  ] as JournalEntry[])(
    "removeEntry ($kind) : hors du journal, l'effacement part à l'export",
    async (e) => {
      const db = makeDb(crypto.randomUUID());
      appDeps.db = db;
      appDeps.today = () => "2026-11-23";
      setActivePinia(createPinia());
      const store = useAppStore();
      await store.load();
      await store.addEntry(e);
      await store.removeEntry(e.id);
      expect(store.journal).toEqual([]);
      const [out] = await store.exportEntries();
      expect(out).toMatchObject({ id: e.id, removed: true });
      expect(mergeJournal([e], [out!]).updated).toEqual([out]);
      await store.load();
      expect(store.journal).toEqual([]);
    },
  );

  test("removeEntry d'un id inconnu n'écrit rien", async () => {
    const db = makeDb(crypto.randomUUID());
    appDeps.db = db;
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.removeEntry("absent");
    expect(await db.journal.count()).toBe(0);
  });
});
