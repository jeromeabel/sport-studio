import { expect, test } from "vitest";
import { cueParts } from "./cue";

test("consigne : le mot du cadre en tête est séparé du texte", () => {
  expect(cueParts("Dos : plat, immobile")).toEqual({ word: "Dos", text: "plat, immobile" });
  expect(cueParts("Geste: monter : puis descendre")).toEqual({
    word: "Geste",
    text: "monter : puis descendre",
  });
});

test("consigne : sans mot du cadre, le texte reste entier", () => {
  for (const c of ["Dos plat", "Variante : plus lente", "dos : plat", "Dos :"])
    expect(cueParts(c)).toEqual({ word: null, text: c });
});
