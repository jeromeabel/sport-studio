import { describe, expect, it } from "vitest";
import { bundleFixture } from "../test/fixtures/bundle.ts";
import type { JournalEntry, SeanceEntry } from "./journal.ts";
import { shortDate } from "./home.ts";
import { allNotes, noteDays, notePreview, type NoteRow } from "./notes.ts";

const seance = (extra: Partial<SeanceEntry> = {}): SeanceEntry => ({
  kind: "seance",
  id: "s1",
  date: "2026-11-02",
  startedAt: "2026-11-02T08:00:00.000Z",
  seance: "renfo",
  durationSec: 600,
  note: "",
  steps: [],
  ...extra,
});

const titleRenfo = bundleFixture.seances.find((s) => s.slug === "renfo")?.title;

describe("allNotes", () => {
  it("une rangée par origine, jour, séance, étape, activité, imprévu, relevé", () => {
    const entries: JournalEntry[] = [
      { kind: "note", id: "note-2026-11-01", date: "2026-11-01", text: "Jour", updatedAt: "x" },
      seance({
        note: "Séance",
        steps: [{ id: "pompes", slug: "pompe", label: "Pompes", state: "done", note: "Étape" }],
      }),
      { kind: "activity", id: "a", date: "2026-11-03", label: "Marche", note: "Activité" },
      {
        kind: "imprevu",
        id: "i",
        date: "2026-11-04",
        seance: "renfo",
        choice: "dropped",
        note: "Imprévu",
      },
      {
        kind: "releve",
        id: "r",
        date: "2026-11-05",
        repere: "p",
        label: "Test X",
        value: 1,
        text: "1",
        note: "Relevé",
      },
    ];
    const rows = allNotes(bundleFixture, entries);
    expect(rows.map((r) => [r.date, r.subject, r.text, r.step])).toEqual([
      ["2026-11-05", "Test X", "Relevé", undefined],
      ["2026-11-04", titleRenfo, "Imprévu", undefined],
      ["2026-11-03", "Marche", "Activité", undefined],
      ["2026-11-02", titleRenfo, "Séance", undefined],
      ["2026-11-02", "Pompe", "Étape", "pompes"],
      ["2026-11-01", "Note du jour", "Jour", undefined],
    ]);
  });

  it("ignore les textes vides et les entrées effacées", () => {
    const rows = allNotes(bundleFixture, [
      seance({ note: "   " }),
      { kind: "note", id: "note-d", date: "2026-11-01", text: "x", updatedAt: "x", removed: true },
      { kind: "activity", id: "a", date: "2026-11-03", label: "Marche" },
    ]);
    expect(rows).toEqual([]);
  });

  it("ordre : date, updatedAt décroissants, puis entryId", () => {
    const n = (id: string, updatedAt: string): JournalEntry => ({
      kind: "activity",
      id,
      date: "2026-11-03",
      label: id,
      note: id,
      updatedAt,
    });
    const rows = allNotes(null, [n("b", "2"), n("a", "2"), n("c", "3")]);
    expect(rows.map((r) => r.entryId)).toEqual(["c", "a", "b"]);
  });

  it("deux notes d'étape d'une même séance : deux rangées, même entryId", () => {
    const rows = allNotes(bundleFixture, [
      seance({
        steps: [
          { id: "a", label: "Un", state: "done", note: "n1" },
          { id: "b", label: "Deux", state: "done", note: "n2" },
        ],
      }),
    ]);
    expect(rows.map((r) => [r.entryId, r.step, r.subject])).toEqual([
      ["s1", "a", "Un"],
      ["s1", "b", "Deux"],
    ]);
  });

  it("exercice ou séance absents du bundle : repli sur l'entrée", () => {
    const rows = allNotes(null, [
      seance({
        seance: "disparue",
        note: "n",
        steps: [{ id: "a", slug: "inconnu", label: "Vieux nom", state: "done", note: "m" }],
      }),
    ]);
    expect(rows.map((r) => r.subject)).toEqual(["disparue", "Vieux nom"]);
  });
});

describe("shortDate", () => {
  it("jour abrégé, numéro, mois abrégé", () => {
    expect(shortDate("2026-12-15")).toBe("mar. 15 déc.");
    expect(shortDate("2026-11-02")).toBe("lun. 2 nov.");
  });
});

describe("noteDays, notePreview", () => {
  const row = (date: string, subject: string, text: string): NoteRow => ({
    entryId: `${date}-${subject}`,
    date,
    subject,
    text,
  });
  it("un groupe par jour, dans l'ordre reçu", () => {
    const [a, b, c] = [
      row("2026-11-03", "X", "1"),
      row("2026-11-03", "Y", "2"),
      row("2026-11-01", "X", "3"),
    ];
    expect(noteDays([a!, b!, c!])).toEqual([
      { date: "2026-11-03", rows: [a, b] },
      { date: "2026-11-01", rows: [c] },
    ]);
  });
  it("le sujet devant le texte, sauf pour la note du jour", () => {
    expect(notePreview(row("2026-11-03", "Pompe", "arrêté à 8"))).toBe("Pompe : arrêté à 8");
    expect(notePreview(row("2026-11-03", "Note du jour", "Bien dormi"))).toBe("Bien dormi");
  });
});
