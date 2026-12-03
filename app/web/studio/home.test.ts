import { describe, expect, test } from "vitest";
import type { PropositionNote } from "../../domain/proposition";
import type { Studio } from "../../domain/studio";
import { changedRows, reviewRows } from "./home";

const studio = {
  exercises: [{ slug: "planche", name: "Planche" }],
  seances: [],
  programmes: [],
  conseils: [],
} as unknown as Studio;

describe("changedRows", () => {
  test("une note supprimée garde son slug comme nom, suivi de (supprimée)", () => {
    const rows = changedRows(
      {
        builtAt: "2100-01-01T10:00:00.000Z",
        changed: [
          { kind: "exercise", slug: "planche", path: "catalogue/planche.md", change: "modified" },
          { kind: "seance", slug: "vieille", path: "data/seances/vieille.md", change: "deleted" },
        ],
      },
      studio,
    );
    expect(rows).toEqual([
      { path: "catalogue/planche.md", kind: "Exercice", name: "Planche" },
      { path: "data/seances/vieille.md", kind: "Séance", name: "vieille (supprimée)" },
    ]);
  });

  test("une ligne par objet : note et deux PNG d'un exercice font une seule ligne", () => {
    const rows = changedRows(
      {
        builtAt: "2100-01-01T10:00:00.000Z",
        changed: [
          { kind: "exercise", slug: "planche", path: "catalogue/planche.md", change: "modified" },
          { kind: "exercise", slug: "planche", path: "catalogue/planche.png", change: "modified" },
          { kind: "exercise", slug: "planche", path: "catalogue/planche-2.png", change: "deleted" },
        ],
      },
      studio,
    );
    expect(rows).toEqual([{ path: "catalogue/planche.md", kind: "Exercice", name: "Planche" }]);
  });

  test("un PNG supprimé d'un exercice existant : modifié, pas supprimé", () => {
    const rows = changedRows(
      {
        builtAt: "2100-01-01T10:00:00.000Z",
        changed: [
          { kind: "exercise", slug: "planche", path: "catalogue/planche-2.png", change: "deleted" },
        ],
      },
      studio,
    );
    expect(rows.map((r) => r.name)).toEqual(["Planche"]);
  });
});

describe("reviewRows : proposition de programme", () => {
  const block = (weeks: number) => ({ weeks, days: {}, changes: [] });
  const programmeNote = (over: Record<string, unknown>): PropositionNote => ({
    path: "data/propositions/2026-12-02-hiver.md",
    slug: "2026-12-02-hiver",
    text: "",
    body: "",
    errors: [],
    blocking: [],
    proposition: {
      kind: "programme",
      date: "2026-12-02",
      status: "open",
      summary: "Programme d'hiver",
      programme: "hiver",
      seances: [],
      repartition: [{ objectif: "souplesse-hanches", ou: ["mobilite-a"] }],
      sources: [],
      ...over,
    } as PropositionNote["proposition"],
  });

  test("complet : « Programme proposé · <date> · <n> semaines », vers l'éditeur", () => {
    const complet = {
      name: "Hiver",
      start: "2026-12-07",
      weeks: 6,
      goal: "Souplesse",
      rules: [],
      blocks: [block(4), block(2)],
    };
    const [row] = reviewRows([programmeNote({ complet })], studio, [], new Set());
    expect(row).toEqual({
      slug: "2026-12-02-hiver",
      title: "Programme d'hiver",
      line: "Programme proposé · 2 décembre · 6 semaines",
      newCount: 0,
      to: "/studio/propositions/2026-12-02-hiver/programme",
    });
  });

  test("suite : « Bloc suivant proposé · <date> · <n> semaines » (somme des blocs proposés)", () => {
    const [row] = reviewRows(
      [programmeNote({ programme: "automne", suite: { blocks: [block(2), block(1)] } })],
      studio,
      [],
      new Set(),
    );
    expect(row?.line).toBe("Bloc suivant proposé · 2 décembre · 3 semaines");
    expect(row?.to).toBe("/studio/propositions/2026-12-02-hiver/programme");
  });
});
