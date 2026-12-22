import { unzipSync } from "fflate";
import { access, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({ accessError: null as Error | null }));
vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...real,
    access: (...args: Parameters<typeof real.access>) =>
      hooks.accessError ? Promise.reject(hooks.accessError) : real.access(...args),
  };
});

import { compileToDisk } from "./compile-disk.ts";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "compile-disk-"));
});
afterEach(async () => {
  hooks.accessError = null;
  await rm(root, { recursive: true, force: true });
});

describe("compileToDisk", () => {
  it("une erreur disque autre que ENOENT remonte telle quelle", async () => {
    hooks.accessError = Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" });
    await expect(compileToDisk(root, new Date())).rejects.toThrow(/EACCES/);
  });

  it("une note non conforme : refus, aucun bundle écrit", async () => {
    await cp("app/test/fixtures/studio", root, { recursive: true });
    const note = join(root, "catalogue", "planche.md");
    await writeFile(note, (await readFile(note, "utf8")).replace(/^- Geste : .*\n/m, ""));
    const r = await compileToDisk(root, new Date("2026-11-26T10:00:00Z"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toContain("planche : consignes : « Geste » absent");
    await expect(access(join(root, "data", "build", "bundle.zip"))).rejects.toThrow(/ENOENT/);
  });

  it("un libellé de séance non conforme : refus", async () => {
    await cp("app/test/fixtures/studio", root, { recursive: true });
    const note = join(root, "data", "seances", "renfo-base.md");
    const raw = await readFile(note, "utf8");
    await writeFile(note, raw.replace("label: Pont fessier", "label: Planche"));
    const r = await compileToDisk(root, new Date("2026-11-26T10:00:00Z"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join()).toContain("même libellé « Planche »");
  });

  it("rien du profil ni des modèles dans le bundle", async () => {
    await cp("app/test/fixtures/studio", root, { recursive: true });
    const canary = "canari-profil-7f3a";
    await mkdir(join(root, "data/profil"), { recursive: true });
    await mkdir(join(root, "data/modeles"), { recursive: true });
    await writeFile(
      join(root, "data/profil/materiel.md"),
      `---\ninterieur: [mur, chaise, support-bas]\n---\n${canary}\n`,
    );
    await writeFile(join(root, "data/profil/contexte.md"), `# Contexte\n\n${canary}\n`);
    await writeFile(join(root, "data/profil/avis-soignants.md"), `# Avis\n\n${canary}\n`);
    await writeFile(join(root, "data/modeles/essai.md"), `---\ntitle: ${canary}\n---\n`);
    const r = await compileToDisk(root, new Date("2026-11-26T10:00:00Z"));
    expect(r).toMatchObject({ ok: true });
    const entries = unzipSync(await readFile(join(root, "data/build/bundle.zip")));
    for (const [name, bytes] of Object.entries(entries)) {
      expect(name).not.toMatch(/profil|modele/);
      expect(Buffer.from(bytes).toString("utf8"), name).not.toContain(canary);
    }
  });

  it("rend les avertissements", async () => {
    await cp("app/test/fixtures/studio", root, { recursive: true });
    const r = await compileToDisk(root, new Date("2026-11-26T10:00:00Z"));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.warnings).toContain("data/seances/renfo-base.md : pas de « type » (icône absente)");
    }
  });

  it("exercice infaisable avec le matériel du profil : avertissement, `needs` hors du bundle", async () => {
    await cp("app/test/fixtures/studio", root, { recursive: true });
    const note = join(root, "catalogue", "planche.md");
    const raw = await readFile(note, "utf8");
    await writeFile(note, raw.replace("---\n", "---\nneeds: [porte]\n"));
    const seance = join(root, "data", "seances", "renfo-base.md");
    expect(await readFile(seance, "utf8")).toContain("slug: planche");
    await writeFile(
      join(root, "data", "profil", "materiel.md"),
      "---\ninterieur: [matelas]\n---\n",
    );
    const r = await compileToDisk(root, new Date("2026-11-26T10:00:00Z"));
    expect(r.ok && r.warnings.join()).toContain("demande porte");
    const zip = unzipSync(new Uint8Array(await readFile(join(root, "data/build/bundle.zip"))));
    expect(new TextDecoder().decode(zip["exos.json"])).not.toContain("needs");
  });
});
