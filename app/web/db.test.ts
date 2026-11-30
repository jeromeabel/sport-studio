import "fake-indexeddb/auto";
import { strToU8, zipSync } from "fflate";
import { beforeEach, describe, expect, test } from "vitest";
import { bundleFixture } from "../test/fixtures/bundle";
import type { Bundle } from "../domain/bundle";
import type { JournalEntry } from "../domain/journal";
import { importBundle, makeDb, type SportDb } from "./db";

const PNG = new Uint8Array([137, 80, 78, 71]);
const json = (v: unknown) => strToU8(JSON.stringify(v));

const withPosture = (slug: string): Bundle => ({
  ...bundleFixture,
  exos: bundleFixture.exos.map((e) =>
    e.slug === "pompe"
      ? { ...e, postures: [{ image: `postures/${slug}.png`, label: "Départ" }] }
      : e,
  ),
});

const zipOf = (b: Bundle, posture = "pompe") =>
  zipSync({
    "manifest.json": json(b.manifest),
    "exos.json": json(b.exos),
    "seances.json": json(b.seances),
    "programme.json": json(b.programme),
    "conseils.json": json(b.conseils),
    [`postures/${posture}.png`]: PNG,
  });

const entry: JournalEntry = {
  kind: "activity",
  id: "e1",
  date: "2026-11-09",
  activity: "marche",
  label: "Marche",
};
const TODAY = "2026-11-10";

let db: SportDb;
beforeEach(() => {
  db = makeDb(crypto.randomUUID());
});

describe("importBundle", () => {
  test("import valide puis invalide : rien d'écrasé", async () => {
    await importBundle(db, zipOf(withPosture("pompe")), TODAY);
    await db.journal.add(entry);
    await db.session.put({
      id: "current",
      seance: "renfo",
      date: TODAY,
      week: 2,
      plan: [],
      state: {} as never,
      lastSeenAt: 1,
    });
    await db.adjustments.put({
      key: "renfo/pompes",
      seance: "renfo",
      step: "pompes",
      basedOn: { sets: 3, reps: 12, rest: 60 },
      dose: { sets: 3, reps: 10, rest: 60 },
    });
    const r = await importBundle(db, strToU8("x"), TODAY);
    expect(r.ok).toBe(false);
    expect((await db.bundle.get("current"))?.bundle.seances[0]?.slug).toBe("renfo");
    expect(await db.postures.count()).toBe(1);
    expect(await db.journal.count()).toBe(1);
    expect(await db.adjustments.count()).toBe(1);
    expect(await db.session.count()).toBe(1);
  });

  test("nouvel import : journal et session intacts, ajustements élagués, postures remplacées", async () => {
    await importBundle(db, zipOf(withPosture("pompe")), TODAY);
    await db.journal.add(entry);
    await db.session.put({
      id: "current",
      seance: "renfo",
      date: TODAY,
      week: 2,
      plan: [],
      state: {} as never,
      lastSeenAt: 1,
    });
    // semaine 2 au 2026-11-10 : dose prévue des pompes = 3 x 12
    await db.adjustments.bulkPut([
      {
        key: "renfo/pompes",
        seance: "renfo",
        step: "pompes",
        basedOn: { sets: 3, reps: 12, rest: 60 },
        dose: { sets: 3, reps: 10, rest: 60 },
      },
      {
        key: "renfo/disparue",
        seance: "renfo",
        step: "disparue",
        basedOn: null,
        dose: { sets: 1 },
      },
    ]);
    const r = await importBundle(db, zipOf(withPosture("autre"), "autre"), TODAY);
    expect(r).toMatchObject({ ok: true, droppedAdjustments: 1 });
    expect((await db.adjustments.toArray()).map((a) => a.key)).toEqual(["renfo/pompes"]);
    expect((await db.postures.toArray()).map((p) => p.path)).toEqual(["postures/autre.png"]);
    expect(await db.journal.count()).toBe(1);
    expect(await db.session.count()).toBe(1);
  });

  test("postures stockées en octets avec leur type MIME", async () => {
    await importBundle(db, zipOf(withPosture("pompe")), TODAY);
    const row = await db.postures.get("postures/pompe.png");
    expect(Array.from(row!.bytes)).toEqual(Array.from(PNG));
    expect(row!.mime).toBe("image/png");
  });

  test("résumé et date d'import", async () => {
    const r = await importBundle(db, zipOf(withPosture("pompe")), TODAY);
    expect(r).toEqual({
      ok: true,
      summary: "6 exercices, 6 séances, programme « Programme de base » (semaine 2/4)",
      droppedAdjustments: 0,
    });
    expect((await db.bundle.get("current"))?.importedAt).toBeTypeOf("string");
  });
});
