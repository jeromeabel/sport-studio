import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ActivityEntry } from "../domain/journal.ts";
import { importJournal } from "./journal-import.ts";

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
    expect(r1).toEqual({ added: 2, same: 0, conflicts: [] });
    expect((await files()).sort()).toEqual(["2026-11-20-marche-a.md", "2026-11-21-marche-b.md"]);
    const r2 = await importJournal(root, exp(entry("a"), entry("c")));
    expect(r2).toEqual({ added: 1, same: 1, conflicts: [] });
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
});
