import { describe, expect, it } from "vitest";
import { parseFiche, renderIndex } from "./source-fiche.ts";
import type { SourceFrontmatter } from "./source.ts";

const src = (over: Partial<SourceFrontmatter>): SourceFrontmatter => ({
  id: "a",
  genre: "video",
  titre: "T",
  cle: "k",
  ajoutee: "2026-12-01",
  etat: "brute",
  ...over,
});

describe("parseFiche", () => {
  it("refuse ajoute sans slug", () => {
    const t = "---\nsource: a\nexercices:\n  - nom: X\n    statut: ajoute\n---\n";
    expect(() => parseFiche(t)).toThrow(/slug/);
  });
  it("accepte nouveau sans slug", () => {
    const t = "---\nsource: a\nexercices:\n  - nom: X\n    statut: nouveau\n---\ncorps libre";
    expect(parseFiche(t).exercices).toHaveLength(1);
  });
});

describe("renderIndex", () => {
  const rows = [
    {
      source: src({ id: "b", etat: "triee", ajoutee: "2026-12-02", genre: "page" }),
      fiche: {
        source: "b",
        exercices: [
          { nom: "N", statut: "nouveau" as const },
          { nom: "D", statut: "doublon" as const, slug: "d" },
          { nom: "A", statut: "ajoute" as const, slug: "a", image_a_faire: true },
        ],
      },
    },
    { source: src({ id: "a" }) },
  ];
  it("rend lignes et totaux", () => {
    const out = renderIndex(rows);
    expect(out).toContain("| [[b/source]] | page | triée | 3 | 1 | 1 | 1 | 1 |");
    expect(out).toContain("| [[a/source]] | video | brute | — | — | — | — | — |");
    expect(out).toContain("2 sources · 1 brute · 0 lue · 1 triée · 1 ajouté · 1 image à faire");
    expect(out.indexOf("[[a/source]]")).toBeLessThan(out.indexOf("[[b/source]]"));
  });
  it("pluriel au-delà de 1", () => {
    const out = renderIndex([{ source: src({ id: "a" }) }, { source: src({ id: "b" }) }]);
    expect(out).toContain("2 sources · 2 brutes · 0 lue · 0 triée · 0 ajouté · 0 image à faire");
  });
  it("id avec | ou ] : pas de lien wiki cassé", () => {
    const out = renderIndex([], [{ id: "a|b]c", erreur: "e" }]);
    expect(out).not.toContain("[[a|b");
    expect(out).toContain("| `a\\|b]c/source` | —");
  });
  it("fiche invalide", () => {
    const out = renderIndex([{ source: src({}), ficheErreur: "oups" }]);
    expect(out).toContain("fiche invalide : oups");
  });
});
