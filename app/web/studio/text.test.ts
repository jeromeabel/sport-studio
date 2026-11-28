import { describe, expect, test } from "vitest";
import { ddmmyyyy, errorsFor, stripAccents } from "./text";

describe("text", () => {
  test("stripAccents retire les diacritiques, garde la casse", () => {
    expect(stripAccents("Échauffement à l'épaule")).toBe("Echauffement a l'epaule");
  });

  test("ddmmyyyy : AAAA-MM-JJ → JJ/MM/AAAA", () => {
    expect(ddmmyyyy("2026-11-30")).toBe("30/11/2026");
  });

  test("errorsFor : chemin borné, ni préfixe ni sous-chemin", () => {
    const errors = [
      "catalogue/ab.md : nom manquant",
      "catalogue/abc.md : nom manquant",
      "data/catalogue/ab.md : x",
      "exercice « ab » en double : catalogue/ab.md et data/catalogue/ab.md",
      "image revendiquée par catalogue/ab.md, catalogue/abc.md",
    ];
    expect(errorsFor(errors, "catalogue/ab.md")).toEqual([errors[0], errors[3], errors[4]]);
    expect(errorsFor(errors, "data/catalogue/ab.md")).toEqual([errors[2], errors[3]]);
    expect(errorsFor(errors, "catalogue/a+b.md")).toEqual([]);
  });
});
