import { describe, expect, test } from "vitest";
import {
  addLine,
  ageAt,
  cleanFiche,
  Fiche,
  freeId,
  lineOfEndroit,
  parseFiche,
  removeAvis,
  removeEndroit,
  weighIns,
} from "./fiche.ts";
import type { JournalEntry } from "./journal.ts";

const NOTE = `---
naissance: 1990-06-15
taille: 180
quotidien: { valeur: Travail debout, detail: souvent dehors }
pesees:
  - { date: 2026-12-01, kg: 70 }
endroits:
  - id: poignet
    titre: Poignet gauche
    points: [{ face: face, x: 60, y: 210 }]
    precision: Depuis l'été.
    plan: Appuis sur les poings.
    notes:
      - { du: 2026-12-03, texte: ça tire un peu, tendance: mieux, intensite: 0 }
rendezvous: { titre: Médecin, date: 2027-01-12, apporter: [Les notes], demander: [Quand reprendre ?] }
avis:
  - id: medecin
    titre: Consultation
    qui: Médecin
    date: Décembre 2026
    endroits: [poignet]
    extraits: [repos deux semaines]
historique:
  lignes:
    - { id: natation, famille: activite, nom: Natation }
    - { id: poignet, famille: gene, nom: Poignet, endroit: poignet }
  moments:
    - { texte: Natation, quand: Mai, du: 2026-05, au: 2026-06, sorte: fait, lignes: [natation] }
    - { texte: Consultation, quand: 3 décembre, du: 2026-12, au: 2026-12, sorte: soin, avis: medecin }
---
Texte libre.
`;

describe("fiche du profil", () => {
  test("une note complète se lit ; ce qui manque est vide", () => {
    const r = parseFiche(NOTE);
    expect(r.fiche?.endroits[0]?.titre).toBe("Poignet gauche");
    expect(r.fiche?.historique.moments[1]).toMatchObject({ lignes: [], avis: "medecin" });
  });

  test("une note vide se lit : tout est facultatif", () => {
    expect(parseFiche("---\n{}\n---\n").fiche).toMatchObject({
      endroits: [],
      avis: [],
      pesees: [],
    });
  });

  test("l'erreur dit où, jamais ce qui est écrit", () => {
    const r = parseFiche(NOTE.replace("taille: 180", "taille: secret"));
    expect(r.fiche).toBeNull();
    expect(r.error).toContain("taille");
    expect(r.error).not.toContain("secret");
    expect(parseFiche("---\nsecret: [\n---\n").error).not.toContain("secret");
    expect(parseFiche("---\nsecret: 1\n---\n").error).not.toContain("secret");
  });

  test("deux fois le même endroit, ou un mois de fin avant le début : refusé", () => {
    const f = parseFiche(NOTE).fiche!;
    const twice = { ...f, endroits: [f.endroits[0], f.endroits[0]] };
    expect(Fiche.safeParse(twice).success).toBe(false);
    expect(parseFiche(NOTE.replace("au: 2026-06", "au: 2026-04")).fiche).toBeNull();
  });

  test("une note d'endroit dit au moins une chose, et finit après son début", () => {
    const with_ = (note: string) =>
      parseFiche(NOTE.replace(/- \{ du: 2026-12-03.*\}/, `- { ${note} }`));
    expect(parseFiche(NOTE).fiche?.endroits[0]?.notes[0]?.intensite).toBe(0);
    expect(with_("du: 2026-12-03, intensite: moderee").fiche).not.toBeNull();
    expect(with_("du: 2026-12-03").fiche).toBeNull();
    expect(with_("du: 2026-12-03, intensite: 11").fiche).toBeNull();
    expect(with_("du: 2026-12-03, au: 2026-12-01, texte: x").fiche).toBeNull();
  });

  test("champs vidés : retirés, avec le bloc qu'ils laissent vide", () => {
    expect(
      cleanFiche({
        quotidien: { valeur: " ", detail: "" },
        rendezvous: { titre: "", date: "", apporter: [], demander: [] },
      }),
    ).toEqual({});
  });

  test("un endroit ou un avis supprimé n'est plus cité, le reste demeure", () => {
    const f = parseFiche(NOTE).fiche!;
    removeEndroit(f, "poignet");
    expect(f.endroits).toEqual([]);
    expect(f.avis[0]!.endroits).toEqual([]);
    expect(f.historique.lignes[1]).toEqual({ id: "poignet", famille: "gene", nom: "Poignet" });
    removeAvis(f, "medecin");
    expect(f.historique.moments).toHaveLength(2);
    expect(f.historique.moments[1]).not.toHaveProperty("avis");
    expect(Fiche.safeParse(f).success).toBe(true);
  });

  test("une ligne de la frise se range avec sa famille ; un endroit n'en a qu'une", () => {
    const f = parseFiche(NOTE).fiche!;
    expect(lineOfEndroit(f, "poignet")).toBe("poignet");
    f.endroits.push({ id: "coude", titre: "Coude", points: [], notes: [] });
    const id = lineOfEndroit(f, "coude");
    expect(lineOfEndroit(f, "coude")).toBe(id);
    addLine(f, "activite", "Marche");
    expect(f.historique.lignes.map((l) => l.nom)).toEqual([
      "Natation",
      "Marche",
      "Poignet",
      "Coude",
    ]);
  });

  test("identifiant libre : jamais celui d'un autre", () => {
    expect(freeId("avis", [{ id: "avis-2" }])).toBe("avis-3");
    expect(freeId("avis", [])).toBe("avis-1");
  });

  test("l'âge change le jour de l'anniversaire", () => {
    expect(ageAt("1990-06-15", "2026-06-14")).toBe(35);
    expect(ageAt("1990-06-15", "2026-06-15")).toBe(36);
  });

  test("les pesées de la fiche et du journal, la plus récente en premier, une par jour", () => {
    const releve = (date: string, value: number, over: object = {}) =>
      ({
        kind: "releve",
        id: date,
        date,
        repere: "p",
        label: "",
        value,
        text: "",
        unit: "poids",
        ...over,
      }) as unknown as JournalEntry;
    const fiche = { pesees: [{ date: "2026-12-01", kg: 70 }] } as Fiche;
    expect(
      weighIns(fiche, [
        releve("2026-12-01", 70.4),
        releve("2026-12-08", 69.5),
        releve("2026-12-09", 1, { removed: true }),
        releve("2026-12-10", 12, { unit: "temps" }),
      ]),
    ).toEqual([
      { date: "2026-12-08", kg: 69.5 },
      { date: "2026-12-01", kg: 70.4 },
    ]);
  });
});
