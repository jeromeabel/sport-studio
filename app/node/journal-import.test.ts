import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ActivityEntry } from "../domain/journal.ts";
import { importJournal, importSummary, loadEntries } from "./journal-import.ts";

const entry = (id: string, date = "2026-11-20"): ActivityEntry => ({
  kind: "activity",
  id,
  date,
  activity: "marche",
  label: "Marche",
});
const exp = (...entries: ActivityEntry[]) =>
  JSON.stringify({ format: 1, exportedAt: "2026-11-27T10:00:00Z", entries });

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "journal-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

const files = () => readdir(join(root, "data/journal")).catch(() => []);

describe("importJournal", () => {
  it("écrit une note par entrée nouvelle, puis ignore les identiques", async () => {
    const r1 = await importJournal(root, exp(entry("a"), entry("b", "2026-11-21")));
    expect(r1).toEqual({ added: 2, updated: 0, same: 0, conflicts: [] });
    expect((await files()).sort()).toEqual(["2026-11-20-marche-a.md", "2026-11-21-marche-b.md"]);
    const r2 = await importJournal(root, exp(entry("a"), entry("c")));
    expect(r2).toEqual({ added: 1, updated: 0, same: 1, conflicts: [] });
  });

  it("nom de fichier déjà pris par un autre id → suffixe, rien d'écrasé", async () => {
    await importJournal(root, exp(entry("a")));
    await importJournal(root, exp(entry("A")));
    expect((await files()).sort()).toEqual(["2026-11-20-marche-a-2.md", "2026-11-20-marche-a.md"]);
  });

  it("date hostile → note dans data/journal/ quand même", async () => {
    await importJournal(root, exp(entry("a", "../../evil")));
    expect(await files()).toEqual(["evil-marche-a.md"]);
  });

  it("conflit : l'existant n'est pas écrasé", async () => {
    await importJournal(root, exp(entry("a")));
    const before = await readFile(join(root, "data/journal/2026-11-20-marche-a.md"), "utf8");
    const r = await importJournal(root, exp({ ...entry("a"), label: "Autre" }));
    expect(r.conflicts).toEqual(["a"]);
    expect(await readFile(join(root, "data/journal/2026-11-20-marche-a.md"), "utf8")).toBe(before);
  });

  it("export invalide → erreur, rien d'écrit", async () => {
    await expect(importJournal(root, "{pas du json")).rejects.toThrow(/JSON/);
    await expect(importJournal(root, JSON.stringify({ format: 9 }))).rejects.toThrow(
      /export de journal invalide/,
    );
    expect(await files()).toEqual([]);
  });

  it("note existante illisible → refus global", async () => {
    await mkdir(join(root, "data/journal"), { recursive: true });
    await writeFile(join(root, "data/journal/abime.md"), "---\nkind: rien\n---\n");
    await expect(importJournal(root, exp(entry("a")))).rejects.toThrow(/abime\.md/);
    expect(await files()).toEqual(["abime.md"]);
  });

  const expAt = (format: 1 | 2, ...entries: object[]) =>
    JSON.stringify({ format, exportedAt: "2026-11-27T10:00:00Z", entries });
  const noteFile = "data/journal/2026-11-20-marche-a.md";
  const withNote = (note: string, updatedAt: string) => ({
    ...entry("a"),
    note,
    updatedAt,
  });

  it("note ajoutée après coup → un seul fichier, contenu nouveau, updated 1", async () => {
    await importJournal(root, expAt(2, withNote("v1", "2026-11-20T08:00:00.000Z")));
    const r = await importJournal(root, expAt(2, withNote("v2", "2026-11-20T09:00:00.000Z")));
    expect(r).toEqual({ added: 0, updated: 1, same: 0, conflicts: [] });
    expect(await files()).toEqual(["2026-11-20-marche-a.md"]);
    expect(await readFile(join(root, noteFile), "utf8")).toContain("v2");
    expect(importSummary(r)).toBe("0 nouvelle(s), 1 mise(s) à jour, 0 déjà là");
  });

  it("le même export rejoué → same", async () => {
    const text = expAt(2, withNote("v1", "2026-11-20T08:00:00.000Z"));
    await importJournal(root, text);
    expect(await importJournal(root, text)).toEqual({
      added: 0,
      updated: 0,
      same: 1,
      conflicts: [],
    });
  });

  it("export plus ancien rejoué → fichier inchangé", async () => {
    const old = expAt(2, withNote("v1", "2026-11-20T08:00:00.000Z"));
    await importJournal(root, expAt(2, withNote("v2", "2026-11-20T09:00:00.000Z")));
    const before = await readFile(join(root, noteFile), "utf8");
    const r = await importJournal(root, old);
    expect(r).toEqual({ added: 0, updated: 0, same: 1, conflicts: [] });
    expect(await readFile(join(root, noteFile), "utf8")).toBe(before);
  });

  it("export format 1 rejoué sur ses propres notes → rien", async () => {
    const text = expAt(1, entry("a"), entry("b", "2026-11-21"));
    await importJournal(root, text);
    expect(await importJournal(root, text)).toEqual({
      added: 0,
      updated: 0,
      same: 2,
      conflicts: [],
    });
  });

  it("export format 1 réaliste (séance pain 0, imprévus santé et déplacé) rejoué → rien", async () => {
    const seance = {
      kind: "seance",
      id: "s1",
      date: "2026-11-20",
      startedAt: "2026-11-20T08:00:00.000Z",
      seance: "renfo-base",
      programme: "automne",
      week: 2,
      durationSec: 1500,
      pain: 0,
      note: "",
      steps: [
        {
          id: "pont-1",
          slug: "pont-fessier",
          label: "Pont fessier",
          state: "done",
          planned: { sets: 2, reps: 12 },
          done: { sets: 2, reps: 10 },
          adjusted: true,
        },
        { id: "planche-1", label: "Planche", state: "skipped", reason: "pain", pain: 5 },
      ],
    };
    const rest = {
      kind: "imprevu",
      id: "imprevu-2026-11-21-renfo-base",
      date: "2026-11-21",
      seance: "renfo-base",
      reason: "health",
      choice: "rest",
    };
    const moved = {
      kind: "imprevu",
      id: "imprevu-2026-11-22-mobilite",
      date: "2026-11-22",
      seance: "mobilite",
      reason: "time",
      choice: "moved",
      to: "2026-11-23",
      progress: { done: 2, of: 5 },
    };
    const text = expAt(1, seance, rest, moved, entry("a"));
    expect(await importJournal(root, text)).toEqual({
      added: 4,
      updated: 0,
      same: 0,
      conflicts: [],
    });
    expect(await importJournal(root, text)).toEqual({
      added: 0,
      updated: 0,
      same: 4,
      conflicts: [],
    });
    expect(await files()).toHaveLength(4);
  });
});

