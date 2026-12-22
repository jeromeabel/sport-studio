import { describe, expect, it } from "vitest";
import { materielIssues, parseMateriel, type Materiel } from "./materiel.ts";
import type { Exercise, Seance, Step } from "./schema.ts";
import type { Studio } from "./studio.ts";

const exo = (slug: string, extra: Partial<Exercise> = {}): Exercise => ({
  slug,
  name: slug,
  type: "renfo",
  zones: [],
  equipment: [],
  postures: [],
  private: true,
  cues: [],
  notes: "",
  ...extra,
});
const seance = (slug: string, steps: Partial<Step>[]): Seance => ({
  slug,
  title: slug,
  notes: "",
  phases: [
    { title: "Corps", steps: steps.map((s, i) => ({ id: `s${i}x`, label: "Étape", ...s })) },
  ],
});
const studio = (extra: Partial<Studio>): Studio => ({
  exercises: [],
  seances: [],
  programmes: [],
  conseils: [],
  ...extra,
});
const owned: Materiel = { interieur: ["matelas"], exterieur: ["barre"], dehors: ["parc"] };

describe("parseMateriel", () => {
  const P = "data/profil/materiel.md";
  it("lit la maison, le dehors et les séances dehors", () => {
    const text = "---\ninterieur: [matelas]\nexterieur: [barre]\ndehors: [parc]\n---\n";
    expect(parseMateriel(P, text)).toEqual({ materiel: owned, errors: [] });
  });
  it("dehors facultatif", () => {
    expect(parseMateriel(P, "---\ninterieur: [mur]\n---\n").materiel).toEqual({
      interieur: ["mur"],
      exterieur: [],
      dehors: [],
    });
  });
  it("matériel inconnu : erreur, rien de lu", () => {
    const r = parseMateriel(P, "---\ninterieur: [trampoline]\n---\n");
    expect(r.materiel).toBeNull();
    expect(r.errors.join()).toContain(P);
  });
});

describe("materielIssues", () => {
  const porte = exo("tirage", {
    needs: ["porte"],
    postures: [{ image: "tirage.png", label: "A" }],
  });
  const barre = exo("traction", { needs: ["barre"] });

  it("rien à dire quand tout est disponible", () => {
    const s = studio({
      exercises: [exo("pont", { equipment: ["matelas"] })],
      seances: [seance("a", [{ slug: "pont" }])],
    });
    expect(materielIssues(s, owned)).toEqual([]);
  });
  it("signale l'exercice qui demande une porte", () => {
    const s = studio({ exercises: [porte], seances: [seance("a", [{ slug: "tirage" }])] });
    expect(materielIssues(s, owned)).toEqual([
      "data/seances/a.md : étape s0x : « tirage » demande porte, absent de data/profil/materiel.md",
    ]);
  });
  it("signale aussi le matériel ordinaire manquant", () => {
    const s = studio({
      exercises: [exo("saut", { equipment: ["corde-a-sauter"] })],
      seances: [seance("a", [{ slug: "saut" }])],
    });
    expect(materielIssues(s, owned)[0]).toContain("corde à sauter");
  });
  it("la barre passe dans une séance dehors, pas à la maison", () => {
    const step = [{ slug: "traction" }];
    const s = studio({ exercises: [barre], seances: [seance("parc", step), seance("a", step)] });
    expect(materielIssues(s, owned)).toHaveLength(1);
    expect(materielIssues(s, owned)[0]).toContain("data/seances/a.md");
  });
  it("une étape en pause ne compte pas", () => {
    const s = studio({
      exercises: [porte],
      seances: [seance("a", [{ slug: "tirage", status: "paused" }])],
    });
    expect(materielIssues(s, owned)).toEqual([]);
  });
  it("un test illustré par l'exercice est signalé dans la séance qui le cite", () => {
    const s = studio({
      exercises: [porte],
      reperes: [{ slug: "t", label: "Test", images: ["tirage.png", null] }] as never,
      seances: [seance("a", [{ repere: "t" }])],
    });
    expect(materielIssues(s, owned)).toEqual([
      "data/seances/a.md : étape s0x : « Test » demande porte, absent de data/profil/materiel.md",
    ]);
  });
});
