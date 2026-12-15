import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { entryToNote } from "../domain/journal-note.ts";
import { revueLines } from "./revue.ts";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "revue-"));
  await cp("app/demo/studio", root, { recursive: true });
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("revueLines", () => {
  it("lit studio et journal, compte la clé du lundi comme tenue", async () => {
    await mkdir(join(root, "data/journal"), { recursive: true });
    const note = entryToNote({
      kind: "seance",
      id: "renfo-demo-1",
      date: "2026-11-30",
      startedAt: "2026-11-30T08:00:00Z",
      seance: "renfo-demo",
      durationSec: 600,
      pain: 0,
      note: "",
      steps: [],
    });
    await writeFile(join(root, "data/journal/2026-11-30-renfo-demo-1.md"), note);
    const r = await revueLines(root, "semaine", "2026-11-30", new Date("2026-12-02T12:00:00"));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.text).toContain("Revue semaine du 2026-11-30 au 2026-12-02 (3 jours)");
    expect(r.text).toContain("Jours tenus : 1 jour tenu sur 4 prévus");
    expect(r.text).toContain("Séances faites : 1");
    expect(r.text).toMatch(/^Prévu par semaine, bloc 1 : /m);
    expect(r.text).not.toContain("bloc 2");
  });

  it("repères : état à la fin de la période, objectif sans repère actif nommé", async () => {
    await mkdir(join(root, "data/profil"), { recursive: true });
    await writeFile(
      join(root, "data/profil/objectifs.md"),
      "---\nobjectifs:\n  - { id: equilibre, texte: x, rang: general }\n---\n",
    );
    const r = await revueLines(root, "semaine", "2026-11-30", new Date("2026-12-02T12:00:00"));
    expect(r.ok && r.text).toContain("Repères suivis au 2026-12-02 : 6");
    expect(r.ok && r.text).toMatch(/^- Tenir la planche : jamais mesuré/m);
    expect(r.ok && r.text).toContain("Objectifs sans repère actif : equilibre");
  });

  it("notes sans réponse : section présente avec une note en attente, absente sinon", async () => {
    await mkdir(join(root, "data/journal"), { recursive: true });
    const note = entryToNote({
      kind: "seance",
      id: "renfo-demo-1",
      date: "2026-11-30",
      startedAt: "2026-11-30T08:00:00Z",
      seance: "renfo-demo",
      durationSec: 600,
      pain: 0,
      note: "Bien passé",
      steps: [],
    });
    const file = join(root, "data/journal/2026-11-30-renfo-demo-1.md");
    const now = new Date("2026-12-02T12:00:00");
    const before = await revueLines(root, "semaine", "2026-11-30", now);
    expect(before.ok && before.text).not.toContain("Notes sans réponse");
    await writeFile(file, note);
    const waiting = await revueLines(root, "semaine", "2026-11-30", now);
    expect(waiting.ok && waiting.text).toContain("## Notes sans réponse");
    expect(waiting.ok && waiting.text).toMatch(
      /^- renfo-demo-1 · - · 2026-11-30 · .* · Bien passé$/m,
    );
    await mkdir(join(root, "data/reponses"), { recursive: true });
    await writeFile(
      join(root, "data/reponses/2026-12-01-a.md"),
      "---\ndate: 2026-12-01\nentry: renfo-demo-1\nnote: Bien passé\n---\nMerci.\n",
    );
    const answered = await revueLines(root, "semaine", "2026-11-30", now);
    expect(answered.ok && answered.text).not.toContain("Notes sans réponse");
  });

  it("période à venir : refusée", async () => {
    const r = await revueLines(root, "mois", "2027-01-10", new Date("2026-12-02T12:00:00"));
    expect(r).toEqual({ ok: false, errors: ["période à venir (2027-01-01)"] });
  });

  it("mois à cheval sur trois blocs : une ligne par bloc ; avant le programme : aucune", async () => {
    const now = new Date("2026-12-28T12:00:00");
    const month = await revueLines(root, "mois", "2026-12-10", now);
    expect(month.ok && month.text.match(/^Prévu par semaine/gm)).toHaveLength(3);
    const before = await revueLines(root, "semaine", "2026-11-10", now);
    expect(before.ok && before.text).not.toContain("Prévu par semaine");
  });

  it("journal absent : comptes à zéro", async () => {
    const r = await revueLines(root, "mois", "2026-11-30", new Date("2026-12-02T12:00:00"));
    expect(r.ok && r.text).toContain("Séances faites : 0");
  });

  it("note de journal illisible : erreur claire, pas d'exception", async () => {
    await mkdir(join(root, "data/journal"), { recursive: true });
    await writeFile(join(root, "data/journal/abime.md"), "---\nkind: rien\n---\n");
    const r = await revueLines(root, "semaine", "2026-11-30", new Date("2026-12-02T12:00:00"));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.join("\n")).toMatch(/abime\.md/);
  });

  it("bilan de départ : manquant puis fait, avec niveaux", async () => {
    // Seul repère de départ : ceux de la démo retirés.
    for (const f of ["gainage-version", "mains-dos"]) await rm(join(root, `data/reperes/${f}.md`));
    await writeFile(
      join(root, "data/reperes/depart-test.md"),
      "---\nlabel: Test de départ\nkind: nombre\npaliers: [5, 10]\nimages: [null, null]\ndepart: true\nmovements: [pousser]\n---\n",
    );
    const now = new Date("2026-12-02T12:00:00");
    const before = await revueLines(root, "semaine", "2026-11-30", now);
    expect(before.ok && before.text).toContain("Bilan de départ : manquant (1 tests)");
    await mkdir(join(root, "data/journal"), { recursive: true });
    await writeFile(
      join(root, "data/journal/2026-12-01-releve.md"),
      entryToNote({
        kind: "releve",
        id: "releve-2026-12-01-depart-test",
        date: "2026-12-01",
        repere: "depart-test",
        label: "Test de départ",
        value: 7,
        text: "7 fois",
        unit: "nombre",
        updatedAt: "2026-12-01T10:00:00.000Z",
      }),
    );
    const after = await revueLines(root, "semaine", "2026-11-30", now);
    expect(after.ok && after.text).toContain("Bilan de départ : fait le 2026-12-01");
    expect(after.ok && after.text).toContain("Niveau par geste");
    expect(after.ok && after.text).toMatch(/^- Pousser : Test de départ 7 fois$/m);
  });
});
