import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { checkDist } from "./check-dist.ts";

let dir = "";
afterEach(() => rm(dir, { recursive: true, force: true }));
const make = async () => (dir = await mkdtemp(join(tmpdir(), "dist-")));

describe("checkDist", () => {
  test("repère un fichier qui contient /api/studio", async () => {
    await make();
    await writeFile(join(dir, "a.js"), 'fetch("/api/studio/state")');
    await writeFile(join(dir, "b.js"), "ok");
    expect(await checkDist(dir)).toEqual(["a.js"]);
  });

  test("repère StudioLayout, dans un sous-dossier", async () => {
    await make();
    await mkdir(join(dir, "assets"));
    await writeFile(join(dir, "assets", "c.js"), "const StudioLayout = 1");
    expect(await checkDist(dir)).toEqual(["assets/c.js"]);
  });

  test("vide si rien", async () => {
    await make();
    await writeFile(join(dir, "a.js"), "ok");
    await writeFile(join(dir, "i.png"), Buffer.from([0x89, 0x50]));
    expect(await checkDist(dir)).toEqual([]);
  });
});
