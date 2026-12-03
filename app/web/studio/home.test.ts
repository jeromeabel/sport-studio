import { describe, expect, test } from "vitest";
import type { Studio } from "../../domain/studio";
import { changedRows } from "./home";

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
