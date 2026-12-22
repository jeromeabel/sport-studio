import { describe, expect, it } from "vitest";
import type { Studio } from "../../domain/studio";
import { refChoices, refLink, type RefContext } from "./refs";

const ctx: RefContext = {
  root: "/s",
  studio: {
    exercises: [
      { slug: "planche", name: "Planche" },
      { slug: "pont", name: "Pont" },
    ],
    seances: [{ slug: "dos", title: "Dos" }],
  } as unknown as Studio,
  cibles: {
    sources: [
      { id: "page", titre: "Le gainage", url: "https://www.exemple.org/g", exercices: ["planche"] },
      { id: "affiche", titre: "Affiche ponts", exercices: ["planche", "pont"] },
    ],
    savoir: [{ note: "sport/roue", titre: "Roue" }],
  },
};

describe("refLink", () => {
  it("web : le site, sans www", () => {
    expect(refLink({ titre: "A", url: "https://www.exemple.org/g" }, ctx)).toMatchObject({
      sub: "exemple.org",
      href: "https://www.exemple.org/g",
      missing: false,
    });
  });
  it("interne : écran du studio, page de la source, ou note Obsidian", () => {
    expect(refLink({ titre: "A", vers: "exercice:pont" }, ctx).exercise).toBe("pont");
    expect(refLink({ titre: "A", vers: "seance:dos" }, ctx).to).toBeTruthy();
    expect(refLink({ titre: "A", vers: "source:page" }, ctx).href).toBe(
      "https://www.exemple.org/g",
    );
    expect(refLink({ titre: "A", vers: "source:affiche" }, ctx).href).toBe(
      "obsidian://open?path=%2Fs%2Fdata%2Fsources%2Faffiche%2Fsource.md",
    );
    expect(refLink({ titre: "A", vers: "savoir:sport/roue" }, ctx).href).toMatch(/^obsidian:/);
  });
  it.each(["exercice:x", "seance:x", "source:x", "savoir:sport/x"])("%s : introuvable", (vers) => {
    const l = refLink({ titre: "A", vers }, ctx);
    expect(l.missing).toBe(true);
    expect(l.sub).toMatch(/introuvable$/);
    expect(l.href ?? l.to).toBeUndefined();
  });
});

describe("refChoices", () => {
  const titles = (q: string, o: Partial<Parameters<typeof refChoices>[2]> = {}) =>
    refChoices(q, ctx, { refs: [], ...o }).map((c) => c.ref.titre);
  it("champ vide : les sources lues pour cet exercice", () => {
    expect(titles("", { self: "exercice:planche" })).toEqual(["Le gainage", "Affiche ponts"]);
    expect(titles("", { self: "seance:dos" })).toEqual([]);
  });
  it("cherche partout, sans la note elle-même ni un lien déjà là", () => {
    expect(titles("pont")).toEqual(["Affiche ponts", "Pont"]);
    expect(titles("pont", { self: "exercice:pont" })).toEqual(["Affiche ponts"]);
    expect(titles("pont", { refs: [{ titre: "x", vers: "source:affiche" }] })).toEqual(["Pont"]);
  });
  it("note publique : liens web seulement", () => {
    expect(titles("", { self: "exercice:planche", webOnly: true })).toEqual(["Le gainage"]);
  });
  it("source avec adresse : lien web, qui part au téléphone", () => {
    expect(refChoices("gainage", ctx, { refs: [] })[0]!.ref).toEqual({
      titre: "Le gainage",
      url: "https://www.exemple.org/g",
    });
  });
});
