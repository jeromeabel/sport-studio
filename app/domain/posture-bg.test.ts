import { describe, expect, it } from "vitest";
import { blank, px, rect, type Px } from "../test/rgba";
import { backgroundToAlpha, checkBackground, ImageError, type Rgba } from "./posture-bg";

const W: Px = [255, 255, 255, 255];
const GREY: Px = [128, 128, 128, 255];

/** Bord aux couleurs pseudo-aléatoires (graine fixe), centre blanc. */
function noisyBorder(): Rgba {
  let s = 12345;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s >>> 24;
  };
  const img = blank(40, 40, W);
  for (let y = 0; y < 40; y++)
    for (let x = 0; x < 40; x++)
      if (x === 0 || y === 0 || x === 39 || y === 39)
        img.data.set([next(), next(), next(), 255], (y * 40 + x) * 4);
  return img;
}

/** Cases alternées 255 et 204, opaques. */
function checker(w: number, h: number, size: number): Rgba {
  const img = blank(w, h, W);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = (Math.floor(x / size) + Math.floor(y / size)) % 2 === 0 ? 255 : 204;
      img.data.set([v, v, v, 255], (y * w + x) * 4);
    }
  return img;
}

describe("checkBackground", () => {
  it("fond blanc uni → uniform blanc", () =>
    expect(checkBackground(rect(blank(40, 40, W), 10, 10, 20, 20, GREY))).toEqual({
      kind: "uniform",
      color: [255, 255, 255],
    }));
  it("bord alpha 0 → transparent", () =>
    expect(checkBackground(blank(20, 20, [0, 0, 0, 0])).kind).toBe("transparent"));
  it("bord bariolé → fond pas uni", () => {
    expect(() => checkBackground(noisyBorder())).toThrow(
      "fond pas uni : regénérer avec le prompt du skill catalogue (fond blanc pur uni)",
    );
    expect(() => checkBackground(noisyBorder())).toThrow(ImageError);
  });
  it("damier clair au bord → faux damier", () =>
    expect(() => checkBackground(checker(40, 40, 4))).toThrow(
      "faux damier : regénérer sur fond blanc uni",
    ));
});

describe("backgroundToAlpha", () => {
  it("figure qui touche le bord bas sur 1 % du bord → acceptée, figure intacte", () => {
    const img = rect(blank(100, 100, W), 49, 30, 4, 70, GREY); // 4 px de bord sur 396
    expect(checkBackground(img).kind).toBe("uniform");
    const out = backgroundToAlpha(img, [255, 255, 255]);
    expect(px(out, 50, 99)[3]).toBe(255);
    expect(px(out, 0, 0)[3]).toBe(0);
  });
  it("blanc entouré par la figure reste opaque", () => {
    const img = rect(rect(blank(60, 60, W), 10, 10, 40, 40, GREY), 20, 20, 20, 20, W);
    expect(px(backgroundToAlpha(img, [255, 255, 255]), 30, 30)).toEqual([255, 255, 255, 255]);
  });
  it("bord anticrénelé : distance 60 → alpha 128", () => {
    const img = rect(blank(30, 30, W), 10, 10, 1, 1, [195, 195, 195, 255]);
    // pixel isolé non atteint (voisins blancs mais lui-même isolé du bord par le fond : il est atteint)
    expect(px(backgroundToAlpha(img, [255, 255, 255]), 10, 10)[3]).toBe(128);
  });
  it("ne modifie pas l'entrée", () => {
    const img = rect(blank(30, 30, W), 10, 10, 10, 10, GREY);
    const before = new Uint8ClampedArray(img.data);
    const out = backgroundToAlpha(img, [255, 255, 255]);
    expect(img.data).toEqual(before);
    expect(out).not.toBe(img);
    expect(out.data).not.toBe(img.data);
  });
});
