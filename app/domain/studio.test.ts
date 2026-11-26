import { describe, expect, it } from "vitest";
import { checkStudio, usedBy, type StudioFiles } from "./studio";

const exo = (name: string, image: string, priv = false) =>
  `---\nname: ${name}\ntype: renfo\npostures: [{ image: ${image}, label: Pose }]\nprivate: ${priv}\n---\n- un repère\n\nNotes.\n`;
const seance = (slug: string) =>
  `---\ntitle: S\nphases:\n  - title: Corps\n    steps:\n      - { id: etape-1, slug: ${slug}, label: E }\n---\n`;
const programme = (s: string) =>
  `---\nname: P\nstart: 2026-11-30\nweeks: 1\ngoal: g\nblocks:\n  - weeks: 1\n    days:\n      lun: { items: [{ seance: ${s} }] }\n---\n`;

const base = (): StudioFiles => ({
  notes: [
    { path: "catalogue/planche.md", text: exo("Planche", "planche.png") },
    { path: "catalogue/pont.md", text: exo("Pont", "pont-2.png") },
    { path: "data/catalogue/x.md", text: exo("X", "x.png", true) },
    { path: "data/seances/s.md", text: seance("planche") },
    { path: "data/programmes/p.md", text: programme("s") },
  ],
  images: new Set(["catalogue/planche.png", "catalogue/pont-2.png", "data/catalogue/x.png"]),
});
const withNote = (f: StudioFiles, path: string, text: string): StudioFiles => ({
  ...f,
  notes: [...f.notes.filter((n) => n.path !== path), { path, text }],
});

describe("checkStudio", () => {
  it("fixtures valides : aucune erreur, 3 exercices dont 1 privé", () => {
    const { studio, errors } = checkStudio(base());
    expect(errors).toEqual([]);
    expect(studio.exercises).toHaveLength(3);
    expect(studio.exercises.filter((e) => e.private)).toHaveLength(1);
    expect(studio.exercises[0]).toMatchObject({
      slug: "planche",
      cues: ["un repère"],
      notes: "Notes.\n",
    });
  });

  it("même slug dans catalogue/ et data/catalogue/ : une erreur avec les deux chemins", () => {
    const f = withNote(base(), "data/catalogue/planche.md", exo("P", "planche.png", true));
    const f2 = { ...f, images: new Set([...f.images, "data/catalogue/planche.png"]) };
    const { errors } = checkStudio(f2);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("catalogue/planche.md");
    expect(errors[0]).toContain("data/catalogue/planche.md");
  });

  it("nom de fichier hors a-z, 0-9, - : erreur claire", () => {
    const f = withNote(base(), "data/seances/Séance Un.md", seance("planche"));
    const { errors } = checkStudio(f);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("data/seances/Séance Un.md : nom de fichier invalide");
  });

  it("une image revendiquée par deux exercices : erreur", () => {
    const f = withNote(base(), "catalogue/pont-2.md", exo("Pont 2", "pont-2.png"));
    const { errors } = checkStudio(f);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("pont-2.png");
    expect(errors[0]).toContain("catalogue/pont.md");
    expect(errors[0]).toContain("catalogue/pont-2.md");
  });

  it("data/catalogue avec private: false : cite pnpm exo:publish x", () => {
    const { errors } = checkStudio(
      withNote(base(), "data/catalogue/x.md", exo("X", "x.png", false)),
    );
    expect(errors.join("\n")).toContain("pnpm exo:publish x");
  });

  it("catalogue/ avec private: true : renvoie vers data/catalogue/", () => {
    const { errors } = checkStudio(
      withNote(base(), "catalogue/planche.md", exo("P", "planche.png", true)),
    );
    expect(errors.join("\n")).toContain("data/catalogue/");
  });

  it("posture autre.png : erreur", () => {
    const { errors } = checkStudio(withNote(base(), "catalogue/planche.md", exo("P", "autre.png")));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("autre.png");
  });

  it("posture absente des images : erreur", () => {
    const f = base();
    const { errors } = checkStudio({
      ...f,
      images: new Set(["catalogue/pont-2.png", "data/catalogue/x.png"]),
    });
    expect(errors).toEqual([
      "catalogue/planche.md : postures.0.image : catalogue/planche.png introuvable",
    ]);
  });

  it("étape avec slug inconnu : erreur avec fichier et id", () => {
    const { errors } = checkStudio(withNote(base(), "data/seances/s.md", seance("inconnu")));
    expect(errors).toEqual([
      "data/seances/s.md : étape etape-1 : exercice « inconnu » introuvable",
    ]);
  });

  it("séance inconnue dans un programme : erreur", () => {
    const { errors } = checkStudio(withNote(base(), "data/programmes/p.md", programme("fantome")));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("fantome");
  });

  it("YAML cassé : erreur `chemin : …`, les autres notes restent lues", () => {
    const { studio, errors } = checkStudio(
      withNote(base(), "catalogue/pont.md", "---\nname: [\n---\n"),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0].startsWith("catalogue/pont.md : ")).toBe(true);
    expect(studio.exercises.map((e) => e.slug)).toEqual(["planche", "x"]);
    expect(studio.seances).toHaveLength(1);
  });

  it("ignore les fichiers hors des quatre dossiers", () => {
    const { studio, errors } = checkStudio(withNote(base(), "data/profil/a.md", "rien"));
    expect(errors).toEqual([]);
    expect(studio.exercises).toHaveLength(3);
  });
});

describe("usedBy", () => {
  it("renvoie la séance qui utilise l'exercice", () => {
    const { studio } = checkStudio(base());
    expect(usedBy(studio, "planche")).toEqual(["s"]);
    expect(usedBy(studio, "pont")).toEqual([]);
  });
});
