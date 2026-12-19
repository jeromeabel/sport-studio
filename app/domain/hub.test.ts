import { describe, expect, test } from "vitest";
import {
  bodyFilter,
  exoGroups,
  gridSeances,
  hubFilters,
  hubSeances,
  lastDone,
  seanceCardSub,
  sortSeances,
} from "./hub";
import type { JournalEntry, SeanceEntry } from "./journal";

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

describe("gridSeances, départ", () => {
  test("la séance du bilan de départ n'est pas dans la grille", () => {
    const all = [s("a", "A", "renfo"), { ...s("d", "D"), depart: true as const }];
    expect(gridSeances(all).map((x) => x.slug)).toEqual(["a"]);
  });
});

const done = (seance: string, date: string, more: Partial<SeanceEntry> = {}): JournalEntry => ({
  kind: "seance",
  id: `${seance}-${date}`,
  date,
  startedAt: `${date}T08:00:00.000Z`,
  seance,
  durationSec: 600,
  note: "",
  steps: [],
  ...more,
});

describe("lastDone", () => {
  test("dernière date de chaque séance, déclarée comprise, arrêtée non", () => {
    const last = lastDone([
      done("a", "2026-12-02"),
      done("a", "2026-12-05", { status: "declared", durationSec: 0 }),
      done("a", "2026-12-04"),
      done("b", "2026-12-06", { status: "stopped", plannedSteps: 4 }),
    ]);
    expect([...last]).toEqual([["a", "2026-12-05"]]);
  });
});

describe("sortSeances", () => {
  const all = [s("z", "Équilibre"), s("a", "renfo"), s("m", "Dos"), s("n", "Étirements")];
  const last = new Map([
    ["a", "2026-12-01"],
    ["n", "2026-12-03"],
  ]);
  const slugs = (by: Parameters<typeof sortSeances>[1]) =>
    sortSeances(all, by, last).map((x) => x.slug);

  test("programme : l'ordre du bundle", () => {
    expect(slugs("programme")).toEqual(["z", "a", "m", "n"]);
  });
  test("alphabétique : accents et majuscules ignorés", () => {
    expect(slugs("alphabetique")).toEqual(["m", "z", "n", "a"]);
  });
  test("récentes : la dernière faite d'abord, les jamais faites ensuite dans l'ordre du bundle", () => {
    expect(slugs("recentes")).toEqual(["n", "a", "z", "m"]);
  });
});

describe("bodyFilter", () => {
  const exos = [
    { slug: "pompe", muscles: { principal: ["poitrine" as const], aide: ["ventre" as const] } },
    { slug: "planche", muscles: { principal: ["ventre" as const], aide: [] } },
    {
      slug: "pont",
      muscles: { principal: ["fessiers" as const, "bas-du-dos" as const], aide: [] },
    },
    { slug: "sans" },
  ];
  test("selon les muscles principaux ; sans choix, tout passe", () => {
    const of = (z: Parameters<typeof bodyFilter>[1]) => bodyFilter(exos, z).map((e) => e.slug);
    expect(of(null)).toEqual(["pompe", "planche", "pont", "sans"]);
    expect(of("haut")).toEqual(["pompe"]);
    expect(of("tronc")).toEqual(["planche", "pont"]);
    expect(of("jambes")).toEqual(["pont"]);
  });
});
