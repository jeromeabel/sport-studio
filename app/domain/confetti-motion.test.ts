import { describe, expect, it } from "vitest";
import { confettiDrift, confettiFlight } from "./confetti-motion.ts";
import { CONFETTI_MODES, type ConfettiPiece } from "./confetti.ts";

const piece: ConfettiPiece = {
  stain: 0,
  x: 200,
  y: 100,
  scale: 0.5,
  rotate: 30,
  dx: -200,
  dy: 300,
  luck: 0.4,
  large: true,
};

describe("mouvement des confettis", () => {
  it.each(CONFETTI_MODES)("%s : finit exactement à sa place, en moins de 3 s", (mode) => {
    const f = confettiFlight(piece, mode, 600);
    const last = f.frames.at(-1)!;
    expect(last.translate.split(" ").map(parseFloat).map(Math.abs)).toEqual([0, 0]);
    expect(last).toMatchObject({ offset: 1, scale: "1 1", rotate: "30deg", opacity: 1 });
    expect(f.frames[0]!.opacity).toBe(0);
    expect(f.delay + f.duration).toBeLessThan(3000);
  });

  it("flottement : les grandes taches seulement, depuis leur place", () => {
    expect(confettiDrift(piece)!.transform[0]).toBe("none");
    expect(confettiDrift({ ...piece, large: false })).toBeNull();
  });
});
