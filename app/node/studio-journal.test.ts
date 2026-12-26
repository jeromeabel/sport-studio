import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { activityEntry, declaredSeanceEntry, markRemoved, moveEntry } from "../domain/gestures.ts";
import type { JournalEntry } from "../domain/journal.ts";
import { importJournal, loadNotes } from "./journal-import.ts";
import { handleStudio } from "./studio-api.ts";

const PORT = 5173;
const NOW = "2026-12-09T12:00:00.000Z";
let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "studio-journal-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

const call = async (method: string, json?: unknown) => {
  const r = await handleStudio(
    root,
    PORT,
    {
      method,
      url: "/api/studio/journal",
      headers: { host: `127.0.0.1:${PORT}`, "content-type": "application/json" },
      remoteAddress: "127.0.0.1",
      body: new TextEncoder().encode(json === undefined ? "" : JSON.stringify(json)),
    },
    () => new Date(NOW),
  );
  return { status: r.status, body: r.body as { entries: JournalEntry[]; error?: string } };
};
const post = (entry: unknown) => call("POST", { entry });
const seed = (...entries: JournalEntry[]) =>
  importJournal(root, JSON.stringify({ format: 2, exportedAt: NOW, entries }));
const notes = () => loadNotes(join(root, "data/journal"));

const OLD = "2026-12-08T08:00:00.000Z";
const declared = (date = "2026-12-08") =>
  declaredSeanceEntry({ date, seance: "essai-a", now: OLD, id: "d1" });
const moved = () =>
  moveEntry({ date: "2026-12-10", seance: "essai-a", to: "2026-12-11", now: OLD });

describe("GET journal", () => {
  it("sans dossier : aucune entrée", async () => {
    expect(await call("GET")).toEqual({ status: 200, body: { entries: [] } });
  });

  it("rend les entrées, sans celles effacées", async () => {
    const other = activityEntry({ date: "2026-12-07", label: "Marche", now: OLD });
    await seed(declared(), markRemoved(other, OLD));
    expect((await call("GET")).body.entries.map((e) => e.id)).toEqual([declared().id]);
  });

  it("note illisible : le nom du fichier, jamais son texte", async () => {
    await mkdir(join(root, "data/journal"), { recursive: true });
    await writeFile(join(root, "data/journal/x.md"), "texte privé");
    const r = await call("GET");
    expect(r.status).toBe(422);
    expect(r.body.error).toContain("x.md");
    expect(r.body.error).not.toContain("privé");
  });
});

describe("POST journal", () => {
  it.each([
    ["une séance déclarée", declared()],
    ["une activité", activityEntry({ date: "2026-12-09", label: "Marche", now: OLD })],
    ["un décalage à venir", moved()],
  ])("écrit %s, datée par le serveur", async (_, entry) => {
    const r = await post(entry);
    expect(r.status).toBe(200);
    expect(r.body.entries).toEqual([{ ...entry, updatedAt: NOW }]);
    expect(await notes()).toHaveLength(1);
  });

  it("efface puis remet la même entrée, dans la même note", async () => {
    await seed(declared());
    const gone = await post(markRemoved(declared(), OLD));
    expect(gone.body.entries).toEqual([]);
    expect(await notes()).toHaveLength(1);
  });

  it.each([
    ["entrée invalide", { kind: "seance" }, 400],
    ["séance suivie étape par étape", { ...declared(), status: "stopped", plannedSteps: 2 }, 422],
    ["imprévu autre qu'un décalage", { ...moved(), choice: "dropped", to: undefined }, 422],
    ["séance à venir", declared("2026-12-10"), 422],
    ["date impossible", declared("2026-02-31"), 400],
  ])("refuse : %s", async (_, entry, status) => {
    expect((await post(entry)).status).toBe(status);
    expect(await readdir(join(root, "data/journal")).catch(() => [])).toEqual([]);
  });

  it("n'écrase jamais une séance suivie sur le téléphone", async () => {
    const real = { ...declared(), status: undefined, durationSec: 900, note: "bien" };
    await seed(JSON.parse(JSON.stringify(real)) as JournalEntry);
    const r = await post(declared());
    expect(r.status).toBe(409);
    expect((await notes())[0]!.entry).toMatchObject({ durationSec: 900, note: "bien" });
  });

  it("entrée plus récente déjà là : refusée, rien ne change", async () => {
    await seed({ ...declared(), updatedAt: "2026-12-10T00:00:00.000Z" });
    expect((await post(markRemoved(declared(), OLD))).status).toBe(409);
    expect((await call("GET")).body.entries).toHaveLength(1);
  });
});
