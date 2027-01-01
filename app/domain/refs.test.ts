import { describe, expect, it } from "vitest";
import { isWebUrl, parseTarget, Refs, sameRefs, savoirTitle, webRefs } from "./refs.ts";

const web = { titre: "Page", url: "https://exemple.org/geste" };
const inner = { titre: "Gainage", vers: "exercice:planche" };

describe("Refs", () => {
  it("accepte une adresse web et un lien interne", () => {
    expect(Refs.safeParse([web, inner]).success).toBe(true);
  });
  it.each([
    ["javascript:alert(1)"],
    ["ftp://exemple.org"],
    ["https://moi:secret@exemple.org"],
    ["https://exemple.org/a b"],
    ["exemple.org"],
  ])("refuse l'adresse %s", (url) => {
    expect(isWebUrl(url)).toBe(false);
    expect(Refs.safeParse([{ titre: "x", url }]).success).toBe(false);
  });
  it.each([
    ["source:../profil/douleurs"],
    ["savoir:profil/x"],
    ["savoir:autre/x"],
    ["profil:x"],
    ["exercice:"],
  ])("refuse la cible %s", (vers) => {
    expect(parseTarget(vers)).toBeNull();
    expect(Refs.safeParse([{ titre: "x", vers }]).success).toBe(false);
  });
  it("refuse un titre vide, un doublon, une quatrième référence, les deux cibles à la fois", () => {
    expect(Refs.safeParse([{ ...web, titre: " " }]).success).toBe(false);
    expect(Refs.safeParse([web, { ...web, titre: "Autre" }]).success).toBe(false);
    const four = [1, 2, 3, 4].map((n) => ({ titre: "x", url: `https://exemple.org/${n}` }));
    expect(Refs.safeParse(four).success).toBe(false);
    expect(Refs.safeParse([{ ...web, ...inner }]).success).toBe(false);
  });
});

it("lit la cible d'un lien interne", () => {
  expect(parseTarget("savoir:sport/roue")).toEqual({ kind: "savoir", id: "sport/roue" });
  expect(parseTarget("savoir:nutrition/reperes-alimentaires")).toEqual({
    kind: "savoir",
    id: "nutrition/reperes-alimentaires",
  });
});
it("ne garde que les liens web", () => {
  expect(webRefs([inner, web])).toEqual([web]);
  expect(webRefs(undefined)).toEqual([]);
});
it("compare titre et cible, dans l'ordre", () => {
  expect(sameRefs(undefined, [])).toBe(true);
  expect(sameRefs([web, inner], [inner, web])).toBe(false);
  expect(sameRefs([web], [{ ...web, titre: "Autre" }])).toBe(false);
});
it("titre une note de savoir par son nom de fichier", () => {
  expect(savoirTitle("sport/temps-assis-pauses")).toBe("Temps assis pauses");
});
