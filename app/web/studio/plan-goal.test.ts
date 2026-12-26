import { expect, test } from "vitest";
import { askGoal, takeGoal } from "./plan-goal";

test("l'objectif demandé ne sert qu'une fois", () => {
  expect(takeGoal()).toBeNull();
  askGoal("but");
  expect(takeGoal()).toBe("but");
  expect(takeGoal()).toBeNull();
});
