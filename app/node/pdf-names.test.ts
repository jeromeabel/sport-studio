import { describe, expect, it } from "vitest";
import { pdfNames } from "./pdf-names.ts";

describe("pdfNames", () => {
  it("nomme les séances avec la semaine et chaque mois", () => {
    expect(pdfNames({ date: "2026-11-27", week: 2, months: ["2026-11", "2026-12"] })).toMatchObject(
      {
        seances: "20261127_seances-s2.pdf",
        months: {
          "2026-11": "20261127_mois-2026-11.pdf",
          "2026-12": "20261127_mois-2026-12.pdf",
        },
      },
    );
  });

  it("sans semaine (pas de programme) : pas de suffixe", () => {
    expect(pdfNames({ date: "2026-11-27", week: null, months: [] })).toMatchObject({
      seances: "20261127_seances.pdf",
      months: {},
    });
  });

  it("nomme une fiche pour chacun des sept jours", () => {
    expect(pdfNames({ date: "2026-11-27", week: 2, months: [] }).days).toEqual({
      lun: "20261127_lundi.pdf",
      mar: "20261127_mardi.pdf",
      mer: "20261127_mercredi.pdf",
      jeu: "20261127_jeudi.pdf",
      ven: "20261127_vendredi.pdf",
      sam: "20261127_samedi.pdf",
      dim: "20261127_dimanche.pdf",
    });
  });
});
