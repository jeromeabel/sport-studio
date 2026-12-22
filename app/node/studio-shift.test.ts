import { describe, expect, it } from "vitest";
import { movedBoxes, overlaps, studioFaults, studioReport } from "./studio-shift.ts";

const box = (x: number, y: number, w = 10, h = 10) => ({ x, y, w, h });

describe("movedBoxes", () => {
  it("ne dit rien si tout est resté en place, à un demi-pixel près", () => {
    expect(movedBoxes({ before: { a: box(0, 0) }, after: { a: box(0.4, 0) } })).toEqual([]);
  });
  it("donne le déplacement et le changement de taille", () => {
    expect(movedBoxes({ before: { a: box(0, 0) }, after: { a: box(0, 8, 12) } })).toEqual([
      { box: "a", dx: 0, dy: 8, dw: 2, dh: 0 },
    ]);
  });
  it("signale une boîte disparue, permet une boîte neuve et une boîte libre", () => {
    const before = { a: box(0, 0), b: box(0, 20) };
    expect(movedBoxes({ before, after: { b: box(0, 40), c: box(0, 60) }, free: ["b"] })).toEqual([
      { box: "a", dx: 0, dy: 0, dw: 0, dh: 0, gone: true },
    ]);
  });
});

describe("overlaps", () => {
  it("compte un vrai recouvrement, pas un bord commun ni une boîte vide", () => {
    expect(overlaps({ a: box(0, 0), b: box(10, 0), c: box(5, 5), d: box(0, 0, 0, 0) })).toEqual([
      ["a", "c"],
      ["b", "c"],
    ]);
  });
});

describe("rapport", () => {
  it("joint les sauts et les autres défauts", () => {
    const r = {
      steps: [{ combo: "1280", action: "dose", before: { a: box(0, 0) }, after: { a: box(0, 3) } }],
      problems: ["1280 · déborde"],
    };
    expect(studioFaults(r)).toEqual(["1280 · dose · a : 0, 3 px (taille 0, 0)", "1280 · déborde"]);
    expect(studioReport(r)).toContain("2 écart(s)");
    expect(studioReport({ steps: [], problems: [] })).toContain("Rien ne bouge");
  });
});
