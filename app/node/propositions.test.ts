import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkStudio } from "../domain/studio.ts";
import { entryToNote } from "../domain/journal-note.ts";
import { loadStudioFiles } from "./load.ts";
import {
  coachCheckLines,
  loadJournalIndex,
  loadObjectifs,
  loadPropositions,
  loadSavoirErrors,
} from "./propositions.ts";

const FIXTURES = "app/test/fixtures/studio";
let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "propositions-"));
  await cp(FIXTURES, root, { recursive: true });
});
afterEach(() => rm(root, { recursive: true, force: true }));

const studioOf = async () => checkStudio(await loadStudioFiles(root)).studio;

describe("loadPropositions", () => {
  it("dossier absent : []", async () => {
    await rm(join(root, "data/propositions"), { recursive: true });
    expect(await loadPropositions(root, await studioOf())).toEqual([]);
  });

  it("notes triées par nom, fichier non .md ignoré, fixtures valides", async () => {
    await writeFile(join(root, "data/propositions/notes.txt"), "x");
    const notes = await loadPropositions(root, await studioOf());
    expect(notes.map((n) => n.path)).toEqual([
      "data/propositions/2026-12-07-mobilite.md",
      "data/propositions/2026-12-07-point.md",
    ]);
    expect(notes.flatMap((n) => n.errors)).toEqual([]);
    expect(notes.map((n) => n.proposition?.kind)).toEqual(["seance", "point"]);
  });
});

describe("loadJournalIndex", () => {
  it("ignore une note illisible, indexe séance et activité", async () => {
    const dir = join(root, "data/journal");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "casse.md"), "pas de frontmatter");
    await writeFile(
      join(dir, "a.md"),
      entryToNote({
        kind: "seance",
        id: "s1",
        date: "2026-12-01",
        startedAt: "2026-12-01T08:00:00Z",
        seance: "renfo-base",
        durationSec: 600,
        pain: 1,
        note: "",
        steps: [],
      }),
    );
    await writeFile(
      join(dir, "b.md"),
      entryToNote({
        kind: "activity",
        id: "a1",
        date: "2026-12-02",
        activity: "marche",
        label: "Marche",
      }),
    );
    expect(await loadJournalIndex(root)).toEqual([
      { id: "s1", date: "2026-12-01", seance: "renfo-base", label: "" },
      { id: "a1", date: "2026-12-02", seance: null, label: "Marche" },
    ]);
  });
});

describe("loadSavoirErrors", () => {
  it("fixture valide : aucune erreur", async () => {
    expect(await loadSavoirErrors(root)).toEqual([]);
  });

  it("note sans source : une ligne préfixée du chemin", async () => {
    await writeFile(
      join(root, "data/savoir/sport/x.md"),
      "---\norigine: web\ndate: 2026-11-20\nconfiance: haute\n---\ntexte\n",
    );
    const errors = await loadSavoirErrors(root);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^data\/savoir\/sport\/x\.md : source : /);
  });
});

describe("coachCheckLines", () => {
  it("fixtures valides : aucune erreur", async () => {
    const r = await coachCheckLines(root, []);
    expect(r.errorCount).toBe(0);
    expect(r.lines).toContain("ok  data/propositions/2026-12-07-point.md");
  });

  it("conseil invalide ou à ancre inconnue : erreur comptée", async () => {
    await writeFile(
      join(root, "data/conseils/casse.md"),
      "---\ntext: Ok\nsource: moi\nanchor: { exercice: inconnu }\ndate: 2026-12-01\n---\n",
    );
    const r = await coachCheckLines(root, []);
    expect(r.errorCount).toBeGreaterThan(0);
    expect(r.lines.some((l) => l.includes("data/conseils/casse.md"))).toBe(true);
  });

  it("avertissement de prudence affiché sans compter comme erreur", async () => {
    const path = join(root, "data/seances/renfo-base.md");
    const text = await readFile(path, "utf8");
    await writeFile(path, text.replace("label: Planche }", "label: Planche, status: caution }"));
    await writeFile(
      join(root, "data/conseils/prudence.md"),
      "---\ntext: Doser\nsource: coach\nanchor: { exercice: planche }\ndate: 2026-12-01\n---\n",
    );
    const r = await coachCheckLines(root, []);
    expect(r.errorCount).toBe(0);
    expect(r.lines.some((l) => l.includes("voir avec le soignant"))).toBe(true);
  });
});

describe("objectifs du profil", () => {
  it("fichier absent : aucune ligne d'objectifs", async () => {
    expect(await loadObjectifs(root)).toEqual({ objectifs: null, errors: [] });
    const { lines } = await coachCheckLines(root, []);
    expect(lines.some((l) => l.includes("objectifs.md"))).toBe(false);
  });

  it("fichier invalide : une ligne d'erreur comptée", async () => {
    await mkdir(join(root, "data/profil"), { recursive: true });
    await writeFile(
      join(root, "data/profil/objectifs.md"),
      "---\nobjectifs:\n  - id: souplesse-hanches\n    texte: x\n    rang: autre\n---\n",
    );
    const { lines, errorCount } = await coachCheckLines(root, []);
    expect(lines.filter((l) => l.includes("data/profil/objectifs.md"))).toHaveLength(1);
    expect(errorCount).toBeGreaterThanOrEqual(1);
  });
});
