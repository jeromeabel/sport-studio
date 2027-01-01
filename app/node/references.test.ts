import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { excerpt, loadReferences, readReference, searchReferences } from "./references.ts";
import { handleStudio } from "./studio-api.ts";

const HASH = "a".repeat(64);
let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "references-"));
  await cp("app/test/fixtures/studio", root, { recursive: true });
  const dir = join(root, "data/sources/planche-dos");
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, "source.md"),
    `---\nid: planche-dos\ngenre: image\ntitre: ${HASH}\ncle: "sha256:${HASH}"\najoutee: 2026-12-01\netat: triee\n---\n`,
  );
  await writeFile(
    join(dir, "fiche.md"),
    `---\nsource: planche-dos\nexercices:\n  - { nom: Planche, statut: doublon, slug: planche }\n  - { nom: Nageur, statut: nouveau }\n  - { nom: Écarté, statut: refuse }\n---\nPour le **bas du dos**.\n`,
  );
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe("références", () => {
  it("nomme une image par ses exercices, sans les refusés", async () => {
    const r = await readReference(root, "source", "planche-dos");
    expect(r).toMatchObject({ titre: "Planche, Nageur", sub: "Image", exercices: ["planche"] });
    expect(r!.body).toContain("- Nageur");
    expect(r!.body).not.toContain("Écarté");
  });
  it("ne lit rien hors des dossiers prévus", async () => {
    expect(await readReference(root, "sport", "../../profil/notes")).toBeNull();
    expect(await readReference(root, "profil", "notes")).toBeNull();
    expect(await readReference(root, "sport", "absent")).toBeNull();
  });
  it("cherche sans accents, savoir avant sources, passage trouvé en extrait", async () => {
    const all = await loadReferences(root);
    expect(all.map((r) => r.id)).toEqual(["exemple", "planche-dos"]);
    expect(searchReferences(all, "REGLE")[0]).toMatchObject({
      id: "exemple",
      extrait: "Règle de fixture, inventée. [1]",
    });
    expect(searchReferences(all, "bas dos")[0]).toMatchObject({ extrait: "Pour le bas du dos." });
    expect(searchReferences(all, "natation")).toEqual([]);
    expect(searchReferences(all, "planche")[0]).not.toHaveProperty("body");
  });
  it("lit le savoir nutrition, après le sport et avant les sources", async () => {
    await mkdir(join(root, "data/savoir/nutrition"), { recursive: true });
    await writeFile(
      join(root, "data/savoir/nutrition/eau.md"),
      "---\norigine: vault\nsource: inventée\ndate: 2026-12-01\nconfiance: basse\n---\nBoire.\n",
    );
    expect((await loadReferences(root)).map((r) => `${r.kind}/${r.id}`)).toEqual([
      "sport/exemple",
      "nutrition/eau",
      "source/planche-dos",
    ]);
    expect(await readReference(root, "nutrition", "eau")).toMatchObject({ titre: "Eau" });
  });
  it("coupe un long passage autour du mot", () => {
    const text = `${"avant ".repeat(30)}hanche ${"après ".repeat(40)}`;
    const cut = excerpt(text, ["hanche"])!;
    expect(cut).toContain("hanche");
    expect(cut.length).toBeLessThan(160);
    expect(cut.startsWith("… ")).toBe(true);
  });
  it("passe par l'API locale, 404 sinon", async () => {
    const call = (method: string, url: string, json?: unknown, host = "127.0.0.1:5173") =>
      handleStudio(
        root,
        5173,
        {
          method,
          url,
          headers: { host, ...(json ? { "content-type": "application/json" } : {}) },
          remoteAddress: "127.0.0.1",
          body: json ? new TextEncoder().encode(JSON.stringify(json)) : new Uint8Array(),
        },
        () => new Date("2026-12-22T12:00:00"),
      );
    const found = await call("POST", "/api/studio/references", { query: "nageur" });
    expect((found.body as { id: string }[]).map((r) => r.id)).toEqual(["planche-dos"]);
    expect((await call("GET", "/api/studio/reference/sport/exemple")).status).toBe(200);
    expect((await call("GET", "/api/studio/reference/sport/rien")).status).toBe(404);
    expect(
      (await call("GET", "/api/studio/reference/sport/exemple", undefined, "x.test")).status,
    ).toBe(403);
  });
});
