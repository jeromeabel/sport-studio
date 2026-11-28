import { expect, test } from "vitest";
import { newStepId } from "./ids.ts";

test("newStepId : 6 caractères a-z0-9", () => {
  expect(newStepId()).toMatch(/^[a-z0-9]{6}$/);
});

test("newStepId : déterministe avec un générateur injecté", () => {
  const zeros = (n: number) => new Uint8Array(n);
  expect(newStepId(zeros)).toBe("aaaaaa");
});
