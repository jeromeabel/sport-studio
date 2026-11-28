import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { backupData, backupName } from "./backup.ts";

let root: string;
let dest: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "backup-root-"));
  dest = await mkdtemp(join(tmpdir(), "backup-dest-"));
  await mkdir(join(root, "data/journal"), { recursive: true });
  await mkdir(join(root, "data/build"), { recursive: true });
  await writeFile(join(root, "data/HUB.md"), "hub");
  await writeFile(join(root, "data/journal/a.md"), "a");
  await writeFile(join(root, "data/build/bundle.zip"), "zip");
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(dest, { recursive: true, force: true });
});

const now = new Date(2026, 10, 27, 9, 5, 3);

describe("backupData", () => {
  it("nom daté", () => {
    expect(backupName(now)).toBe("sport-data-2026-11-27-090503.tar.gz");
  });

  it("archive data/ sans data/build/", async () => {
    const path = await backupData(root, dest, now);
    expect(await readdir(dest)).toEqual(["sport-data-2026-11-27-090503.tar.gz"]);
    const listed = execFileSync("tar", ["-tzf", path], { encoding: "utf8" }).split("\n");
    expect(listed).toContain("data/HUB.md");
    expect(listed).toContain("data/journal/a.md");
    expect(listed.some((l) => l.startsWith("data/build"))).toBe(false);
  });

  it("archive lisible par le seul propriétaire", async () => {
    const path = await backupData(root, dest, now);
    expect((await stat(path)).mode & 0o777).toBe(0o600);
  });

  it("cible dans le dépôt ou relative → refus (l'archive fuirait)", async () => {
    await mkdir(join(root, "backups"));
    await expect(backupData(root, join(root, "backups"), now)).rejects.toThrow(/dépôt/);
    await expect(backupData(root, root, now)).rejects.toThrow(/dépôt/);
    await expect(backupData(root, "backups", now)).rejects.toThrow(/absolu/);
  });

  it("dossier cible absent (disque non monté) → refus", async () => {
    await expect(backupData(root, join(dest, "absent"), now)).rejects.toThrow(/introuvable/);
  });

  it("archive du même nom déjà là → refus, rien d'écrasé", async () => {
    await writeFile(join(dest, backupName(now)), "ancien");
    await expect(backupData(root, dest, now)).rejects.toThrow(/existe déjà/);
  });

  it("pas de data/ → refus", async () => {
    await rm(join(root, "data"), { recursive: true });
    await expect(backupData(root, dest, now)).rejects.toThrow(/data\//);
  });
});
