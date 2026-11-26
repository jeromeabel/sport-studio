import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseNote } from "../domain/note";
import { checkStudio } from "../domain/studio";
import { migrateVault, parseVaultExport } from "./migrate";

const fixture: unknown = JSON.parse(readFileSync("app/test/fixtures/vault-export.json", "utf8"));

const counter = () => {
  let n = 0;
  return () => `id${String(++n).padStart(4, "0")}`;
};

const run = () => {
  const parsed = parseVaultExport(fixture);
  if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
  return migrateVault(parsed.value, { start: "2026-11-23", today: "2026-11-26", newId: counter() });
};

const note = (path: string) => {
  const file = run().find((f) => f.path === path);
  if (!file) throw new Error(`${path} absent`);
  return { ...parseNote(file.content), content: file.content };
};

describe("migrateVault", () => {
  it("produit les notes attendues", () => {
    expect(run().map((f) => f.path)).toEqual([
      "data/catalogue/pont-simple.md",
      "data/catalogue/cercles-bras.md",
      "data/seances/renfo.md",
      "data/seances/karate.md",
      "data/seances/bureau.md",
      "data/programmes/2026-11-semaine.md",
    ]);
  });

  it("exercice : privé, dose structurée, cues dans le corps", () => {
    const { data, body } = note("data/catalogue/pont-simple.md");
    expect(data).toEqual({
      name: "Pont simple",
      type: "renfo",
      zones: [],
      dose: { sets: 3, reps: [8, 12], rest: 60 },
      postures: [{ image: "pont-simple.png", label: "Bas · Haut" }],
      private: true,
    });
    expect(body).toBe(
      "- Pieds à plat, largeur de hanches\n- Monter le bassin sans creuser\n\nMigré du vault le 2026-11-26.\n",
    );
  });

  it("exercice à freq : doseNote = texte rendu ; label vide → name", () => {
    const { data } = note("data/catalogue/cercles-bras.md");
    expect(data).toMatchObject({
      dose: { reps: 10, side: true },
      doseNote: "10 rép. / côté · 2 × / jour",
      postures: [{ image: "cercles-bras.png", label: "Cercles de bras" }],
    });
  });

  it("séance : id injectés, detail inchangé, dose parsée, aucun statut", () => {
    const { data, body, content } = note("data/seances/renfo.md");
    expect(data).toEqual({
      title: "Renfo",
      phases: [
        {
          title: "Échauffement",
          subtitle: "en mouvement",
          steps: [
            { id: "id0001", label: "Marche sur place", detail: "2 min", dose: { duration: 120 } },
          ],
        },
        {
          title: "Corps",
          subtitle: "repos 60 s entre séries",
          steps: [
            {
              id: "id0002",
              slug: "pont-simple",
              label: "Pont",
              detail: "au sol · 3 × 10",
              dose: { sets: 3, reps: 10, rest: 60 },
            },
            {
              id: "id0003",
              slug: "cercles-bras",
              label: "Cercles",
              detail: "10 rép.",
              dose: { reps: 10 },
              days: ["lun"],
            },
          ],
        },
      ],
    });
    expect(content).not.toContain("status");
    expect(body).toBe("matin · 20 min\n\nSéance courte, garder une répétition en réserve.\n");
  });

  it("séance du jour Bureau → quick: true", () => {
    expect(note("data/seances/bureau.md").data).toMatchObject({ title: "Bureau", quick: true });
    expect(note("data/seances/renfo.md").data).not.toHaveProperty("quick");
  });

  it("programme : un bloc de 4 semaines, jours avec éléments, règles dans l'ordre", () => {
    const { data } = note("data/programmes/2026-11-semaine.md");
    expect(data).toEqual({
      name: "Semaine type",
      start: "2026-11-23",
      weeks: 4,
      goal: "",
      rules: [
        { title: "Faire", items: ["Bouger un peu chaque jour.", "S'hydrater."] },
        { title: "Ne pas faire", items: ["Sauter l'échauffement."] },
      ],
      blocks: [
        {
          weeks: 4,
          days: {
            lun: { note: "Renfo · 20 min", items: [{ seance: "renfo", main: true }] },
            mar: {
              note: "Mobilité · Karaté",
              items: [{ seance: "karate" }, { activity: "karate", label: "Karaté", main: true }],
            },
          },
        },
      ],
    });
  });

  it("les notes produites passent checkStudio sans erreur", () => {
    const notes = run().map((f) => ({ path: f.path, text: f.content }));
    const images = new Set(["data/catalogue/pont-simple.png", "data/catalogue/cercles-bras.png"]);
    expect(checkStudio({ notes, images }).errors).toEqual([]);
  });

  it("export invalide (exo sans slug) → erreur claire", () => {
    const broken = structuredClone(fixture) as { exos: Record<string, unknown>[] };
    delete broken.exos[0]!.slug;
    const parsed = parseVaultExport(broken);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok)
      expect(parsed.errors).toEqual([expect.stringMatching(/^export du vault : exos\.0\.slug : /)]);
  });
});

describe("pnpm migrate", () => {
  let dir = "";
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("refuse si data/seances contient déjà une note : code 1, rien écrit", () => {
    dir = mkdtempSync(join(tmpdir(), "migrate-"));
    mkdirSync(join(dir, "data", "seances"), { recursive: true });
    writeFileSync(join(dir, "data", "seances", "x.md"), "existant\n");
    const tsx = resolve("node_modules/.bin/tsx");
    const cli = resolve("app/cli/migrate.ts");
    let status = 0;
    let stderr = "";
    try {
      execFileSync(tsx, [cli, join(dir, "inexistant")], { cwd: dir, stdio: "pipe" });
    } catch (e) {
      const err = e as { status: number; stderr: Buffer };
      status = err.status;
      stderr = err.stderr.toString();
    }
    expect(status).toBe(1);
    expect(stderr).toContain("data/seances/x.md");
    expect(readFileSync(join(dir, "data", "seances", "x.md"), "utf8")).toBe("existant\n");
    expect(readdirSync(join(dir, "data"), { recursive: true }).sort()).toEqual([
      "seances",
      "seances/x.md",
    ]);
  });
});
