import { cp, mkdir, mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { StudioFiles } from "../domain/studio.ts";
import { loadStudioFiles } from "./load.ts";
import { checkFuture, notePath, readState, sha256 } from "./studio-state.ts";

const FIXTURES = "app/test/fixtures/studio";
let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "studio-state-"));
  await cp(FIXTURES, root, { recursive: true });
});
afterEach(() => rm(root, { recursive: true, force: true }));

const withChange = `---
name: Automne
start: 2026-11-30
weeks: 4
goal: Régularité
blocks:
  - weeks: 2
    days:
      lun: { items: [{ seance: renfo-base, main: true }] }
  - weeks: 2
    days:
      lun: { items: [{ seance: renfo-base, main: true }] }
    changes:
      - { seance: renfo-base, step: planche-1, dose: { sets: 4 } }
---
`;

const files = async (programme?: string): Promise<StudioFiles> => {
  if (programme) await writeFile(join(root, "data/programmes/automne.md"), programme);
  return loadStudioFiles(root);
};

describe("notePath", () => {
  it("rend le chemin selon le type", () => {
    expect(notePath("exercise", "a")).toBe("catalogue/a.md");
    expect(notePath("exercise", "a", true)).toBe("data/catalogue/a.md");
    expect(notePath("seance", "s")).toBe("data/seances/s.md");
    expect(notePath("conseil", "c")).toBe("data/conseils/c.md");
    expect(notePath("programme", "p")).toBe("data/programmes/p.md");
  });
});

describe("readState", () => {
  it("classe une réponse modifiée à part dans les changements du bundle", async () => {
    await mkdir(join(root, "data/build"), { recursive: true });
    await mkdir(join(root, "data/reponses"), { recursive: true });
    const old = new Date(Date.now() - 60_000);
    await writeFile(join(root, "data/build/bundle.zip"), "x");
    await utimes(join(root, "data/build/bundle.zip"), old, old);
    await writeFile(
      join(root, "data/reponses/2026-01-06-note.md"),
      "---\ndate: 2026-01-06\nentry: e1\nnote: Genou raide\n---\nMerci.\n",
    );
    const state = await readState(root);
    const c = state.bundle?.changed.find((x) => x.path === "data/reponses/2026-01-06-note.md");
    expect(c?.kind).toBe("reponse");
  });

  it("rend les versions et l'indicateur de commentaires de chaque note", async () => {
    const state = await readState(root);
    const f = await loadStudioFiles(root);
    expect(Object.keys(state.versions).sort()).toEqual(
      [...f.notes.map((n) => n.path), ...state.propositions.map((p) => p.path)].sort(),
    );
    expect(state.propositions).toHaveLength(2);
    const seance = f.notes.find((n) => n.path === "data/seances/renfo-base.md")!;
    expect(state.versions["data/seances/renfo-base.md"]).toBe(sha256(seance.text));
    expect(state.comments["data/seances/renfo-base.md"]).toBe(false);
    expect(state.errors).toEqual([]);
    expect(state.invalid).toEqual([]);
    expect(state.studio.exercises).toHaveLength(3);
  });

  it("rend la racine en chemin absolu (lien obsidian://)", async () => {
    const state = await readState(relative(process.cwd(), root));
    expect(state.root).toBe(root);
  });

  it("note YAML cassée : dans invalid, absente de studio", async () => {
    await writeFile(join(root, "data/seances/cassee.md"), "---\ntitle: [oups\n---\n");
    const state = await readState(root);
    expect(state.studio.seances.map((s) => s.slug)).toEqual(["renfo-base"]);
    expect(state.invalid).toHaveLength(1);
    expect(state.invalid[0]!.path).toBe("data/seances/cassee.md");
    expect(state.invalid[0]!.text).toContain("oups");
    expect(state.invalid[0]!.errors[0]).toContain("data/seances/cassee.md");
    expect(state.versions["data/seances/cassee.md"]).toBeDefined();
    expect(state.errors.some((e) => e.includes("cassee.md"))).toBe(true);
  });

  it("exercice en double : le second est dans invalid avec ses erreurs", async () => {
    const pub = await readFile(join(root, "catalogue/planche.md"), "utf8");
    await writeFile(
      join(root, "data/catalogue/planche.md"),
      pub.replace(/^---\n/, "---\nprivate: true\n"),
    );
    await writeFile(join(root, "data/catalogue/planche.png"), "x");
    const state = await readState(root);
    expect(state.invalid.map((i) => i.path)).toEqual(["data/catalogue/planche.md"]);
    expect(state.invalid[0]!.errors.length).toBeGreaterThan(0);
    expect(state.studio.exercises.filter((e) => e.slug === "planche")).toHaveLength(1);
  });

  it("inclut les erreurs de résolution des programmes", async () => {
    await writeFile(
      join(root, "data/programmes/automne.md"),
      withChange.replace("step: planche-1", "step: absent-9"),
    );
    const state = await readState(root);
    expect(state.errors.some((e) => e.includes("absent-9"))).toBe(true);
  });
});

