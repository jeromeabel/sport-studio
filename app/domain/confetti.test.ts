import { describe, expect, it } from "vitest";
import { CONFETTI_MODES, confettiMode, scatterConfetti, type Stain } from "./confetti.ts";

const stains: Stain[] = [
  [0, 0, 60, 80, -20],
  [62, 0, 20, 40, 10],
  [84, 0, 12, 12, 0],
];
const zone = { width: 412, height: 560 };
const hole = { width: 240, height: 336 };
const at = { seed: "e1", stains, zone, hole };

describe("confetti", () => {
  it("compositions : une autre à chaque fête, toutes montrées", () => {
    const turn = CONFETTI_MODES.map((_, i) => confettiMode(i + 3));
    expect(new Set(turn).size).toBe(CONFETTI_MODES.length);
  });

  it("même graine → même semis, autre graine → autre semis", () => {
    const one = scatterConfetti({ ...at, mode: "gerbe" });
    expect(scatterConfetti({ ...at, mode: "gerbe" })).toEqual(one);
    expect(scatterConfetti({ ...at, mode: "gerbe", seed: "e2" })).not.toEqual(one);
  });

  it.each(CONFETTI_MODES)("%s : fourni, dans la zone, jamais sur la figure", (mode) => {
    for (const seed of ["a", "b", "c", "d"]) {
      const pieces = scatterConfetti({ ...at, mode, seed });
      expect(pieces.length).toBeGreaterThan(40);
      for (const p of pieces) {
        expect(p.x >= 0 && p.x <= zone.width && p.y >= 0 && p.y <= zone.height).toBe(true);
        const x = Math.abs(p.x - zone.width / 2) / (hole.width / 2);
        const y = Math.abs(p.y - zone.height / 2) / (hole.height / 2);
        expect(x ** 8 + y ** 8).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("zone pas encore mesurée → rien", () => {
    expect(scatterConfetti({ ...at, mode: "pluie", zone: { width: 0, height: 0 } })).toEqual([]);
  });
});
