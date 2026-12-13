import { expect, test } from "vitest";
import { hasGap, toggleGap } from "./gaps.ts";

test("un écart entre dans la note et en ressort, les mots écrits restent", () => {
  const one = toggleGap("côté gauche surtout", "Dos rond");
  expect(one).toBe("Dos rond · côté gauche surtout");
  const two = toggleGap(one, "Fesses décollées");
  expect(hasGap(two, "Dos rond")).toBe(true);
  expect(toggleGap(toggleGap(two, "Dos rond"), "Fesses décollées")).toBe("côté gauche surtout");
});

test("note vide ; un mot qui contient l'écart n'est pas l'écart", () => {
  expect(toggleGap("", "Dos rond")).toBe("Dos rond");
  expect(toggleGap("Dos rond", "Dos rond")).toBe("");
  expect(hasGap("Dos rond au début", "Dos rond")).toBe(false);
});
