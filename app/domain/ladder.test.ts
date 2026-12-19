import { describe, expect, it } from "vitest";
import { visibleSteps, type LadderRow } from "./ladder";

const step = (index: number): LadderRow => ({ kind: "step", index });

describe("visibleSteps", () => {
  it("six versions ou moins : tout, du plus simple au plus dur", () => {
    expect(visibleSteps(6, 0)).toEqual([0, 1, 2, 3, 4, 5].map(step));
    expect(visibleSteps(1, null)).toEqual([step(0)]);
  });

  it("dix versions : un trou d'une version est montré, deux sont repliés", () => {
    expect(visibleSteps(10, 5)).toEqual([
      step(0),
      { kind: "fold", from: 1, to: 2 },
      ...[3, 4, 5, 6, 7, 8, 9].map(step),
    ]);
  });

  it("sans version courante : le centre est le milieu", () => {
    expect(visibleSteps(10, null)).toEqual(visibleSteps(10, 5));
  });

  it("version courante au bout : l'autre bout reste visible, le milieu se replie", () => {
    expect(visibleSteps(10, 0)).toEqual([
      ...[0, 1, 2].map(step),
      { kind: "fold", from: 3, to: 8 },
      step(9),
    ]);
  });
});
