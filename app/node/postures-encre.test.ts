import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encode } from "fast-png";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { encre, ORIGINALS } from "./postures-encre.ts";

function blue(): Uint8Array {
  const data = new Uint8Array(20 * 20 * 4);
  for (let i = 0; i < data.length; i += 4) data.set([40, 80, 160, 255], i);
  return encode({ width: 20, height: 20, data, depth: 8, channels: 4 });
}

let root: string;
const pont = () => join(root, "data", "catalogue", "pont.png");
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "encre-"));
  await mkdir(join(root, "catalogue"));
  await mkdir(join(root, "data", "catalogue"), { recursive: true });
  await writeFile(join(root, "catalogue", "planche.png"), blue());
  await writeFile(pont(), blue());
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe("encre", () => {
  it("à sec : rien d'écrit", async () => {
    const before = await readFile(pont());
    const rows = await encre(root, false);
    expect(rows.map((r) => [r.path, r.state])).toEqual([
      ["catalogue/planche.png", "converted"],
      ["data/catalogue/pont.png", "converted"],
    ]);
    expect(await readFile(pont())).toEqual(before);
    expect(existsSync(join(root, ORIGINALS))).toBe(false);
  });

  it("écriture : original gardé à part ; une seconde passe ne touche à rien", async () => {
    const before = await readFile(pont());
    await encre(root, true);
    const after = await readFile(pont());
    expect(after).not.toEqual(before);
    expect(await readFile(join(root, ORIGINALS, "pont.png"))).toEqual(before);
    expect((await encre(root, true)).every((r) => r.state === "already")).toBe(true);
    expect(await readFile(pont())).toEqual(after);
    expect(await readFile(join(root, ORIGINALS, "pont.png"))).toEqual(before);
  });

  it("une image nommée : elle seule ; faux PNG : erreur, les autres passent", async () => {
    expect((await encre(root, false, ["pont.png"])).map((r) => r.path)).toEqual([
      "data/catalogue/pont.png",
    ]);
    await writeFile(join(root, "data", "catalogue", "casse.png"), "pas une image");
    expect((await encre(root, true)).map((r) => r.state)).toEqual([
      "converted",
      "error",
      "converted",
    ]);
  });

  it("corrections : refaite depuis l'original, qui reste intact", async () => {
    const before = await readFile(pont());
    await encre(root, true);
    const after = await readFile(pont());
    const marks = { arrows: [{ x: 0, y: 0, width: 20, height: 20 }] };
    const rows = await encre(root, true, ["pont.png"], marks);
    expect(rows.map((r) => r.state)).toEqual(["converted"]);
    expect(await readFile(pont())).not.toEqual(after);
    expect(await readFile(join(root, ORIGINALS, "pont.png"))).toEqual(before);
  });
});
