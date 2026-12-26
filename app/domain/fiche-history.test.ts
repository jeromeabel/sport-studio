import { describe, expect, test } from "vitest";
import { Fiche } from "./fiche.ts";
import {
  frieze,
  historyText,
  historyYears,
  NO_FILTER,
  periodName,
  plainHistory,
  shownMoments,
  type HistoryFilter,
} from "./fiche-history.ts";

const h = Fiche.parse({
  historique: {
    lignes: [
      { id: "velo", famille: "activite", nom: "Vélo" },
      { id: "coude", famille: "gene", nom: "Coude" },
      { id: "genou", famille: "gene", nom: "Genou" },
      { id: "soins", famille: "soin", nom: "Rendez-vous" },
    ],
    moments: [
      {
        texte: "Vélo",
        quand: "Été",
        du: "2024-06",
        au: "2024-08",
        sorte: "fait",
        lignes: ["velo"],
      },
      {
        texte: "Coude",
        quand: "Mars",
        du: "2025-03",
        au: "2025-04",
        sorte: "gene",
        lignes: ["coude"],
      },
      {
        texte: "Genou",
        quand: "Avril",
        du: "2025-04",
        au: "2025-04",
        sorte: "gene",
        lignes: ["genou"],
      },
      {
        texte: "Kiné",
        quand: "2 et 9 avril",
        du: "2025-04",
        au: "2025-04",
        sorte: "soin",
        lignes: ["soins"],
        nombre: 2,
      },
      {
        texte: "Médecin",
        quand: "Mois non noté",
        du: "2025-07",
        au: "2025-09",
        sorte: "soin-sans-mois",
        lignes: ["soins"],
      },
      {
        texte: "Vélo",
        quand: "Mai",
        du: "2025-05",
        au: "2025-05",
        sorte: "suspendu",
        lignes: ["velo"],
      },
    ],
  },
}).historique;
const f = (over: Partial<HistoryFilter>): HistoryFilter => ({ ...NO_FILTER, ...over });
const names = (x: HistoryFilter) => shownMoments(h, x).map((m) => m.moment.texte);
const Q2 = { du: "2025-04", au: "2025-06" };

describe("historique du profil", () => {
  test("le plus récent en premier, avec son rang dans la note", () => {
    expect(historyYears(h)).toEqual([2024, 2025]);
    expect(shownMoments(h, NO_FILTER).map((m) => m.index)).toEqual([4, 5, 2, 3, 1, 0]);
  });

  test("un filtre d'endroit ne touche que les gênes ; une période garde ce qui la traverse", () => {
    expect(names(f({ ligne: "genou", annee: 2025 }))).toEqual(["Médecin", "Vélo", "Genou", "Kiné"]);
    expect(names(f({ familles: ["gene"], periode: Q2 }))).toEqual(["Genou", "Coude"]);
  });

  test("frise : première année en une colonne, puis une par mois", () => {
    const g = frieze(h, NO_FILTER);
    expect(g.columns).toHaveLength(13);
    expect(g.quarters).toHaveLength(5);
    expect(g.quarters[2]).toMatchObject({ ...Q2, from: 4, span: 3, name: "Avril à juin 2025" });
    const row = (id: string) => g.rows.find((r) => r.line.id === id)!.cells;
    expect(row("velo")).toEqual([
      { at: 0, span: 1, kind: "fait", count: 1 },
      { at: 5, span: 1, kind: "suspendu", count: 1 },
    ]);
    expect(row("coude").map((c) => c.at)).toEqual([3, 4]);
    expect(row("soins")).toEqual([
      { at: 4, span: 1, kind: "soin", count: 2 },
      { at: 7, span: 3, kind: "soin-sans-mois", count: 1 },
    ]);
  });

  test("frise d'une année, d'un endroit", () => {
    const g = frieze(h, f({ annee: 2025, ligne: "coude" }));
    expect(g.columns).toHaveLength(12);
    expect(g.rows.map((r) => r.line.id)).toEqual(["velo", "coude", "soins"]);
  });

  test("la période se dit", () => {
    expect(periodName(h, NO_FILTER)).toBe("2024 à 2025");
    expect(periodName(h, f({ annee: 2025 }))).toBe("2025");
    expect(periodName(h, f({ periode: Q2 }))).toBe("Avril à juin 2025");
  });

  test("le texte copié est ce qui est affiché, et le dit", () => {
    const t = historyText(h, f({ familles: ["activite", "gene"], ligne: "coude", periode: Q2 }));
    expect(plainHistory(t)).toBe(
      "Historique : avril à juin 2025\nActivités, Gênes (Coude)\n\n" +
        "Activités\n- Mai 2025 : Vélo (fait puis arrêté)\n\nGênes\n- Mars 2025 : Coude",
    );
  });

  test("rien de noté : rien ne casse", () => {
    const empty = Fiche.parse({}).historique;
    expect(frieze(empty, NO_FILTER)).toMatchObject({ columns: [], quarters: [], rows: [] });
    expect(periodName(empty, NO_FILTER)).toBe("");
  });
});
