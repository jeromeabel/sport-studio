import { describe, expect, test } from "vitest";
import type { ProgrammeProposition } from "../../domain/proposition";
import { longDate, programmePropositionLine } from "./home";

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