describe("effacement", () => {
  const note = { kind: "note", id: "note-2026-11-20", date: "2026-11-20", text: "a" } as const;
  const live = { ...note, updatedAt: "2026-11-20T08:00:00Z" };
  const gone = { ...note, text: "", updatedAt: "2026-11-20T09:00:00Z", removed: true };
  const send = (e: object) =>
    JSON.stringify({ format: 2, exportedAt: "2026-11-27T10:00:00Z", entries: [e] });

  it("l'effacement remplace la note, garde le fichier, sort des lectures", async () => {
    await importJournal(root, send(live));
    const r = await importJournal(root, send(gone));
    expect(r.updated).toBe(1);
    expect(await files()).toEqual(["2026-11-20-note.md"]);
    expect(await loadEntries(join(root, "data/journal"))).toEqual([]);
  });

  it("un vieil export ne la fait pas revenir", async () => {
    await importJournal(root, send(gone));
    const r = await importJournal(root, send(live));
    expect(r.updated).toBe(0);
    expect(await loadEntries(join(root, "data/journal"))).toEqual([]);
  });

  it.each([
    { kind: "activity", id: "x", date: "2026-11-20", label: "Marche" },
    {
      kind: "seance",
      id: "x",
      date: "2026-11-20",
      startedAt: "2026-11-20T08:00:00Z",
      seance: "renfo",
      durationSec: 0,
      note: "",
      steps: [],
      status: "declared",
    },
    { kind: "imprevu", id: "x", date: "2026-11-20", seance: "renfo", choice: "dropped" },
  ])(
    "« Fait » ou imprévu annulé ($kind) après un premier import : sort des lectures",
    async (e) => {
      await importJournal(root, send({ ...e, updatedAt: "2026-11-20T08:00:00Z" }));
      expect(await loadEntries(join(root, "data/journal"))).toHaveLength(1);
      const undone = { ...e, updatedAt: "2026-11-20T09:00:00Z", removed: true };
      expect((await importJournal(root, send(undone))).updated).toBe(1);
      expect(await loadEntries(join(root, "data/journal"))).toEqual([]);
      const [name] = await files();
      expect(await readFile(join(root, "data/journal", name!), "utf8")).toContain("(effacé)");
    },
  );
});
