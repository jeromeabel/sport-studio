import { describe, expect, test } from "vitest";
import { CURVE_MAX, releveCurve } from "./releve-curve";
import { releveEntry, type Repere } from "./reperes";

const common = { how: [], every: 1, order: 1 };
const niveaux: Repere = {
  ...common,
  slug: "niveaux",
  kind: "palier",
  label: "Niveaux",
  paliers: ["A", "B", "C", "D"],
};
const marche: Repere = {
  ...common,
  slug: "marche",
  kind: "distance",
  label: "Marche",
  paliers: [5, 10],
};
const day = (i: number) => `2026-11-${String(i).padStart(2, "0")}`;
const at = (r: Repere, i: number, value: number) =>
  releveEntry({ repere: r, date: day(i), value, now: `${day(i)}T08:00:00.000Z` });

describe("releveCurve", () => {
  test("moins de deux résultats : pas de courbe", () => {
    expect(releveCurve(marche, [])).toBeNull();
    expect(releveCurve(marche, [at(marche, 1, 5)])).toBeNull();
  });

  test("niveaux : la hauteur suit l'échelle entière, pas les seuls résultats", () => {
    const c = releveCurve(niveaux, [at(niveaux, 1, 1), at(niveaux, 2, 3), at(niveaux, 3, 4)])!;
    expect(c.points.map((p) => p.height)).toEqual([0, 2 / 3, 1]);
    expect(c.points.map((p) => p.text)).toEqual(["1", "3", "4"]);
    expect(c.caption).toBe("Hauteur = niveau, de 1 à 4.");
  });

  test("« Pas encore » : l'échelle part de 0", () => {
    const c = releveCurve(niveaux, [at(niveaux, 1, 0), at(niveaux, 2, 2)])!;
    expect(c.points.map((p) => p.height)).toEqual([0, 0.5]);
    expect(c.caption).toBe("Hauteur = niveau, de 0 à 4.");
  });

  test("nombre : du plus bas au plus haut résultat, virgule française, unité en légende", () => {
    const c = releveCurve(marche, [at(marche, 1, 5), at(marche, 2, 5.5), at(marche, 3, 7)])!;
    expect(c.points.map((p) => p.height)).toEqual([0, 0.25, 1]);
    expect(c.points.map((p) => p.text)).toEqual(["5", "5,5", "7"]);
    expect(c.caption).toBe("En kilomètres.");
  });

  test("toujours le même résultat : ligne à mi-hauteur", () => {
    const c = releveCurve(marche, [at(marche, 1, 5), at(marche, 2, 5)])!;
    expect(c.points.map((p) => p.height)).toEqual([0.5, 0.5]);
  });

  test("x : de 0 à 1, à pas égaux", () => {
    const c = releveCurve(marche, [at(marche, 1, 5), at(marche, 2, 6), at(marche, 20, 7)])!;
    expect(c.points.map((p) => p.x)).toEqual([0, 0.5, 1]);
  });

  test("seulement les derniers résultats", () => {
    const all = Array.from({ length: CURVE_MAX + 2 }, (_, i) => at(marche, i + 1, i + 1));
    const c = releveCurve(marche, all)!;
    expect(c.points).toHaveLength(CURVE_MAX);
    expect(c.points.at(-1)!.date).toBe(day(CURVE_MAX + 2));
  });

  test("ancienne mesure, « Je ne sais pas » et « Passé » : hors de la courbe", () => {
    const old = { ...at(niveaux, 1, 1), unit: "temps" as const };
    const unknown = { ...at(niveaux, 2, 0), mode: "inconnu" as const };
    const skipped = { ...at(niveaux, 3, 0), mode: "passe" as const };
    expect(releveCurve(niveaux, [old, unknown, skipped, at(niveaux, 4, 2)])).toBeNull();
  });

  test("sans lignes : lines vide", () => {
    expect(releveCurve(marche, [at(marche, 1, 5), at(marche, 2, 6)])!.lines).toEqual([]);
  });

  test("ligne hors des résultats : l'échelle s'élargit, la ligne est en bas", () => {
    const p: Repere = { ...marche, slug: "poids-demo", kind: "poids", paliers: [1] };
    const withLines = { ...p, lignes: [{ valeur: 58, libelle: "Repère bas" }] } as Repere;
    const c = releveCurve(withLines, [at(p, 1, 60), at(p, 2, 62)])!;
    expect(c.lines).toEqual([{ height: 0, label: "Repère bas", text: "58" }]);
    expect(c.points.map((x) => x.height)).toEqual([0.5, 1]);
  });

  test("ligne dans l'échelle : même formule de hauteur", () => {
    const p = { ...marche, lignes: [{ valeur: 6, libelle: "Milieu" }] } as Repere;
    const c = releveCurve(p, [at(marche, 1, 5), at(marche, 2, 7)])!;
    expect(c.lines).toEqual([{ height: 0.5, label: "Milieu", text: "6" }]);
    expect(c.points.map((x) => x.height)).toEqual([0, 1]);
  });
});

test("longueur : en centimètres, avec ses lignes de repère", () => {
  const taille: Repere = {
    ...common,
    slug: "taille",
    kind: "longueur",
    label: "Taille",
    paliers: [],
    lignes: [{ valeur: 100, libelle: "repère 100" }],
  };
  const c = releveCurve(taille, [at(taille, 1, 91), at(taille, 2, 90.5)])!;
  expect(c.caption).toBe("En centimètres.");
  expect(c.lines).toEqual([{ height: 1, label: "repère 100", text: "100" }]);
  expect(c.points.map((p) => p.text)).toEqual(["91", "90,5"]);
});
