import { describe, expect, it } from "vitest";
import { blank, px, rect, type Px } from "../test/rgba.ts";
import { cleanPosture, padAndFit, removeCornerSpecks, trimToContent } from "./posture-fit.ts";

const T: Px = [0, 0, 0, 0];
const GREY: Px = [128, 128, 128, 255];
const W: Px = [255, 255, 255, 255];

describe("posture-fit", () => {
  it("petite tache dans le coin bas droit → retirée", () => {
    const img = rect(rect(blank(200, 200, T), 50, 40, 60, 120, GREY), 190, 190, 4, 4, GREY);
    const r = removeCornerSpecks(img);
    expect(r.removed).toBe(1);
    expect(px(r.image, 191, 191)[3]).toBe(0);
    expect(px(img, 191, 191)[3]).toBe(255);
  });
  it("résidu 2×2 dans un coin → retiré, sans note", () => {
    const img = rect(rect(blank(200, 200, T), 50, 40, 60, 120, GREY), 190, 190, 2, 2, GREY);
    const r = removeCornerSpecks(img);
    expect(r.removed).toBe(1);
    expect(r.noted).toBe(false);
  });
  it("tache 5×5 dans un coin → retirée, avec note", () => {
    const img = rect(rect(blank(200, 200, T), 50, 40, 60, 120, GREY), 190, 190, 5, 5, GREY);
    const r = removeCornerSpecks(img);
    expect(r.removed).toBe(1);
    expect(r.noted).toBe(true);
  });
  it("cleanPosture : résidu 2×2 → pas de note logo", () => {
    const src = rect(rect(blank(300, 300, W), 100, 50, 100, 200, GREY), 290, 290, 2, 2, GREY);
    expect(cleanPosture(src).notes).not.toContain("logo retiré dans un coin");
  });
  it("tache détachée hors coin (main) → gardée", () => {
    const img = rect(rect(blank(200, 200, T), 50, 40, 60, 120, GREY), 130, 100, 4, 4, GREY);
    expect(removeCornerSpecks(img).removed).toBe(0);
  });
  it("recadre au contenu", () => {
    const t = trimToContent(rect(blank(100, 80, T), 20, 10, 30, 50, GREY));
    expect([t.width, t.height]).toEqual([30, 50]);
  });
  it("tout transparent → image vide", () =>
    expect(() => trimToContent(blank(10, 10, T))).toThrow("image vide après détourage"));
  it("grand côté réduit à 768, rapport et marge 6 % gardés", () => {
    const r = padAndFit(blank(2000, 1000, GREY));
    expect([r.image.width, r.image.height]).toEqual([768, 425]);
    expect(px(r.image, 0, 0)[3]).toBe(0);
  });
  it("petite source → pas d'agrandissement", () => {
    const r = padAndFit(blank(100, 50, GREY));
    expect([r.image.width, r.image.height, r.upscaleSkipped]).toEqual([112, 62, true]);
  });
  it("réduction sans halo blanc : bord gris reste gris", () => {
    const r = padAndFit(rect(blank(1600, 1600, [255, 255, 255, 0]), 0, 0, 800, 1600, GREY));
    for (let i = 0; i < r.image.data.length; i += 4)
      if (r.image.data[i + 3]! > 0) expect(r.image.data[i]).toBeLessThanOrEqual(130);
  });
  it("cleanPosture : source déjà transparente → pas de détourage, recadrée", () => {
    const r = cleanPosture(rect(blank(300, 300, T), 100, 50, 100, 200, W));
    expect(px(r.image, 62, 112)).toEqual([255, 255, 255, 255]);
  });
  it("cleanPosture : fond blanc → transparent, recadré, notes", () => {
    const r = cleanPosture(rect(blank(300, 300, W), 100, 50, 100, 200, GREY));
    expect(px(r.image, 0, 0)[3]).toBe(0);
    expect(r.image.height).toBe(224);
    expect(r.notes).toEqual(["petite source (124×224) : gardée sans agrandissement"]);
  });
  it("cleanPosture : logo dans un coin → retiré et signalé", () => {
    const src = rect(rect(blank(300, 300, W), 100, 50, 100, 200, GREY), 285, 285, 6, 6, GREY);
    const r = cleanPosture(src);
    expect(r.image.height).toBe(224);
    expect(r.notes).toContain("logo retiré dans un coin");
  });
  it("couleur : figure bleue sur blanc → refusée sans option, acceptée avec", () => {
    const src = rect(blank(300, 300, W), 100, 50, 100, 200, [40, 80, 160, 255]);
    expect(() => cleanPosture(src)).toThrow(/couleurs/);
    const r = cleanPosture(src, { couleur: true });
    expect(px(r.image, 0, 0)[3]).toBe(0);
  });
  it("couleur : trou blanc enclavé → transparent", () => {
    const src = rect(
      rect(blank(300, 300, W), 100, 50, 100, 200, [40, 80, 160, 255]),
      130,
      100,
      40,
      40,
      W,
    );
    const r = cleanPosture(src, { couleur: true });
    // recadré 100×200 + marge 12 de chaque côté : trou en (42..81, 62..101)
    expect(px(r.image, 60, 80)[3]).toBe(0);
  });
  it("couleur : image déjà détourée → repasse sans refus, mêmes dimensions", () => {
    const src = rect(blank(300, 300, W), 100, 50, 100, 200, [40, 80, 160, 255]);
    const once = cleanPosture(src, { couleur: true }).image;
    const twice = cleanPosture(once, { couleur: true }).image;
    expect([twice.width, twice.height]).toEqual([once.width, once.height]);
  });
});
