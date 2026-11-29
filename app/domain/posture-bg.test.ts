import { describe, expect, it } from "vitest";
import { blank, px, rect, type Px } from "../test/rgba.ts";
import {
  backgroundToAlpha,
  checkBackground,
  checkGrey,
  keyHoles,
  ImageError,
  type Rgba,
} from "./posture-bg.ts";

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

describe("checkBackground : pieds au bord", () => {
  const DARK: Px = [40, 40, 40, 255];
  it("figure sur ~4 % du bord bas → uniforme, pieds intacts", () => {
    const img = rect(blank(200, 200, W), 84, 100, 32, 100, DARK); // 32 px sur 796
    const bg = checkBackground(img);
    expect(bg.kind).toBe("uniform");
    const out = backgroundToAlpha(img, [255, 255, 255]);
    expect(px(out, 100, 199)[3]).toBe(255);
  });
  it("figure sur ~20 % du bord bas → fond pas uni", () =>
    expect(() => checkBackground(rect(blank(200, 200, W), 20, 100, 160, 100, DARK))).toThrow(
      "fond pas uni",
    ));
});

describe("checkGrey", () => {
  const T: Px = [0, 0, 0, 0];
  it("figure grise → ok", () =>
    expect(() => checkGrey(rect(blank(100, 100, T), 10, 10, 50, 50, GREY))).not.toThrow());
  it("figure colorée → refusée", () =>
    expect(() => checkGrey(rect(blank(100, 100, T), 10, 10, 50, 50, [200, 60, 60, 255]))).toThrow(
      "couleurs : regénérer avec le prompt du skill catalogue (gris uniquement)",
    ));
  it("quelques pixels colorés (< 2 %) → ok", () => {
    const img = rect(
      rect(blank(100, 100, T), 10, 10, 50, 50, GREY),
      10,
      10,
      3,
      3,
      [200, 60, 60, 255],
    );
    expect(() => checkGrey(img)).not.toThrow();
  });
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

  describe("keyHoles", () => {
    const T: Px = [0, 0, 0, 0];
    const G: Px = [128, 128, 128, 255];
    const WH: Px = [255, 255, 255, 255];
    const framed = (hole: number, ring?: Px): Rgba => {
      let img = rect(blank(100, 100, T), 20, 20, 60, 60, G);
      const o = 50 - (hole >> 1);
      if (ring) img = rect(img, o - 1, o - 1, hole + 2, hole + 2, ring);
      return rect(img, o, o, hole, hole, WH);
    };
    it("trou blanc enclavé 20×20 → transparent, cadre gardé", () => {
      const out = keyHoles(framed(20), [255, 255, 255]);
      expect(px(out, 50, 50)[3]).toBe(0);
      expect(px(out, 22, 22)[3]).toBe(255);
    });
    it("petit trou 3×3 → gardé", () => {
      expect(px(keyHoles(framed(3), [255, 255, 255]), 50, 50)[3]).toBe(255);
    });
    it("bord antialiasé du trou → alpha intermédiaire", () => {
      const out = keyHoles(framed(20, [200, 200, 200, 255]), [255, 255, 255]);
      const a = px(out, 39, 50)[3];
      expect(a).toBeGreaterThan(0);
      expect(a).toBeLessThan(255);
    });
    it("aplat clair contigu au trou → seul l'anneau de 2 px est touché", () => {
      // trou 20×20 entouré d'un aplat peau (dist 51 au blanc) de 10 px, puis le cadre gris
      let img = rect(blank(100, 100, T), 20, 20, 60, 60, G);
      img = rect(img, 30, 30, 40, 40, [255, 228, 204, 255]);
      img = rect(img, 40, 40, 20, 20, WH);
      const out = keyHoles(img, [255, 255, 255]);
      expect(px(out, 50, 50)[3]).toBe(0);
      expect(px(out, 39, 50)[3]).toBeLessThan(255);
      expect(px(out, 34, 50)[3]).toBe(255);
    });
    it("ne modifie pas l'entrée", () => {
      const img = framed(20);
      keyHoles(img, [255, 255, 255]);
      expect(px(img, 50, 50)[3]).toBe(255);
    });
  });
});
