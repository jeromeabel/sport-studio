import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PublishError, publishExercise } from "./publish.ts";

const note = (extra = "") => `---
name: Pont fessier
type: renfo
zones: [dos]
postures:
  - { image: pont.png, label: Départ }
private: true
${extra}---
- Serrer les fessiers
`;

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "publish-"));
  await mkdir(join(root, "data", "catalogue"), { recursive: true });
  await mkdir(join(root, "catalogue"), { recursive: true });
});
afterEach(() => rm(root, { recursive: true, force: true }));

const seed = async (content = note()) => {
  await writeFile(join(root, "data/catalogue/pont.md"), content);
  await writeFile(join(root, "data/catalogue/pont.png"), "png");
};

describe("publishExercise", () => {
  it("déplace la note et le PNG, private: false", async () => {
    await seed();
    await publishExercise(root, "pont");
    expect(existsSync(join(root, "data/catalogue/pont.md"))).toBe(false);
    expect(existsSync(join(root, "data/catalogue/pont.png"))).toBe(false);
    expect(await readFile(join(root, "catalogue/pont.png"), "utf8")).toBe("png");
    const out = await readFile(join(root, "catalogue/pont.md"), "utf8");
    expect(out).toContain("private: false");
    expect(out).not.toContain("private: true");
    expect(out).toContain("- Serrer les fessiers");
  });

  it("retire la ligne de provenance de la migration et la ligne vide qu'elle laisse", async () => {
    await seed(
      note().replace(
        "- Serrer les fessiers\n",
        "- Serrer les fessiers\n\nMigré du vault le 2026-11-26.\n\nNotes.\n",
      ),
    );
    const r = await publishExercise(root, "pont");
    const out = await readFile(join(root, "catalogue/pont.md"), "utf8");
    expect(out).not.toContain("Migré du vault");
    expect(out).toContain("- Serrer les fessiers\n\nNotes.");
    expect(r.body).not.toContain("Migré");
  });

  it("retire la ligne de provenance en fin de corps", async () => {
    await seed(
      note().replace(
        "- Serrer les fessiers\n",
        "- Serrer les fessiers\n\nMigré du vault le 2026-11-26.\n",
      ),
    );
    await publishExercise(root, "pont");
    const out = await readFile(join(root, "catalogue/pont.md"), "utf8");
    expect(out).not.toContain("Migré du vault");
    expect(out.endsWith("- Serrer les fessiers\n")).toBe(true);
  });

  it("refuse un slug déjà public, rien ne bouge", async () => {
    await seed();
    await writeFile(join(root, "catalogue/pont.md"), "déjà là");
    await expect(publishExercise(root, "pont")).rejects.toThrow(/catalogue\/pont\.md/);
    expect(existsSync(join(root, "data/catalogue/pont.md"))).toBe(true);
    expect(await readFile(join(root, "catalogue/pont.md"), "utf8")).toBe("déjà là");
  });

  it("refuse une note à clé inconnue, rien ne bouge", async () => {
    await seed(note("inconnue: 1\n"));
    await expect(publishExercise(root, "pont")).rejects.toThrow();
    expect(existsSync(join(root, "data/catalogue/pont.md"))).toBe(true);
    expect(existsSync(join(root, "catalogue/pont.md"))).toBe(false);
    expect(existsSync(join(root, "catalogue/pont.png"))).toBe(false);
  });

  it("refuse si un PNG manque, rien ne bouge", async () => {
    await seed();
    await rm(join(root, "data/catalogue/pont.png"));
    await expect(publishExercise(root, "pont")).rejects.toThrow(/pont\.png/);
    expect(existsSync(join(root, "data/catalogue/pont.md"))).toBe(true);
    expect(existsSync(join(root, "catalogue/pont.md"))).toBe(false);
  });

  it("crée catalogue/ s'il n'existe pas", async () => {
    await seed();
    await rm(join(root, "catalogue"), { recursive: true });
    await publishExercise(root, "pont");
    expect(existsSync(join(root, "catalogue/pont.md"))).toBe(true);
    expect(existsSync(join(root, "catalogue/pont.png"))).toBe(true);
  });

  it("refuse un slug invalide", async () => {
    await seed();
    await expect(publishExercise(root, "../pont")).rejects.toThrow(/slug invalide/);
    expect(existsSync(join(root, "data/catalogue/pont.md"))).toBe(true);
  });

  it("refuse si le PNG existe déjà en public, rien ne bouge", async () => {
    await seed();
    await writeFile(join(root, "catalogue/pont.png"), "autre");
    await expect(publishExercise(root, "pont")).rejects.toThrow(/catalogue\/pont\.png/);
    expect(existsSync(join(root, "data/catalogue/pont.md"))).toBe(true);
    expect(existsSync(join(root, "data/catalogue/pont.png"))).toBe(true);
    expect(existsSync(join(root, "catalogue/pont.md"))).toBe(false);
    expect(await readFile(join(root, "catalogue/pont.png"), "utf8")).toBe("autre");
  });

  it("erreurs typées : slug inconnu 404, cible existante 409, PNG introuvable 422", async () => {
    const status = (p: Promise<unknown>) =>
      p.then(
        () => 0,
        (e) => (e instanceof PublishError ? e.status : -1),
      );
    expect(await status(publishExercise(root, "absent"))).toBe(404);
    await seed();
    await writeFile(join(root, "catalogue/pont.md"), "déjà là");
    expect(await status(publishExercise(root, "pont"))).toBe(409);
    await rm(join(root, "catalogue/pont.md"));
    await rm(join(root, "data/catalogue/pont.png"));
    expect(await status(publishExercise(root, "pont"))).toBe(422);
  });
});
