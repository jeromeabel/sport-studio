import { describe, expect, test } from "vitest";
import {
  bundleEndroits,
  endroitEntry,
  inWeek,
  monthMarks,
  noteState,
  phoneSpots,
  spotNotes,
  spotWeeks,
} from "./endroit-notes";
import type { EndroitNote } from "./fiche.ts";
import { JournalEntry } from "./journal.ts";
import { intensityText, painWord } from "./pain.ts";

const phone = (date: string, over: object = {}) =>
  ({
    kind: "endroit",
    id: `endroit-${date}-coude`,
    date,
    endroit: "coude",
    label: "Coude",
    updatedAt: `${date}T10:00:00Z`,
    ...over,
  }) as JournalEntry;
const spot = (...notes: EndroitNote[]) => ({ id: "coude", notes });

describe("échelle de douleur", () => {
  test("les mots suivent les seuils de la HAS", () => {
    expect([0, 1, 3, 4, 5, 6, 7, 8, 10].map((n) => painWord(n))).toEqual([
      "Aucune",
      "Faible",
      "Faible",
      "Modérée",
      "Modérée",
      "Intense",
      "Intense",
      "Insupportable",
      "Insupportable",
    ]);
  });
  test("un mot sans chiffre reste sans chiffre", () => {
    expect(intensityText("moderee")).toBe("Modérée");
    expect(intensityText(4)).toBe("Modérée, 4 sur 10");
  });
});

describe("notes d'un endroit", () => {
  test("fiche et téléphone ensemble, la plus récente en premier, sans les effacées", () => {
    const list = spotNotes(
      spot({ du: "2026-03-02", texte: "a" }, { du: "2026-05-02", texte: "b" }),
      [
        phone("2026-04-02", { text: "c", trend: "mieux", intensity: 0 }),
        phone("2026-06-02", { text: "d", removed: true }),
        phone("2026-06-03", { text: "e", endroit: "genou" }),
      ],
    );
    expect(list.map((n) => [n.texte, n.index])).toEqual([
      ["b", 1],
      ["c", null],
      ["a", 0],
    ]);
    expect(noteState(list[1]!)).toBe("Mieux · Aucune, 0 sur 10");
    expect(noteState(list[0]!)).toBe("");
  });

  test("semaines : la plus forte intensité, un chiffre seulement s'il est noté", () => {
    const list = spotNotes(
      spot(
        { du: "2026-12-28", intensite: 2 },
        { du: "2026-12-29", intensite: 5 },
        { du: "2026-12-21", intensite: "intense" },
        { du: "2026-12-22", intensite: 3 },
        { du: "2026-12-01", au: "2026-12-08", texte: "x" },
      ),
      [],
    );
    const weeks = spotWeeks(list, "2026-12-30");
    expect(weeks).toHaveLength(53);
    expect(weeks.at(-1)).toEqual({
      du: "2026-12-28",
      au: "2027-01-03",
      notes: 2,
      band: 2,
      digit: 5,
    });
    expect(weeks.at(-2)).toMatchObject({ notes: 2, band: 3, digit: null });
    expect(weeks.at(-3)).toMatchObject({ notes: 0, band: null });
    expect(weeks.slice(-5, -3).map((w) => w.notes)).toEqual([1, 1]);
    expect(list.filter((n) => inWeek(n, weeks.at(-1)!))).toHaveLength(2);
  });

  test("les mois se posent sur la semaine de leur premier jour", () => {
    const marks = monthMarks(spotWeeks([], "2026-12-30"));
    // Janvier 2027 tombe dans la dernière case : pas de place pour son nom.
    expect(marks.at(-1)).toEqual({ at: 48, month: "2026-12" });
  });
});

describe("téléphone", () => {
  const fiche = {
    endroits: [
      {
        id: "coude",
        titre: "Coude",
        points: [],
        notes: [
          { du: "2026-10-01", intensite: 6 as const, texte: "secret" },
          { du: "2026-11-01", texte: "autre secret" },
        ],
      },
      { id: "vide", titre: " ", points: [], notes: [] },
    ],
  };
  const sent = bundleEndroits(fiche as never);

  test("n'emporte que le nom et la dernière intensité, jamais les mots", () => {
    expect(sent).toEqual([
      { id: "coude", titre: "Coude", last: { intensite: 6, date: "2026-10-01" } },
    ]);
  });

  test("ce qui est noté au téléphone devient la dernière intensité, le lendemain", () => {
    const said = { text: " raide ", trend: "mieux" as const, intensity: 0 as const };
    const now = "2026-12-01T08:00:00.000Z";
    const e = endroitEntry({ date: "2026-12-01", endroit: sent[0]!, said, now });
    expect(JournalEntry.parse(e)).toEqual(e);
    const [day] = phoneSpots(sent, [e], "2026-12-01");
    expect(day!.last?.date).toBe("2026-10-01");
    expect(day!.said).toEqual({ text: "raide", trend: "mieux", intensity: 0 });
    expect(phoneSpots(sent, [e], "2026-12-02")[0]).toMatchObject({
      last: { intensite: 0, date: "2026-12-01" },
      said: { text: "" },
    });
  });

  test("plus rien de dit : l'entrée est effacée", () => {
    const e = endroitEntry({
      date: "2026-12-01",
      endroit: sent[0]!,
      said: { text: " " },
      now: "2026-12-01T08:00:00.000Z",
    });
    expect(e.removed).toBe(true);
    expect(phoneSpots(sent, [e], "2026-12-01")[0]!.said).toEqual({ text: "" });
  });
});
