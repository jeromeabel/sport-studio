import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkStudio } from "../domain/studio.ts";
import { entryToNote } from "../domain/journal-note.ts";
import { releveEntry, RepereFrontmatter } from "../domain/reperes.ts";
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

describe("loadJournalIndex, notes", () => {
  it("indexe une note du jour, ignore une entrée effacée", async () => {
    const dir = join(root, "data/journal");
    await mkdir(dir, { recursive: true });
    const note = { kind: "note", id: "note-2026-12-03", date: "2026-12-03", text: "ok" } as const;
    await writeFile(join(dir, "n.md"), entryToNote({ ...note, updatedAt: "2026-12-03T08:00:00Z" }));
    await writeFile(
      join(dir, "g.md"),
      entryToNote({
        ...note,
        id: "note-2026-12-04",
        date: "2026-12-04",
        text: "",
        updatedAt: "2026-12-04T08:00:00Z",
        removed: true,
      }),
    );
    expect(await loadJournalIndex(root)).toEqual([
      { id: "note-2026-12-03", date: "2026-12-03", seance: null, label: "Note du jour" },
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

  it("lit aussi data/savoir/nutrition/, sans erreur s'il manque", async () => {
    const dir = join(root, "data/savoir/nutrition");
    await rm(dir, { recursive: true, force: true });
    expect(await loadSavoirErrors(root)).toEqual([]);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "x.md"), "---\norigine: web\n---\ntexte\n");
    expect((await loadSavoirErrors(root)).join()).toMatch(/^data\/savoir\/nutrition\/x\.md : /);
  });
});

describe("coachCheckLines : réponses", () => {
  const journal = (id: string, stepId = "s1") =>
    entryToNote({
      kind: "seance",
      id,
      date: "2026-12-01",
      startedAt: "2026-12-01T08:00:00Z",
      seance: "renfo-base",
      durationSec: 60,
      pain: 0,
      note: "Genou raide",
      steps: [{ id: stepId, label: "Planche", state: "done", note: "dur" }],
    });
  const reponse = (entry: string, extra = "") =>
    `---\ndate: 2026-12-02\nentry: ${entry}\n${extra}note: Genou raide\n---\nMerci.\n`;

  beforeEach(async () => {
    await mkdir(join(root, "data/journal"), { recursive: true });
    await mkdir(join(root, "data/reponses"), { recursive: true });
    await writeFile(join(root, "data/journal/2026-12-01-e1.md"), journal("e1"));
  });

  it("bonne réponse : aucune erreur", async () => {
    await writeFile(join(root, "data/reponses/a.md"), reponse("e1", "step: s1\n"));
    expect((await coachCheckLines(root, [])).errorCount).toBe(0);
  });
  it("entrée ou étape inconnue : erreur", async () => {
    await writeFile(join(root, "data/reponses/a.md"), reponse("zz"));
    await writeFile(join(root, "data/reponses/b.md"), reponse("e1", "step: nope\n"));
    const r = await coachCheckLines(root, []);
    expect(r.errorCount).toBe(2);
    expect(r.lines.some((l) => l.includes("data/reponses/a.md") && l.includes("zz"))).toBe(true);
    expect(r.lines.some((l) => l.includes("data/reponses/b.md") && l.includes("nope"))).toBe(true);
  });
  it("note vide ou corps trop long : erreur", async () => {
    await writeFile(
      join(root, "data/reponses/a.md"),
      "---\ndate: 2026-12-02\nentry: e1\nnote: ' '\n---\nx\n",
    );
    await writeFile(
      join(root, "data/reponses/b.md"),
      reponse("e1", "step: s1\n").replace("Merci.", "a".repeat(401)),
    );
    expect((await coachCheckLines(root, [])).errorCount).toBe(2);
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

describe("séance de bilan", () => {
  it("test inconnu dans une séance : erreur comptée", async () => {
    await writeFile(
      join(root, "data/seances/bilan.md"),
      "---\ntitle: Bilan\nphases:\n  - title: Tout\n    steps:\n      - { id: echauf-1, label: Marche }\n      - { id: test-1, repere: nope, label: Test }\n---\n",
    );
    const { lines, errorCount } = await coachCheckLines(root, []);
    expect(lines.some((l) => l.startsWith("data/seances/bilan.md") && l.includes("nope"))).toBe(
      true,
    );
    expect(errorCount).toBeGreaterThanOrEqual(1);
  });
});

describe("repères", () => {
  it("objectif inconnu ou note invalide : erreurs comptées", async () => {
    await mkdir(join(root, "data/reperes"), { recursive: true });
    await writeFile(
      join(root, "data/reperes/pompes.md"),
      "---\nlabel: Pompes\nkind: nombre\npaliers: [5]\nobjectifs: [force]\n---\n",
    );
    await writeFile(join(root, "data/reperes/abime.md"), "---\nlabel: x\nkind: zut\n---\n");
    const { lines, errorCount } = await coachCheckLines(root, []);
    expect(lines).toContain(
      "data/reperes/pompes.md : objectif « force » absent de data/profil/objectifs.md",
    );
    expect(lines.some((l) => l.startsWith("data/reperes/abime.md"))).toBe(true);
    expect(errorCount).toBeGreaterThanOrEqual(2);
  });
});

describe("objectifs du profil", () => {
  it("fichier absent : aucune ligne d'objectifs", async () => {
    expect(await loadObjectifs(root)).toEqual({ objectifs: null, state: null, errors: [] });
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
    expect((await loadObjectifs(root)).state).toBe("invalides");
  });

  it("illisible (dossier) : une ligne d'erreur, pas d'exception", async () => {
    await mkdir(join(root, "data/profil/objectifs.md"), { recursive: true });
    expect(await loadObjectifs(root)).toEqual({
      objectifs: null,
      state: "invalides",
      errors: ["data/profil/objectifs.md : illisible (EISDIR)"],
    });
    const { lines } = await coachCheckLines(root, []);
    expect(lines).toContain("data/profil/objectifs.md : illisible (EISDIR)");
  });
});

describe("règles du profil", () => {
  const write = async (text: string) => {
    await mkdir(join(root, "data/profil"), { recursive: true });
    await writeFile(join(root, "data/profil/regles.md"), text);
  };
  const note = (cible: string, genre = "attente") =>
    `---\nregles:\n  - { id: r-un, genre: ${genre}, cible: ${cible}, pourquoi: texte privé, origine: moi }\n---\n`;

  it("absentes ou justes : aucune ligne", async () => {
    const before = await coachCheckLines(root, []);
    await write(note("velo"));
    expect(await coachCheckLines(root, [])).toEqual(before);
  });

  it("invalide ou cible inconnue : une erreur chacune, sans le texte", async () => {
    const before = await coachCheckLines(root, []);
    for (const text of [note("velo", "autre"), note("nulle-part")]) {
      await write(text);
      const { lines, errorCount } = await coachCheckLines(root, []);
      expect(errorCount).toBe(before.errorCount + 1);
      expect(lines.join()).toContain("data/profil/regles.md : règle « r-un » : ");
      expect(lines.join()).not.toContain("texte privé");
    }
  });
});

describe("proposition de programme", () => {
  const PROG = [
    "---",
    "kind: programme",
    "date: 2026-12-03",
    "status: open",
    "summary: Programme d'essai",
    "programme: hiver",
    "complet:",
    "  name: Hiver",
    "  start: 2099-01-05",
    "  weeks: 2",
    "  goal: Souplesse",
    "  blocks:",
    "    - weeks: 2",
    "      days:",
    "        lun: { items: [{ seance: renfo-base, main: true }] }",
    "        mer: { items: [{ activity: velo, label: Vélo, main: true }] }",
    "repartition:",
    "  - { objectif: souplesse-hanches, ou: [renfo-base] }",
    "  - { objectif: entretien-cardio, ou: [velo] }",
    "---",
    "",
  ].join("\n");
  const OBJECTIFS = [
    "---",
    "objectifs:",
    "  - { id: souplesse-hanches, texte: Souplesse des hanches, rang: prioritaire }",
    "  - { id: entretien-cardio, texte: Entretien cardio, rang: general }",
    "---",
    "",
  ].join("\n");
  const path = "data/propositions/2026-12-03-programme.md";

  beforeEach(() => writeFile(join(root, path), PROG));

  it("conforme : ligne ok", async () => {
    await mkdir(join(root, "data/profil"), { recursive: true });
    await writeFile(join(root, "data/profil/objectifs.md"), OBJECTIFS);
    const { lines, errorCount } = await coachCheckLines(root, []);
    expect(lines).toContain(`ok  ${path}`);
    expect(errorCount).toBe(0);
  });

  it("sans objectifs.md : objectifs absents", async () => {
    const { lines, errorCount } = await coachCheckLines(root, []);
    expect(lines).toContain(
      `${path} : objectifs absents : écrire data/profil/objectifs.md d'abord`,
    );
    expect(errorCount).toBe(1);
  });

  it("objectifs.md invalide : objectifs invalides, pas absents", async () => {
    await mkdir(join(root, "data/profil"), { recursive: true });
    await writeFile(join(root, "data/profil/objectifs.md"), "---\nobjectifs: []\n---\n");
    const { lines } = await coachCheckLines(root, []);
    expect(lines).toContain(`${path} : objectifs invalides : corriger data/profil/objectifs.md`);
    expect(lines.some((l) => l.includes("objectifs absents"))).toBe(false);
  });

  const DEPART =
    "---\nlabel: Départ\nkind: nombre\npaliers: [5]\nimages: [null]\ndepart: true\n---\n";
  const WARNING =
    "bilan de départ absent du journal du poste (le téléphone est peut-être en avance)";

  it("départ non fait au journal du poste : avertissement, pas d'erreur", async () => {
    await mkdir(join(root, "data/profil"), { recursive: true });
    await writeFile(join(root, "data/profil/objectifs.md"), OBJECTIFS);
    await mkdir(join(root, "data/reperes"), { recursive: true });
    await writeFile(join(root, "data/reperes/depart.md"), DEPART);
    const { lines, errorCount } = await coachCheckLines(root, []);
    expect(lines.some((l) => l.includes(WARNING))).toBe(true);
    expect(errorCount).toBe(0);
  });

  it("départ fait : pas d'avertissement", async () => {
    await mkdir(join(root, "data/profil"), { recursive: true });
    await writeFile(join(root, "data/profil/objectifs.md"), OBJECTIFS);
    await mkdir(join(root, "data/reperes"), { recursive: true });
    await writeFile(join(root, "data/reperes/depart.md"), DEPART);
    await mkdir(join(root, "data/journal"), { recursive: true });
    const r = RepereFrontmatter.parse({ label: "Départ", kind: "nombre", paliers: [5] });
    const e = releveEntry({
      repere: { ...r, slug: "depart" },
      date: "2026-12-01",
      value: 3,
      now: "2026-12-01T10:00:00.000Z",
    });
    await writeFile(join(root, "data/journal/releve.md"), entryToNote(e));
    const { lines } = await coachCheckLines(root, []);
    expect(lines.some((l) => l.includes(WARNING))).toBe(false);
  });

  it("proposition de programme traitée : pas d'avertissement", async () => {
    await writeFile(join(root, path), PROG.replace("status: open", "status: done"));
    await mkdir(join(root, "data/reperes"), { recursive: true });
    await writeFile(join(root, "data/reperes/depart.md"), DEPART);
    const { lines } = await coachCheckLines(root, []);
    expect(lines.some((l) => l.includes(WARNING))).toBe(false);
  });

  it("sans repère de départ : pas d'avertissement", async () => {
    const { lines } = await coachCheckLines(root, []);
    expect(lines.some((l) => l.includes(WARNING))).toBe(false);
  });
});

describe("coachCheckLines : matériel", () => {
  const EXO = "data/catalogue/tirage-test.md";
  beforeEach(async () => {
    await mkdir(join(root, "data/catalogue"), { recursive: true });
    await mkdir(join(root, "data/profil"), { recursive: true });
    await writeFile(
      join(root, EXO),
      "---\nname: Tirage test\ntype: souplesse\nneeds: [porte]\nprivate: true\n---\n- Départ : debout\n",
    );
    await writeFile(
      join(root, "data/seances/porte.md"),
      "---\ntitle: Porte\nphases:\n  - title: Corps\n    steps:\n      - { id: abc123, slug: tirage-test, label: Tirage }\n---\n",
    );
  });

  it("sans liste de matériel : aucun contrôle", async () => {
    expect((await coachCheckLines(root, [])).errorCount).toBe(0);
  });
  it("exercice infaisable avec le matériel de la liste : erreur", async () => {
    await writeFile(
      join(root, "data/profil/materiel.md"),
      "---\ninterieur: [matelas, mur, chaise, elastique]\n---\n",
    );
    const r = await coachCheckLines(root, []);
    expect(r.lines.filter((l) => l.includes("demande porte"))).toHaveLength(1);
    expect(r.errorCount).toBe(1);
  });
  it("proposition ouverte de séance : contrôlée elle aussi", async () => {
    await rm(join(root, "data/seances/porte.md"));
    await writeFile(join(root, "data/profil/materiel.md"), "---\ninterieur: [matelas]\n---\n");
    await writeFile(
      join(root, "data/propositions/2026-12-08-porte.md"),
      "---\nkind: seance\ndate: 2026-12-08\nstatus: open\nsummary: Porte\nslug: porte\nseance:\n  title: Porte\n  phases:\n    - title: Corps\n      steps:\n        - { id: abc123, slug: tirage-test, label: Tirage }\nsources:\n  - { text: Test }\n---\nTexte.\n",
    );
    const r = await coachCheckLines(root, []);
    expect(
      r.lines.some(
        (l) => l.startsWith("data/propositions/2026-12-08-porte.md") && l.includes("demande porte"),
      ),
    ).toBe(true);
  });
  it("liste invalide : erreur", async () => {
    await writeFile(join(root, "data/profil/materiel.md"), "---\ninterieur: [fusee]\n---\n");
    expect((await coachCheckLines(root, [])).errorCount).toBe(1);
  });
});
