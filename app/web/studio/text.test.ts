import { describe, expect, test } from "vitest";
import { ddmmyyyy, errorsFor, stripAccents, withoutPaths } from "./text";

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

  test("withoutPaths : la note affichée se tait, les autres sont dites par leur nom", () => {
    const own = "data/seances/ab.md";
    expect(withoutPaths(`${own} : étape x : exercice « y » introuvable`, own)).toBe(
      "étape x : exercice « y » introuvable",
    );
    expect(withoutPaths("data/programmes/p-1.md : blocks.0 : vide", own)).toBe(
      "« p-1 » : blocks.0 : vide",
    );
    expect(
      withoutPaths("exercice « ab » en double : catalogue/ab.md et data/catalogue/ab.md"),
    ).toBe("exercice « ab » en double : « ab » et « ab »");
    expect(withoutPaths("postures.0.image : catalogue/ab-2.png introuvable")).toBe(
      "postures.0.image : « ab-2 » introuvable",
    );
  });
});
