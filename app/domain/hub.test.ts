import { describe, expect, test } from "vitest";
import { exoGroups, hubFilters, hubSeances, seanceCardSub } from "./hub";

const s = (slug: string, title: string, type?: "renfo" | "mobilite" | "bureau") => ({
  slug,
  title,
  ...(type ? { type } : {}),
});

describe("hubFilters", () => {
  test("« toutes » puis les types présents, dans l'ordre des types ; sans type → « autres » en dernier", () => {
    expect(
      hubFilters([
        s("a", "A", "mobilite"),
        s("b", "B"),
        s("c", "C", "renfo"),
        s("d", "D", "renfo"),
      ]),
    ).toEqual(["toutes", "renfo", "mobilite", "autres"]);
  });

  test("un seul groupe : pas de puces", () => {
    expect(hubFilters([s("a", "A", "renfo"), s("b", "B", "renfo")])).toEqual([]);
    expect(hubFilters([])).toEqual([]);
  });
});

describe("hubSeances", () => {
  const all = [s("a", "A", "renfo"), s("b", "B"), s("c", "C", "mobilite"), s("d", "D", "renfo")];

  test("favorites d'abord, l'ordre du bundle gardé dans chaque moitié", () => {
    expect(hubSeances(all, { filter: "toutes", favorites: ["d", "b"] }).map((x) => x.slug)).toEqual(
      ["b", "d", "a", "c"],
    );
  });

  test("filtre par type, et « autres » pour les séances sans type", () => {
    expect(hubSeances(all, { filter: "renfo", favorites: ["d"] }).map((x) => x.slug)).toEqual([
      "d",
      "a",
    ]);
    expect(hubSeances(all, { filter: "autres", favorites: [] }).map((x) => x.slug)).toEqual(["b"]);
  });
});

describe("seanceCardSub", () => {
  test("durée et nombre d'exercices, seulement ce qui est connu", () => {
    expect(seanceCardSub({ minutes: 8, steps: 5 })).toBe("8 min · 5 exos");
    expect(seanceCardSub({ steps: 1 })).toBe("1 exo");
    expect(seanceCardSub({ minutes: 20, steps: 0 })).toBe("20 min");
    expect(seanceCardSub({ steps: 0 })).toBe("");
  });
});

describe("exoGroups", () => {
  test("groupés par type dans l'ordre des types, triés par nom, groupes vides omis", () => {
    const e = (slug: string, name: string, type: "renfo" | "souplesse" | "cardio") => ({
      slug,
      name,
      type,
    });
    expect(
      exoGroups([
        e("z", "Zèbre", "souplesse"),
        e("p", "Pompe", "renfo"),
        e("e", "Écarté", "renfo"),
        e("a", "Abdos", "renfo"),
      ]).map((g) => [g.type, g.exos.map((x) => x.slug)]),
    ).toEqual([
      ["renfo", ["a", "e", "p"]],
      ["souplesse", ["z"]],
    ]);
  });
});

describe("hubSeances, départ", () => {
  test("la séance du bilan de départ n'est pas dans la grille", () => {
    const all = [s("a", "A", "renfo"), { ...s("d", "D"), depart: true as const }];
    expect(hubSeances(all, { filter: "toutes", favorites: ["d"] }).map((x) => x.slug)).toEqual([
      "a",
    ]);
  });
});
