import { expect, test } from "vitest";
import { isMirrored, sideLabel } from "./side.ts";

test("le côté se dit avec la partie du corps, accordée", () => {
  expect(sideLabel("G")).toBe("côté gauche");
  expect(sideLabel("D", "Appui")).toBe("appui droit");
  expect(sideLabel("D", "Jambe arrière")).toBe("jambe arrière droite");
  expect(sideLabel("G", "Genou au sol")).toBe("genou gauche au sol");
});

test("image retournée seulement quand on sait quel côté elle montre", () => {
  expect(isMirrored("G", "D")).toBe(true);
  expect(isMirrored("D", "D")).toBe(false);
  expect(isMirrored("G", undefined)).toBe(false);
  expect(isMirrored(null, "D")).toBe(false);
});
