import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encode } from "fast-png";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decodeToRgba } from "./exo-image.ts";
import { reprise } from "./postures-reprise.ts";

/** Fond blanc 40×40, figure bleue 10×20 au centre. */
function colourFigure(): Uint8Array {
  const w = 40;
  const data = new Uint8Array(w * w * 4);
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const inside = x >= 15 && x < 25 && y >= 10 && y < 30;
      data.set([...(inside ? [40, 80, 160] : [255, 255, 255]), 255], (y * w + x) * 4);
    }
  return encode({ width: w, height: w, data, depth: 8, channels: 4 });
}

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "reprise-"));
  await mkdir(join(root, "catalogue"));
  await mkdir(join(root, "data", "catalogue"), { recursive: true });
  await writeFile(join(root, "catalogue", "planche.png"), colourFigure());
  await writeFile(join(root, "data", "catalogue", "pont.png"), colourFigure());
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe("reprise", () => {
  it("à sec : rien d'écrit, une ligne par image avec le poids après", async () => {
    const before = await readFile(join(root, "data", "catalogue", "pont.png"));
    const rows = await reprise(root, false);
    expect(rows.map((r) => r.path)).toEqual(["catalogue/planche.png", "data/catalogue/pont.png"]);
    expect(rows.every((r) => r.after !== undefined && r.error === undefined)).toBe(true);
    expect(await readFile(join(root, "data", "catalogue", "pont.png"))).toEqual(before);
  });
  it("écriture : PNG réécrit, coin transparent", async () => {
    await reprise(root, true);
    const img = decodeToRgba(
      new Uint8Array(await readFile(join(root, "catalogue", "planche.png"))),
    );
    expect(img.data[3]).toBe(0);
  });
  it("faux PNG → erreur sur cette ligne, les autres traités", async () => {
    await writeFile(join(root, "data", "catalogue", "casse.png"), "pas une image");
    const rows = await reprise(root, true);
    expect(rows.find((r) => r.path.endsWith("casse.png"))?.error).toBe("pas un PNG");
    const pont = decodeToRgba(
      new Uint8Array(await readFile(join(root, "data", "catalogue", "pont.png"))),
    );
    expect(pont.data[3]).toBe(0);
  });
  it("dossier nommé .png (illisible) → erreur sur cette ligne, les autres traités", async () => {
    await mkdir(join(root, "data", "catalogue", "dossier.png"));
    const rows = await reprise(root, true);
    expect(rows.find((r) => r.path.endsWith("dossier.png"))?.error).toBeDefined();
    expect(rows.find((r) => r.path.endsWith("pont.png"))?.error).toBeUndefined();
  });
  it("seconde passe sur la sortie → aucune erreur", async () => {
    await reprise(root, true);
    const rows = await reprise(root, true);
    expect(rows.every((r) => r.error === undefined)).toBe(true);
  });
  it("dossier absent → ignoré", async () => {
    await rm(join(root, "catalogue"), { recursive: true });
    expect((await reprise(root, false)).map((r) => r.path)).toEqual(["data/catalogue/pont.png"]);
  });
});
