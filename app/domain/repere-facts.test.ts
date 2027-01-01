import { describe, expect, test } from "vitest";
import type { JournalEntry } from "./journal";
import { departLines, repereLines, unknownObjectifs } from "./repere-facts";
import { releveEntry, RepereFrontmatter, type Repere } from "./reperes";

const make = (slug: string, data: object): Repere => ({
  ...RepereFrontmatter.parse({ label: slug, ...data }),
  slug,
});
const pompes = make("pompes", {
  kind: "nombre",
  paliers: [5, 10, 15],
  order: 2,
  movements: ["pousser"],
  objectifs: ["force"],
  decides: "En hausse : variante plus dure.",
});
const lacets = make("lacets", { kind: "palier", paliers: ["Assis"], order: 1 });
const pause = make("pause", {
  kind: "nombre",
  paliers: [1],
  status: "paused",
  objectifs: ["souplesse"],
});
const at = (repere: Repere, date: string, value: number): JournalEntry =>
  releveEntry({ repere, date, value, now: `${date}T10:00:00.000Z` });

describe("état des repères pour le coach", () => {
  test("dernière valeur, précédente, suite ; relevés plus récents ignorés ; pause exclue", () => {
    const lines = repereLines({
      reperes: [pompes, lacets, pause],
      entries: [
        at(pompes, "2026-11-30", 14),
        at(pompes, "2026-11-02", 6),
        at(pompes, "2026-11-16", 11),
      ],
      objectifs: ["force", "souplesse"],
      date: "2026-11-20",
    });
    expect(lines).toEqual([
      "Repères suivis au 2026-11-20 : 2",
      "- lacets : jamais mesuré ; prochain palier : Assis",
      "- pompes : 11 fois le 2026-11-16 ; avant : 6 fois le 2026-11-02 ; prochain palier : 15 fois ; objectifs : force ; gestes : Pousser ; décide : En hausse : variante plus dure.",
      "Objectifs sans repère actif : souplesse",
    ]);
  });

  test("chemin au bout ; rien à dire sans repère ni objectif", () => {
    const a = { reperes: [lacets], entries: [at(lacets, "2026-11-02", 1)], objectifs: [] };
    expect(repereLines({ ...a, date: "2026-11-02" })[1]).toContain("chemin fini");
    expect(repereLines({ ...a, reperes: [], date: "2026-11-02" })).toEqual([]);
  });

  test("longueur, sans paliers : ni prochain palier ni chemin fini", () => {
    const taille = make("taille", { kind: "longueur" });
    const a = { reperes: [taille], objectifs: [], date: "2026-11-20" };
    expect(repereLines({ ...a, entries: [] })[1]).toBe("- taille : jamais mesuré");
    expect(repereLines({ ...a, entries: [at(taille, "2026-11-02", 90.5)] })[1]).toBe(
      "- taille : 90,5 cm le 2026-11-02",
    );
  });

  test("objectif inconnu : nomme la note", () => {
    expect(unknownObjectifs([pompes, lacets], [])).toEqual([
      "data/reperes/pompes.md : objectif « force » absent de data/profil/objectifs.md",
    ]);
    expect(unknownObjectifs([pompes], ["force"])).toEqual([]);
  });
});

describe("bilan de départ pour le coach", () => {
  const dep = (slug: string, data: object): Repere =>
    make(slug, { kind: "nombre", paliers: [5, 10], depart: true, ...data });
  const squat = dep("squat", { order: 1, part: "force", movements: ["pousser", "tirer"] });
  const equi = dep("equi", { order: 2, part: "geste" });
  const hors = make("hors", { kind: "nombre", paliers: [1], order: 3, movements: ["pousser"] });
  const rel = (
    repere: Repere,
    date: string,
    value: number,
    mode?: "declare" | "inconnu" | "passe",
  ): JournalEntry => releveEntry({ repere, date, value, mode, now: `${date}T10:00:00.000Z` });

  test("sans repère de départ : rien", () => {
    expect(departLines([hors], [rel(hors, "2026-12-01", 3)])).toEqual([]);
  });

  test("manquant : le nombre de tests", () => {
    expect(departLines([squat, equi, hors], [rel(squat, "2026-12-01", 6)])[0]).toBe(
      "Bilan de départ : manquant (1 test)",
    );
    expect(departLines([squat, equi, hors], [])[0]).toBe("Bilan de départ : manquant (2 tests)");
  });

  test("fait : date du relevé qui l'a complété, niveaux groupés par geste, suffixes", () => {
    const lines = departLines(
      [squat, equi, hors],
      [
        rel(squat, "2026-12-01", 6, "declare"),
        rel(squat, "2026-12-09", 8),
        rel(equi, "2026-12-03", 0, "inconnu"),
        rel(hors, "2026-12-02", 2),
      ],
    );
    expect(lines[0]).toBe("Bilan de départ : fait le 2026-12-03");
    expect(lines[1]).toBe("Niveau par geste");
    expect(lines.slice(2)).toEqual([
      "- Pousser : squat 8 fois ; hors 2 fois",
      "- Tirer : squat 8 fois",
      "- Gestes : equi Je ne sais pas (à tester)",
    ]);
  });

  test("repereLine : le dernier résultat et « avant » portent leur suffixe de mode", () => {
    const lines = repereLines({
      reperes: [squat],
      entries: [rel(squat, "2026-12-01", 6, "declare"), rel(squat, "2026-12-09", 0, "inconnu")],
      objectifs: [],
      date: "2026-12-10",
    });
    expect(lines.join("\n")).toContain("Je ne sais pas (à tester) le 2026-12-09");
    expect(lines.join("\n")).toContain("avant : 6 fois (déclaré) le 2026-12-01");
  });

  test("suffixes déclaré et passé", () => {
    const lines = departLines(
      [squat, equi],
      [rel(squat, "2026-12-01", 6, "declare"), rel(equi, "2026-12-02", 0, "passe")],
    );
    expect(lines.join("\n")).toContain("(déclaré)");
    expect(lines.join("\n")).toContain("(passé, à revoir)");
  });
});
