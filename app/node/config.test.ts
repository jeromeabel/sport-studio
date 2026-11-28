import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "./config.ts";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "config-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe("loadConfig", () => {
  it("absent → {}", async () => {
    expect(await loadConfig(root)).toEqual({});
  });

  it("lit les champs connus", async () => {
    await writeFile(join(root, "studio.config.json"), '{"backupDir":"/mnt/x","sharePort":9000}');
    expect(await loadConfig(root)).toEqual({ backupDir: "/mnt/x", sharePort: 9000 });
  });

  it("vaultDir : accepté, vide refusé", async () => {
    await writeFile(join(root, "studio.config.json"), '{"vaultDir":"/x"}');
    expect(await loadConfig(root)).toEqual({ vaultDir: "/x" });
    await writeFile(join(root, "studio.config.json"), '{"vaultDir":""}');
    await expect(loadConfig(root)).rejects.toThrow(/vaultDir/);
  });

  it("champ inconnu ou JSON invalide → erreur claire", async () => {
    await writeFile(join(root, "studio.config.json"), '{"backupdir":"/mnt/x"}');
    await expect(loadConfig(root)).rejects.toThrow(/studio\.config\.json/);
    await writeFile(join(root, "studio.config.json"), "{");
    await expect(loadConfig(root)).rejects.toThrow(/studio\.config\.json/);
  });
});