describe("checkFuture", () => {
  it("retirer une étape visée par un change : une nouvelle erreur", async () => {
    const f = await files(withChange);
    const seance = f.notes.find((n) => n.path === "data/seances/renfo-base.md")!;
    const text = seance.text.replace(
      "      - { id: planche-1, slug: planche, label: Planche }\n",
      "",
    );
    expect(text).not.toBe(seance.text);
    const errs = checkFuture(f, [{ path: seance.path, text }]);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain("planche-1");
  });

  it("erreur préexistante dans une autre note : non rendue", async () => {
    await writeFile(join(root, "data/seances/cassee.md"), "---\ntitle: [oups\n---\n");
    const f = await files();
    const seance = f.notes.find((n) => n.path === "data/seances/renfo-base.md")!;
    const errs = checkFuture(f, [{ path: seance.path, text: seance.text + "Plus.\n" }]);
    expect(errs).toEqual([]);
  });

  it("supprimer une séance placée dans un programme : erreur", async () => {
    const f = await files();
    const errs = checkFuture(f, [{ path: "data/seances/renfo-base.md", text: null }]);
    expect(errs.some((e) => e.includes("renfo-base") && e.includes("introuvable"))).toBe(true);
  });

  it("supprimer un exercice utilisé : erreur", async () => {
    const f = await files();
    const errs = checkFuture(f, [{ path: "catalogue/planche.md", text: null }], {
      remove: ["catalogue/planche.png"],
    });
    expect(errs.some((e) => e.includes("planche") && e.includes("introuvable"))).toBe(true);
  });

  it("images ajoutées prises en compte, et l'entrée n'est pas modifiée", async () => {
    const f = await files();
    const before = f.notes.length;
    const errs = checkFuture(f, [], { remove: ["catalogue/planche.png"] });
    expect(errs.some((e) => e.includes("planche.png"))).toBe(true);
    expect(checkFuture(f, [], { add: ["catalogue/extra.png"] })).toEqual([]);
    expect(f.notes).toHaveLength(before);
    expect(f.images.has("catalogue/planche.png")).toBe(true);
  });

  it("création d'une note", async () => {
    const f = await files();
    const errs = checkFuture(f, [{ path: "data/seances/neuve.md", text: "---\ntitle: [x\n---\n" }]);
    expect(errs.length).toBeGreaterThan(0);
  });
});

describe("readState warnings", () => {
  it("vide sans étape en prudence", async () => {
    expect((await readState(root)).warnings).toEqual([]);
  });

  it("ligne de prudence pour un conseil coach sur une étape caution", async () => {
    const path = join(root, "data/seances/renfo-base.md");
    const text = await readFile(path, "utf8");
    await writeFile(path, text.replace("label: Planche }", "label: Planche, status: caution }"));
    await writeFile(
      join(root, "data/conseils/prudence.md"),
      "---\ntext: Doser\nsource: coach\nanchor: { exercice: planche }\ndate: 2026-12-01\n---\n",
    );
    const { warnings } = await readState(root);
    expect(warnings).toEqual([
      "data/conseils/prudence.md : exercice « planche » en prudence dans renfo-base — voir avec le soignant",
    ]);
  });
});

describe("readState regles", () => {
  it("fichier absent : aucune règle ; illisible ou fausse : dite", async () => {
    expect((await readState(root)).regles).toEqual({ items: [], errors: [] });
    await mkdir(join(root, "data/profil"), { recursive: true });
    await writeFile(
      join(root, "data/profil/regles.md"),
      "---\nregles:\n  - { id: r-un, genre: attente, cible: velo, pourquoi: a, origine: moi }\n  - { id: r-deux, genre: attente, cible: nulle-part, pourquoi: b, origine: moi }\n---\n",
    );
    const { regles } = await readState(root);
    expect(regles.items.map((r) => r.id)).toEqual(["r-un", "r-deux"]);
    expect(regles.errors).toEqual([
      "data/profil/regles.md : règle « r-deux » : cible « nulle-part » inconnue",
    ]);
  });
});
