import { expect, test } from "vitest";
import { stepBack, stepForward } from "./history";

test("un pas en arrière puis en avant rend le même état", () => {
  const t = { draft: "c", past: [{ draft: "a" }, { draft: "b", merge: "m" }], future: [] };
  const back = stepBack(t)!;
  expect(back).toEqual({ draft: "b", past: [{ draft: "a" }], future: ["c"] });
  expect(stepForward(back)).toEqual({ ...t, past: [{ draft: "a" }, { draft: "b" }] });
});
test("au bout, rien ne bouge", () => {
  const t = { draft: "a", past: [], future: [] };
  expect(stepBack(t)).toBeNull();
  expect(stepForward(t)).toBeNull();
});
