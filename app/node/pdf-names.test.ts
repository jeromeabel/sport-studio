import { describe, expect, it } from "vitest";
import { pdfNames } from "./pdf-names.ts";

describe("pdfNames", () => {
  it("nomme les séances avec la semaine et chaque mois", () => {
    expect(pdfNames({ date: "2026-11-27", week: 2, months: ["2026-11", "2026-12"] })).toEqual({
      seances: "20261127_seances-s2.pdf",
      months: {
        "2026-11": "20261127_mois-2026-11.pdf",
        "2026-12": "20261127_mois-2026-12.pdf",
      },
    });
  });

  it("sans semaine (pas de programme) : pas de suffixe", () => {
    expect(pdfNames({ date: "2026-11-27", week: null, months: [] })).toEqual({
      seances: "20261127_seances.pdf",
      months: {},
    });
  });
});
