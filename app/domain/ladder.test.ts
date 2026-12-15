import { describe, expect, it } from "vitest";
import { visibleSteps, type LadderRow } from "./ladder";

const step = (index: number): LadderRow => ({ kind: "step", index });

describe("visibleSteps", () => {
  it("six versions ou moins : tout, du plus dur au plus simple", () => {
    expect(visibleSteps(6, 0)).toEqual([5, 4, 3, 2, 1, 0].map(step));
    expect(visibleSteps(1, null)).toEqual([step(0)]);
  });

  it("dix versions : un trou d'une version est montré, deux sont repliés", () => {
    expect(visibleSteps(10, 5)).toEqual([
      ...[9, 8, 7, 6, 5, 4, 3].map(step),
      { kind: "fold", from: 1, to: 2 },
      step(0),
    ]);
  });

  it("sans version courante : le centre est le milieu", () => {
    expect(visibleSteps(10, null)).toEqual(visibleSteps(10, 5));
  });

  it("version courante au bout : l'autre bout reste visible, le milieu se replie", () => {
    expect(visibleSteps(10, 0)).toEqual([
      step(9),
      { kind: "fold", from: 3, to: 8 },
      ...[2, 1, 0].map(step),
    ]);
  });
});
