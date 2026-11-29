import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encode } from "fast-png";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decodeToRgba, exoImage } from "./exo-image.ts";

/** Fond blanc 40×40, figure grise 10×20 au centre (RGBA 8 bits). */
function figure(
  bg: (x: number, y: number) => [number, number, number] = () => [255, 255, 255],
): Uint8Array {
  const w = 40;
  const h = 40;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inside = x >= 15 && x < 25 && y >= 10 && y < 30;
      const c = inside ? [90, 90, 90] : bg(x, y);
      data.set([...c, 255], (y * w + x) * 4);
    }
  return encode({ width: w, height: h, data, depth: 8, channels: 4 });
}

let root: string;
let srcPath: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "exo-image-"));
  await mkdir(join(root, "data", "catalogue"), { recursive: true });
  srcPath = join(root, "src.png");
  await writeFile(srcPath, figure());
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe("exoImage", () => {
  it("figure couleur → refusée sans --couleur, écrite avec", async () => {
    const bytes = decodeToRgba(figure());
    for (let o = 0; o < bytes.data.length; o += 4)
      if (bytes.data[o] === 90) bytes.data.set([40, 80, 160], o);
    await writeFile(srcPath, encode({ ...bytes, depth: 8, channels: 4 }));
    await expect(exoImage(root, srcPath, "planche")).rejects.toThrow(/couleurs/);
    expect(await readdir(join(root, "data", "catalogue"))).toEqual([]);
    const r = await exoImage(root, srcPath, "planche", undefined, { couleur: true });
    expect(decodeToRgba(await readFile(join(root, r.path))).data[3]).toBe(0);
  });
  it("sans note → data/catalogue/<slug>.png, fond transparent", async () => {
    const r = await exoImage(root, srcPath, "planche");
    expect(r.path).toBe("data/catalogue/planche.png");
    expect(r.replaced).toBe(false);
    expect(decodeToRgba(await readFile(join(root, r.path))).data[3]).toBe(0);
  });
  it("note publique → catalogue/", async () => {
    await mkdir(join(root, "catalogue"));
    await writeFile(join(root, "catalogue/planche.md"), "---\n---\n");
    const r = await exoImage(root, srcPath, "planche");
    expect(r.path).toBe("catalogue/planche.png");
  });
  it("--posture 2 → <slug>-2.png", async () => {
    expect((await exoImage(root, srcPath, "planche", 2)).path).toBe("data/catalogue/planche-2.png");
  });
  it("posture 1 ou 2.5 → refus", async () => {
    await expect(exoImage(root, srcPath, "planche", 1)).rejects.toThrow("--posture : entier ≥ 2");
    await expect(exoImage(root, srcPath, "planche", 2.5)).rejects.toThrow("--posture : entier ≥ 2");
    expect(await readdir(join(root, "data", "catalogue"))).toEqual([]);
  });
  it("slug invalide → ImageError, rien d'écrit", async () => {
    await expect(exoImage(root, srcPath, "../secret")).rejects.toThrow("slug invalide");
    await expect(exoImage(root, srcPath, "Planche")).rejects.toThrow("slug invalide");
    expect(await readdir(join(root, "data", "catalogue"))).toEqual([]);
  });
  it("fond pas uni → refus, rien d'écrit", async () => {
    await writeFile(
      srcPath,
      figure((x, y) => [(x * 37) % 256, (y * 91) % 256, (x * y * 13) % 256]),
    );
    await expect(exoImage(root, srcPath, "planche")).rejects.toThrow("fond pas uni");
    expect(await readdir(join(root, "data", "catalogue"))).toEqual([]);
  });
  it("source = destination → remplacée", async () => {
    await writeFile(join(root, "data/catalogue/planche.png"), figure());
    const r = await exoImage(root, join(root, "data/catalogue/planche.png"), "planche");
    expect(r.replaced).toBe(true);
  });
  it("PNG en niveaux de gris 16 bits → traité", async () => {
    const w = 40;
    const data = new Uint16Array(w * w).fill(0xffff);
    for (let y = 10; y < 30; y++) for (let x = 15; x < 25; x++) data[y * w + x] = 0x2000;
    await writeFile(srcPath, encode({ width: w, height: w, data, depth: 16, channels: 1 }));
    const r = await exoImage(root, srcPath, "planche");
    expect(r.width).toBeGreaterThan(0);
  });
  it("fichier texte → pas un PNG", async () => {
    await writeFile(srcPath, "x");
    await expect(exoImage(root, srcPath, "planche")).rejects.toThrow("pas un PNG");
  });
});

describe("decodeToRgba", () => {
  it("palette RGB et RGBA", () => {
    const rgb = decodeToRgba(
      encode({
        width: 2,
        height: 1,
        data: new Uint8Array([1, 0]),
        depth: 8,
        channels: 1,
        palette: [
          [1, 2, 3],
          [4, 5, 6],
        ],
      }),
    );
    expect([...rgb.data]).toEqual([4, 5, 6, 255, 1, 2, 3, 255]);
    const rgba = decodeToRgba(
      encode({
        width: 1,
        height: 1,
        data: new Uint8Array([0]),
        depth: 8,
        channels: 1,
        palette: [[1, 2, 3, 7]],
      }),
    );
    expect([...rgba.data]).toEqual([1, 2, 3, 7]);
  });
  it("palette 2 bits (données compactées)", () => {
    const img = decodeToRgba(
      encode({
        width: 3,
        height: 1,
        data: new Uint8Array([0b00011011]),
        depth: 2,
        channels: 1,
        palette: [
          [255, 0, 0],
          [0, 255, 0],
          [0, 0, 255],
          [9, 9, 9],
        ],
      }),
    );
    expect([...img.data]).toEqual([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]);
  });
  it("gris 1 bit, gris+alpha et gris 16 bits", () => {
    expect([
      ...decodeToRgba(
        encode({ width: 3, height: 1, data: new Uint8Array([0b10100000]), depth: 1, channels: 1 }),
      ).data,
    ]).toEqual([255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255]);
    expect([
      ...decodeToRgba(
        encode({ width: 1, height: 1, data: new Uint8Array([10, 20]), depth: 8, channels: 2 }),
      ).data,
    ]).toEqual([10, 10, 10, 20]);
    expect([
      ...decodeToRgba(
        encode({ width: 1, height: 1, data: new Uint16Array([0x8000]), depth: 16, channels: 1 }),
      ).data,
    ]).toEqual([128, 128, 128, 255]);
  });
});
