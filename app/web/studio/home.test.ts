import { describe, expect, test } from "vitest";
import type { ProgrammeProposition } from "../../domain/proposition";
import { avisDate, avisOf, longDate, programmePropositionLine, zonesOf } from "./home";

const proposal = (over: object) =>
  ({ kind: "programme", date: "2026-12-02", ...over }) as ProgrammeProposition;
const blocks = (...weeks: number[]) => weeks.map((w) => ({ weeks: w, days: {}, changes: [] }));

test("longDate : jour et mois en toutes lettres", () => {
  expect(longDate("2026-12-02")).toBe("2 décembre");
  expect(longDate("2026-08-01")).toBe("1er août");
});

describe("programmePropositionLine", () => {
  test("programme complet : semaines de tous ses blocs", () => {
    const complet = { blocks: blocks(4, 2) };
    expect(programmePropositionLine(proposal({ complet }))).toBe(
      "Programme proposé · 2 décembre · 6 semaines",
    );
  });

  test("suite : une seule semaine au singulier", () => {
    const suite = { blocks: blocks(1) };
    expect(programmePropositionLine(proposal({ suite }))).toBe(
      "Bloc suivant proposé · 2 décembre · 1 semaine",
    );
  });
});

describe("Moi en lecture", () => {
  const note = [
    "# Avis",
    "",
    "Recopiés tels quels.",
    "",
    "## 2025-03 — Dr A",
    "",
    "Un.",
    "",
    "## 2026-01-05 — Dr B",
    "",
    "Deux, **mot pour mot**.",
    "",
    "### Pièce jointe",
    "",
    "Détail.",
    "",
    "## Sans date",
    "",
    "Trois.",
  ].join("\n");

  test("avis : plus récents d'abord, sous-parties gardées, texte intact", () => {
    const list = avisOf(note);
    expect(list.map((a) => [a.date, a.who])).toEqual([
      ["2026-01-05", "Dr B"],
      ["2025-03", "Dr A"],
      [null, "Sans date"],
    ]);
    expect(list[0]!.text).toBe("Deux, **mot pour mot**.\n\n### Pièce jointe\n\nDétail.");
    expect(list[1]!.text).toBe("Un.");
  });

  test("jour non précisé : fin du mois ; à égalité, le dernier écrit d'abord", () => {
    const note = "## 2026-05-07 — A\n\n## 2026-05 — B\n\n## 2026-05 — C\n\n## 2026-06-01 — D\n";
    expect(avisOf(note).map((x) => x.who)).toEqual(["D", "C", "B", "A"]);
  });

  test("date d'un avis en toutes lettres, avec l'année", () => {
    expect(avisDate("2026-01-05")).toBe("5 janvier 2026");
    expect(avisDate("2025-03")).toBe("mars 2025");
  });

  test("zones : les titres des parties, tels quels", () => {
    expect(zonesOf("# Points\n\n## Épaule\n\nx\n\n### Gauche\n\n## Dos (2025)\n")).toEqual([
      "Épaule",
      "Dos (2025)",
    ]);
    expect(zonesOf("")).toEqual([]);
  });
});
