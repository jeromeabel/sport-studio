import { describe, expect, test } from "vitest";
import type { Bundle } from "./bundle";
import { gapText, keyTiles } from "./key-tests";
import type { JournalEntry } from "./journal";
import { releveEntry, type Repere, type ReleveMode } from "./reperes";

const common = { how: [], every: 1, order: 1 };
const poids: Repere = {
  ...common,
  slug: "poids-demo",
  kind: "poids",
  label: "Poids",
  paliers: [1],
};
const niveaux: Repere = {
  ...common,
  slug: "niveaux-demo",
  kind: "palier",
  label: "Niveaux",
  paliers: ["A", "B", "C", "D"],
};
const cotes: Repere = { ...niveaux, slug: "cotes-demo", sides: true };
const START = "2026-11-10";
const day = (i: number) => `2026-11-${String(i).padStart(2, "0")}`;
const at = (r: Repere, i: number, value: number, mode?: ReleveMode): JournalEntry =>
  releveEntry({ repere: r, date: day(i), value, mode, now: `${day(i)}T08:00:00.000Z` });

const bundleOf = (keys: string[] | undefined, reperes: Repere[]) =>
  ({ programme: { start: START, ...(keys && { keys }) }, reperes }) as unknown as Bundle;

describe("keyTiles", () => {
  test("sans keys, sans bundle : rien", () => {
    expect(keyTiles({ bundle: bundleOf(undefined, [poids]), entries: [] })).toEqual([]);
    expect(keyTiles({ bundle: null, entries: [] })).toEqual([]);
  });

  test("slug inconnu ignoré, ordre de keys", () => {
    const t = keyTiles({
      bundle: bundleOf(["niveaux-demo", "absent", "poids-demo"], [poids, niveaux]),
      entries: [],
    });
    expect(t.map((x) => x.repere.slug)).toEqual(["niveaux-demo", "poids-demo"]);
  });

  test("poids : valeur et écart depuis le départ", () => {
    const [t] = keyTiles({
      bundle: bundleOf(["poids-demo"], [poids]),
      entries: [at(poids, 11, 60), at(poids, 12, 59.4)],
    });
    expect(t!.value).toBe("59,4 kg");
    expect(t!.line).toBe("\u22120,6\u00a0depuis le départ");
    expect(t!.curve).not.toBeNull();
  });

  test("résultat antérieur au départ ignoré pour la base", () => {
    const [t] = keyTiles({
      bundle: bundleOf(["poids-demo"], [poids]),
      entries: [at(poids, 1, 80), at(poids, 11, 60), at(poids, 12, 59.4)],
    });
    expect(t!.line).toBe("\u22120,6\u00a0depuis le départ");
  });

  test("un seul résultat : valeur seule, ni ligne ni courbe", () => {
    const [t] = keyTiles({
      bundle: bundleOf(["poids-demo"], [poids]),
      entries: [at(poids, 11, 60)],
    });
    expect(t).toMatchObject({ value: "60 kg", line: null, curve: null });
  });

  test("que des déclarés : jamais noté", () => {
    const [t] = keyTiles({
      bundle: bundleOf(["niveaux-demo"], [niveaux]),
      entries: [at(niveaux, 11, 2, "declare"), at(niveaux, 12, 3, "declare")],
    });
    expect(t).toMatchObject({ value: null, line: null, curve: null });
  });

  test("palier : niveau et libellé", () => {
    const [t] = keyTiles({
      bundle: bundleOf(["niveaux-demo"], [niveaux]),
      entries: [at(niveaux, 11, 3)],
    });
    expect(t!.value).toBe("Niveau 3 / 4");
    expect(t!.line).toBe("C");
  });

  test("palier hors de l'échelle : pas de ligne vide", () => {
    const [t] = keyTiles({
      bundle: bundleOf(["niveaux-demo"], [niveaux]),
      entries: [at(niveaux, 11, 9)],
    });
    expect(t!.line).toBeNull();
  });

  test("palier par côté", () => {
    const [t] = keyTiles({
      bundle: bundleOf(["cotes-demo"], [cotes]),
      entries: [at(cotes, 11, 2)],
    });
    expect(t!.line).toBe("côté le moins haut");
  });
});

describe("gapText", () => {
  test("écart nul, positif", () => {
    const a = [at(poids, 11, 60), at(poids, 12, 60)] as never[];
    expect(gapText(poids, a, START)).toBe("Comme au départ");
    const b = [at(poids, 11, 60), at(poids, 12, 60.5)] as never[];
    expect(gapText(poids, b, START)).toBe("+0,5\u00a0depuis le départ");
  });
  test("un décimal pour poids et distance, entiers pour nombre et temps", () => {
    const nombre: Repere = { ...common, slug: "n-demo", kind: "nombre", label: "N", paliers: [1] };
    const temps: Repere = { ...common, slug: "t-demo", kind: "temps", label: "T", paliers: [1] };
    const dist: Repere = { ...common, slug: "d-demo", kind: "distance", label: "D", paliers: [1] };
    const pair = (r: Repere, a: number, b: number) => [at(r, 11, a), at(r, 12, b)] as never[];
    expect(gapText(nombre, pair(nombre, 5, 15), START)).toBe("+10\u00a0depuis le départ");
    expect(gapText(temps, pair(temps, 40, 30), START)).toBe("\u221210\u00a0depuis le départ");
    expect(gapText(dist, pair(dist, 3, 5), START)).toBe("+2,0\u00a0depuis le départ");
    expect(gapText(poids, pair(poids, 60, 62), START)).toBe("+2,0\u00a0depuis le départ");
  });
});

test("longueur : écart au dixième, sans mot qui juge", () => {
  const taille: Repere = {
    ...common,
    slug: "taille",
    kind: "longueur",
    label: "Taille",
    paliers: [],
  };
  const releves = [at(taille, 11, 91), at(taille, 12, 90.5)] as Parameters<typeof gapText>[1];
  expect(gapText(taille, releves, START)).toBe("\u22120,5\u00a0depuis le départ");
});
