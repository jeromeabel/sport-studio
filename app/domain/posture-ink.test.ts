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

describe("inkPosture, corrections à la main", () => {
  const drawing = () =>
    image(
      [0, 0, 20, 30, BLUE],
      [4, 4, 12, 8, CORAL], // rouge sur la figure
      [26, 5, 6, 12, BLUE], // flèche bleue, détachée
      [26, 30, 6, 5, CORAL], // texte
    );

  it("flèche désignée → rouille ; le rouge de la figure reste à l'encre", () => {
    const { image: out, arrowShare } = inkPosture(drawing(), {
      arrows: [{ x: 24, y: 2, width: 12, height: 20 }],
    });
    expect(at(out, 29, 10)).toEqual([...ARROW, 255]);
    const [r, , b] = at(out, 10, 8);
    expect(r! - b!).toBeLessThanOrEqual(8);
    expect(arrowShare).toBeGreaterThan(0);
    expect(isInked(out)).toBe(true);
  });

  it("un tracé qui sort du rectangle n'est pas touché", () => {
    const { image: out, arrowShare } = inkPosture(drawing(), {
      arrows: [{ x: 0, y: 0, width: 20, height: 20 }],
    });
    const [r, , b] = at(out, 10, 8);
    expect(r! - b!).toBeLessThanOrEqual(8);
    expect(arrowShare).toBe(0);
  });

  it("texte effacé ; l'image de départ ne change pas, le rouge reste cherché", () => {
    const source = drawing();
    const { image: out } = inkPosture(source, {
      erase: [{ x: 24, y: 28, width: 12, height: 10 }],
    });
    expect(at(out, 29, 32)[3]).toBe(0);
    expect(at(source, 29, 32)[3]).toBe(255);
    expect(at(out, 10, 8).slice(0, 3)).toEqual(ARROW);
  });

  it("ombre sur la peau, dans le rectangle : tient à la figure, pas une flèche", () => {
    const { arrowShare } = inkPosture(image([0, 0, 30, 30, SKIN], [10, 10, 4, 4, [200, 130, 95]]), {
      arrows: [{ x: 8, y: 8, width: 8, height: 8 }],
    });
    expect(arrowShare).toBe(0);
  });
});
