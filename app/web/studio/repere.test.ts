import { describe, expect, test } from "vitest";
import { RepereFrontmatter, type Repere } from "../../domain/reperes";
import {
  emptyRepereForm,
  paliersChange,
  parseRepere,
  repereGroups,
  repereMeta,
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
  court: "Pompes d'affilée",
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
  test("noté par côté : gardé, jamais sur un test chiffré", () => {
    const f = repereForm({ ...marches, sides: true } as Repere);
    expect(repereFrontmatter(f)).toMatchObject({ sides: true });
    expect(repereFrontmatter({ ...f, kind: "nombre" })).not.toHaveProperty("sides");
  });
  test("objectifs gardés, vides omis", () => {
    const fm = repereFrontmatter(repereForm(nombre));
    expect(fm.objectifs).toEqual(["o1"]);
    const minimal = repereFrontmatter({ ...emptyRepereForm(), label: " X ", paliers: ["3"] });
    expect(minimal).toEqual({ kind: "nombre", label: "X", paliers: [3] });
  });
  test("lignes gardées à l'enregistrement, absentes si vides", () => {
    const poids = {
      slug: "poids-demo",
      kind: "poids",
      label: "Poids demo",
      how: [],
      every: 1,
      order: 100,
      paliers: [1, 2],
      lignes: [{ valeur: 70, libelle: "Bas" }],
    } as Repere;
    expect(repereFrontmatter(repereForm(poids))).toMatchObject({
      lignes: [{ valeur: 70, libelle: "Bas" }],
    });
    const [a, b] = roundTrip(poids);
    expect(a).toEqual(b);
    expect(repereFrontmatter(repereForm(nombre))).not.toHaveProperty("lignes");
    expect(emptyRepereForm().lignes).toEqual([]);
  });
  test("renumbers gardés à l'enregistrement", () => {
    const withRev = {
      ...marches,
      renumbers: [{ id: "r1", avant: [...marches.paliers].reverse() }],
    };
    expect(repereFrontmatter(repereForm(withRev))).toMatchObject({
      renumbers: [{ id: "r1", avant: [...marches.paliers].reverse() }],
    });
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

describe("liste des tests", () => {
  const mk = (slug: string, over: Partial<Repere> = {}): Repere =>
    ({ ...nombre, slug, label: slug, part: undefined, ...over }) as Repere;

  test("groupes par partie dans l'ordre fixe, « En pause » à la fin, groupe vide absent", () => {
    const g = repereGroups([
      mk("a", { part: "souplesse" }),
      mk("b", { part: "force" }),
      mk("c"),
      mk("d", { part: "force", status: "paused" }),
    ]);
    expect(g.map((x) => x.title)).toEqual(["Force", "Souplesse", "Mesures", "En pause"]);
    expect(g[3]!.items.map((r) => r.slug)).toEqual(["d"]);
  });

  test("dans un groupe : par ordre puis libellé", () => {
    const g = repereGroups([mk("z", { order: 1 }), mk("b", { order: 5 }), mk("a", { order: 5 })]);
    expect(g[0]!.items.map((r) => r.slug)).toEqual(["z", "a", "b"]);
  });

  test("ligne d'info : paliers, bilan de départ, rythme", () => {
    expect(repereMeta(mk("a", { paliers: [1, 2, 3], every: 1 }))).toEqual(["3 paliers"]);
    expect(
      repereMeta(mk("b", { paliers: [1], every: 3, depart: true, images: ["x.png"] })),
    ).toEqual(["1 palier", "Bilan de départ", "Tous les 3 semaines"]);
  });
});

describe("revue 19g", () => {
  test("paliersChange : insertion avant le dernier palier à 2 paliers = renumerote", () => {
    expect(paliersChange(["Sol", "Complet"], ["Sol", "Neuf", "Complet"])).toBe("renumerote");
  });
  test("repereForm garde les points d'un palier texte", () => {
    const f = repereForm({ ...marches, paliers: ["Sol.", "10.5 cm"] });
    expect(f.paliers).toEqual(["Sol.", "10.5 cm"]);
  });
});

describe("longueur, sans paliers", () => {
  const tour: Repere = {
    slug: "tour",
    kind: "longueur",
    label: "Tour",
    how: [],
    every: 4,
    order: 100,
    paliers: [],
    lignes: [{ valeur: 100, libelle: "repère 100" }],
  };

  test("longueur : rien des paliers n'est écrit ni exigé", () => {
    const f = {
      ...emptyRepereForm("longueur"),
      label: "Tour",
      paliers: ["5", "abc"],
      images: ["a.png", null],
      depart: true,
      lignes: [{ valeur: 100, libelle: "repère 100" }],
    };
    const out = repereFrontmatter(f);
    for (const k of ["paliers", "images", "depart"]) expect(out).not.toHaveProperty(k);
    expect(out.lignes).toEqual([{ valeur: 100, libelle: "repère 100" }]);
    expect(RepereFrontmatter.safeParse(out).success).toBe(true);
    expect(repereErrors(f)).toEqual([]);
  });

  test("aller-retour : les lignes restent, aucun palier ajouté", () => {
    const out = repereFrontmatter(repereForm(tour));
    expect(out).not.toHaveProperty("paliers");
    expect(out.lignes).toEqual(tour.lignes);
    const [a, b] = roundTrip(tour);
    expect(a).toEqual(b);
  });

  test("la liste ne parle pas de paliers", () => {
    expect(repereMeta(tour)).toEqual(["Tous les 4 semaines"]);
  });
});
