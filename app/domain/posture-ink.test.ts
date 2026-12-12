import { describe, expect, it } from "vitest";
import type { Color, Rgba } from "./posture-bg.ts";
import { ARROW, INK, inkPosture, isArrow, isDoubtful, isInked } from "./posture-ink.ts";

/** Image 40×40 transparente, rectangles de couleur `[x, y, l, h, couleur, alpha?]`. */
function image(...rects: [number, number, number, number, Color, number?][]): Rgba {
  const w = 40;
  const data = new Uint8ClampedArray(w * w * 4);
  for (const [x0, y0, rw, rh, c, a = 255] of rects)
    for (let y = y0; y < y0 + rh; y++)
      for (let x = x0; x < x0 + rw; x++) data.set([...c, a], (y * w + x) * 4);
  return { width: w, height: w, data };
}
const at = (img: Rgba, x: number, y: number) => [
  ...img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 4),
];

const BLUE: Color = [58, 95, 142];
const SKIN: Color = [245, 184, 143];
const CORAL: Color = [238, 118, 98];

describe("isArrow", () => {
  it("rouge et orange vifs ; ni peau, ni bleu, ni rouge sombre", () => {
    expect(isArrow(...CORAL)).toBe(true);
    expect(isArrow(...SKIN)).toBe(false);
    expect(isArrow(...BLUE)).toBe(false);
    expect(isArrow(170, 50, 40)).toBe(false);
  });
});

describe("inkPosture", () => {
  it("noir → encre, blanc → blanc, couleur → gris d'encre, alpha gardé", () => {
    const { image: out, arrowShare } = inkPosture(
      image(
        [0, 0, 10, 10, [0, 0, 0]],
        [10, 0, 10, 10, [255, 255, 255]],
        [20, 0, 10, 10, BLUE, 140],
      ),
    );
    expect(at(out, 5, 5)).toEqual([...INK, 255]);
    expect(at(out, 15, 5)).toEqual([255, 255, 255, 255]);
    const [r, g, b, a] = at(out, 25, 5);
    expect(r! - b!).toBeLessThanOrEqual(8);
    expect(r! >= g! && g! >= b!).toBe(true);
    expect(a).toBe(140);
    expect(at(out, 35, 35)[3]).toBe(0);
    expect(arrowShare).toBe(0);
  });

  it("flèche → rouille, le reste à l'encre", () => {
    const { image: out, arrowShare } = inkPosture(
      image([0, 0, 40, 30, BLUE], [2, 33, 10, 5, CORAL]),
    );
    expect(at(out, 7, 35).slice(0, 3)).toEqual(ARROW);
    expect(arrowShare).toBeCloseTo(50 / 1250, 5);
  });

  it("traces de rouge : pas de flèche, tout à l'encre", () => {
    const { image: out } = inkPosture(image([0, 0, 40, 40, BLUE], [10, 10, 2, 2, CORAL]));
    const [r, , b] = at(out, 10, 10);
    expect(r! - b!).toBeLessThanOrEqual(8);
  });
});

describe("isInked", () => {
  it("couleur : non ; sortie de la conversion, flèche comprise : oui", () => {
    const src = image([0, 0, 40, 30, BLUE], [10, 10, 10, 10, SKIN], [2, 33, 10, 5, CORAL]);
    expect(isInked(src)).toBe(false);
    expect(isInked(inkPosture(src).image)).toBe(true);
  });
});

it("isDoubtful : peu de rouge, ou beaucoup", () => {
  expect([0, 0.002, 0.006, 0.03, 0.2].map(isDoubtful)).toEqual([false, false, true, false, true]);
});
