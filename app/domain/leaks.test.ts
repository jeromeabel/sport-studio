import { describe, expect, test } from "vitest";
import { findLeaks, findOrphanImages } from "./leaks.ts";
import { serializeNote } from "./note.ts";

const base = {
  name: "Planche",
  type: "renfo",
  zones: [],
  private: false,
  postures: [{ image: "planche.png", label: "Tenue" }],
};
const note = (extra: object = {}) => serializeNote({ ...base, ...extra }, "- Coudes\n");

describe("findLeaks", () => {
  test("note publique propre → rien", () => {
    expect(findLeaks([{ path: "catalogue/planche.md", content: note() }])).toEqual([]);
  });

  test("chemin sous data/ → refus", () => {
    const r = findLeaks([{ path: "data/seances/x.md", content: "" }]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(/data\//);
  });

  test("chemin sous .specs/ → refus", () => {
    expect(findLeaks([{ path: ".specs/a.md", content: "" }])[0]).toMatch(/\.specs\//);
  });

  test("private: true dans catalogue/ → refus", () => {
    const r = findLeaks([{ path: "catalogue/planche.md", content: note({ private: true }) }]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(/data\/catalogue/);
  });

  test("champ perso (status) dans catalogue/ → refus", () => {
    const r = findLeaks([{ path: "catalogue/planche.md", content: note({ status: "paused" }) }]);
    expect(r.length).toBeGreaterThan(0);
    expect(r[0]).toMatch(/catalogue\/planche\.md/);
  });

  test("champ conseil dans catalogue/ → refus", () => {
    const r = findLeaks([{ path: "catalogue/x.md", content: note({ conseil: "à garder" }) }]);
    expect(r.length).toBeGreaterThan(0);
  });

  test("référence web → rien ; référence interne → refus", () => {
    const at = (refs: object[]) =>
      findLeaks([{ path: "catalogue/planche.md", content: note({ refs }) }]);
    const web = { titre: "Page", url: "https://exemple.org/planche" };
    expect(at([web])).toEqual([]);
    const r = at([web, { titre: "Ma source", vers: "source:ma-source" }]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(/Ma source.*interne/);
  });

  test("bundle.zip → refus", () => {
    expect(findLeaks([{ path: "bundle.zip", content: "" }])[0]).toMatch(/zip/);
  });

  test("note illisible dans un sous-dossier de catalogue/ → refus", () => {
    expect(findLeaks([{ path: "catalogue/a/b.md", content: "pas de frontmatter" }])).toHaveLength(
      1,
    );
  });

  test("fichiers non markdown dans catalogue/ → rien", () => {
    expect(
      findLeaks([
        { path: "catalogue/planche.png", content: "" },
        { path: "catalogue/.gitkeep", content: "" },
      ]),
    ).toEqual([]);
  });
});

describe("findLeaks : casse", () => {
  test.each(["Data/x.md", ".SPECS/a.md", "bundle.ZIP"])("%s → refus", (path) => {
    expect(findLeaks([{ path, content: "" }])).toHaveLength(1);
  });

  test("Catalogue/ avec private: true → refus", () => {
    expect(findLeaks([{ path: "Catalogue/p.MD", content: note({ private: true }) }])).toHaveLength(
      1,
    );
  });
});

describe("findLeaks : chemins d'image", () => {
  test.each(["../data/catalogue/x.png", "sub/../../data/x.png", "../x.png"])(
    "posture %s sortant de catalogue/ → refus",
    (image) => {
      const content = note({ postures: [{ image, label: "Tenue" }] });
      const r = findLeaks([{ path: "catalogue/planche.md", content }]);
      expect(r).toHaveLength(1);
      expect(r[0]).toMatch(/^catalogue\/planche\.md : /);
    },
  );

  test("posture absolue /etc/x.png → traitée comme relative, jamais hors catalogue/", () => {
    const content = note({ postures: [{ image: "/etc/x.png", label: "Tenue" }] });
    expect(findLeaks([{ path: "catalogue/planche.md", content }])).toEqual([]);
    const r = findLeaks([
      {
        path: "catalogue/planche.md",
        content: note({ postures: [{ image: "/../../x.png", label: "T" }] }),
      },
    ]);
    expect(r).toHaveLength(1);
  });

  test("posture ./a/./b/../planche.png → catalogue/a/planche.png cité", () => {
    const content = note({ postures: [{ image: "./a/./b/../planche.png", label: "Tenue" }] });
    expect(
      findOrphanImages(["catalogue/a/planche.png"], [{ path: "catalogue/planche.md", content }]),
    ).toEqual([]);
  });

  test("posture ./planche.png ou sous-dossier normalisé → accepté", () => {
    const content = note({ postures: [{ image: "./a/../planche.png", label: "Tenue" }] });
    expect(findLeaks([{ path: "catalogue/planche.md", content }])).toEqual([]);
  });

  test("citation normalisée : ./planche.png cite catalogue/planche.png", () => {
    const content = note({ postures: [{ image: "./planche.png", label: "Tenue" }] });
    expect(
      findOrphanImages(["catalogue/planche.png"], [{ path: "catalogue/planche.md", content }]),
    ).toEqual([]);
  });
});

describe("findOrphanImages", () => {
  const notes = [{ path: "catalogue/planche.md", content: note() }];

  test("PNG référencé par une posture → rien", () => {
    expect(findOrphanImages(["catalogue/planche.png"], notes)).toEqual([]);
  });

  test("PNG de catalogue/ référencé par aucune note → refus nommant le fichier", () => {
    const r = findOrphanImages(["catalogue/planche-2.png", "catalogue/planche.png"], notes);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(/^catalogue\/planche-2\.png : /);
    expect(r[0]).toMatch(/aucune posture/);
  });

  test("hors catalogue/ ou pas un PNG → ignoré", () => {
    expect(findOrphanImages(["docs/x.png", "catalogue/.gitkeep", "app/a.ts"], notes)).toEqual([]);
  });

  test("note illisible → ses images ne comptent pas", () => {
    const bad = [{ path: "catalogue/planche.md", content: "---\nname: [\n---\n" }];
    expect(findOrphanImages(["catalogue/planche.png"], bad)).toHaveLength(1);
  });
});
