import { describe, expect, test } from "vitest";
import type { JournalEntry } from "./journal";
import { repereLines, unknownObjectifs } from "./repere-facts";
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

  test("objectif inconnu : nomme la note", () => {
    expect(unknownObjectifs([pompes, lacets], [])).toEqual([
      "data/reperes/pompes.md : objectif « force » absent de data/profil/objectifs.md",
    ]);
    expect(unknownObjectifs([pompes], ["force"])).toEqual([]);
  });
});
