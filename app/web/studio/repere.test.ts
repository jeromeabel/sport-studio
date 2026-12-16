import { describe, expect, test } from "vitest";
import { RepereFrontmatter, type Repere } from "../../domain/reperes";
import {
  emptyRepereForm,
  paliersChange,
  parseRepere,
  repereDirty,
  repereErrors,
  repereForm,
  repereFrontmatter,
  repereSlug,
} from "./repere";

const nombre: Repere = {
  slug: "pompes",
  kind: "nombre",
  label: "Pompes",
  how: ["Genoux au sol", "Dos droit"],
  every: 2,
  order: 100,
  paliers: [5, 7.5, 10],
  question: "Combien de pompes ?",
  part: "force",
  decides: "Choisit la variante",
  movements: ["pousser", "tirer"],
  objectifs: ["o1"],
};
const marches: Repere = {
  slug: "pont",
  kind: "palier",
  label: "Pont",
  how: [],
  every: 1,
  order: 100,
  paliers: ["Sol", "Une jambe", "Complet"],
  images: ["a", null, "c"],
  depart: true,
  amount: "fois",
  debut: 2,
};

const roundTrip = (r: Repere) => {
  const fm: Record<string, unknown> = { ...r };
  delete fm.slug;
  return [RepereFrontmatter.parse(repereFrontmatter(repereForm(r))), RepereFrontmatter.parse(fm)];
};

describe("aller-retour", () => {
  test("repère chiffré", () => {
    const [a, b] = roundTrip(nombre);
    expect(a).toEqual(b);
  });
  test("repère à paliers, images, départ", () => {
    const [a, b] = roundTrip(marches);
    expect(a).toEqual(b);
  });
  test("objectifs gardés, vides omis", () => {
    const fm = repereFrontmatter(repereForm(nombre));
    expect(fm.objectifs).toEqual(["o1"]);
    const minimal = repereFrontmatter({ ...emptyRepereForm(), label: " X ", paliers: ["3"] });
    expect(minimal).toEqual({ kind: "nombre", label: "X", paliers: [3] });
  });
  test("virgule décimale", () => {
    const f = { ...emptyRepereForm("distance"), label: "Marche", paliers: ["1,5", "3"] };
    expect(parseRepere(f).success).toBe(true);
    expect(repereFrontmatter(f).paliers).toEqual([1.5, 3]);
  });
});

describe("repereDirty", () => {
  test("égal puis modifié", () => {
    const a = repereForm(nombre);
    expect(repereDirty(a, repereForm(nombre))).toBe(false);
    expect(repereDirty(a, { ...a, label: "Autre" })).toBe(true);
  });
});

describe("repereErrors", () => {
  const ok = repereForm(nombre);
  test("valide", () => expect(repereErrors(ok)).toEqual([]));
  test("libellé vide", () => {
    expect(repereErrors({ ...ok, label: " " }).map((e) => e.field)).toContain("label");
  });
  test("paliers chiffrés croissants", () => {
    expect(repereErrors({ ...ok, paliers: ["5", "5"] })[0]?.field).toBe("paliers");
    expect(repereErrors({ ...ok, paliers: ["a", "5"] })[0]?.field).toBe("paliers");
  });
  test("images de même longueur", () => {
    expect(repereErrors({ ...ok, images: [null] }).map((e) => e.field)).toContain("images");
  });
  test("départ exige une image par palier", () => {
    expect(repereErrors({ ...ok, depart: true }).map((e) => e.field)).toContain("images");
    expect(repereErrors(repereForm(marches)).map((e) => e.field)).toContain("images");
  });
  test("début dans les paliers", () => {
    const f = { ...repereForm(marches), depart: false, debut: 4 };
    expect(repereErrors(f).map((e) => e.field)).toContain("debut");
  });
});

describe("paliersChange", () => {
  const a = ["Sol", "Une jambe", "Complet"];
  test("identique", () => expect(paliersChange(a, [...a])).toBe("identique"));
  test("retouche de texte", () => {
    expect(paliersChange(a, ["Sol", "Une jambe, 10 s", "Complet"])).toBe("texte");
  });
  test("ajout à la fin", () => expect(paliersChange(a, [...a, "Plus"])).toBe("ajout"));
  test("retrait", () => expect(paliersChange(a, ["Sol", "Complet"])).toBe("renumerote"));
  test("insertion au milieu", () => {
    expect(paliersChange(a, ["Sol", "Neuf", "Une jambe", "Complet"])).toBe("renumerote");
  });
  test("échange", () => {
    expect(paliersChange(a, ["Une jambe", "Sol", "Complet"])).toBe("renumerote");
  });
});

describe("repereSlug", () => {
  test("accents et ponctuation", () => {
    expect(repereSlug("  Équilibre, une jambe !")).toBe("equilibre-une-jambe");
  });
});
