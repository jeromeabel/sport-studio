import { describe, expect, it } from "vitest";
import { bundleFixture as b } from "../test/fixtures/bundle.ts";
import { celebrationOf } from "./celebrate.ts";
import { dayNoteEntry, dayNoteId, markRemoved } from "./gestures.ts";
import { isHeldDay } from "./held.ts";
import {
  buildJournalExport,
  isLive,
  JournalEntry,
  liveEntries,
  NoteEntry,
  ReleveEntry,
} from "./journal.ts";
import { entryToNote, mergeJournal, noteFileName, noteToEntry } from "./journal-note.ts";
import { buildReview, reviewText } from "./revue.ts";
import { dayStatus } from "./week.ts";

const T1 = "2026-11-03T08:00:00.000Z";
const T2 = "2026-11-03T09:00:00.000Z";
const note = (text: string, now = T1) => dayNoteEntry({ date: "2026-11-03", text, now });

describe("NoteEntry", () => {
  it("valide, champ inconnu refusé", () => {
    expect(NoteEntry.safeParse(note("bonne journée")).success).toBe(true);
    expect(NoteEntry.safeParse({ ...note("x"), extra: 1 }).success).toBe(false);
    expect(JournalEntry.safeParse(note("x")).success).toBe(true);
  });
  it("un ancien relevé sans unit reste lisible", () => {
    const old = {
      kind: "releve",
      id: "releve-2026-11-03-x",
      date: "2026-11-03",
      repere: "x",
      label: "X",
      value: 3,
      text: "3",
    };
    expect(ReleveEntry.safeParse(old).success).toBe(true);
    expect(ReleveEntry.safeParse({ ...old, unit: "temps", removed: true }).success).toBe(true);
    expect(ReleveEntry.safeParse({ ...old, unit: "autre" }).success).toBe(false);
  });
});

describe("dayNoteEntry / markRemoved", () => {
  it("note pleine : texte rogné, id du jour", () => {
    expect(note("  salut  ")).toEqual({
      kind: "note",
      id: dayNoteId("2026-11-03"),
      date: "2026-11-03",
      text: "salut",
      updatedAt: T1,
    });
  });
  it("texte vide : effacée", () => {
    expect(note("   ")).toMatchObject({ text: "", removed: true });
  });
  it("réécrite après effacement : vivante, même id", () => {
    const gone = note("");
    const back = note("de retour", T2);
    expect(back.id).toBe(gone.id);
    expect(back.removed).toBeUndefined();
    expect(isLive(back)).toBe(true);
    expect(isLive(gone)).toBe(false);
  });
  it("markRemoved garde l'entrée, change l'âge", () => {
    const e = markRemoved(note("a"), T2);
    expect(e).toMatchObject({ id: "note-2026-11-03", text: "a", removed: true, updatedAt: T2 });
  });
  it("liveEntries écarte les notes et relevés effacés, pas les autres", () => {
    const act: JournalEntry = {
      kind: "activity",
      id: "a",
      date: "2026-11-03",
      activity: "marche",
      label: "Marche",
    };
    expect(liveEntries([act, note("a"), markRemoved(note("b"), T2)]).map((e) => e.kind)).toEqual([
      "activity",
      "note",
    ]);
  });
});

describe("fusion", () => {
  it("la plus récente l'emporte dans les deux sens", () => {
    const a = note("avant", T1);
    const c = note("après", T2);
    expect(mergeJournal([a], [c]).updated).toEqual([c]);
    const r = mergeJournal([c], [a]);
    expect(r.updated).toEqual([]);
    expect(r.same).toBe(1);
  });
  it("l'effacement se propage, un vieil export ne ressuscite rien", () => {
    const live = note("a", T1);
    const gone = markRemoved(live, T2);
    expect(mergeJournal([live], [gone]).updated).toEqual([gone]);
    expect(mergeJournal([gone], [live]).updated).toEqual([]);
  });
  it("à âge égal, l'effacement l'emporte", () => {
    const live = note("a", T1);
    const gone = { ...markRemoved(live, T1) };
    expect(mergeJournal([live], [gone]).updated).toEqual([gone]);
    expect(mergeJournal([gone], [live]).updated).toEqual([]);
  });
});

describe("notes Markdown", () => {
  it("nom de fichier", () => {
    expect(noteFileName(note("a"))).toBe("2026-11-03-note.md");
  });
  it("aller-retour d'une note", () => {
    const e = note("une ligne\nsuite");
    const md = entryToNote(e);
    expect(md).toContain("une ligne\nsuite");
    expect(noteToEntry(md)).toEqual(e);
  });
  it("une entrée effacée garde son fichier, marquée", () => {
    const e = markRemoved(note("a"), T2);
    const md = entryToNote(e);
    expect(md).toContain("removed: true");
    expect(md).toContain("(effacé)");
    expect(noteToEntry(md)).toEqual(e);
  });
  it("relevé effacé : aller-retour", () => {
    const e: JournalEntry = {
      kind: "releve",
      id: "releve-2026-11-03-x",
      date: "2026-11-03",
      repere: "x",
      label: "X",
      value: 3,
      text: "3",
      unit: "nombre",
      updatedAt: T2,
      removed: true,
    };
    const md = entryToNote(e);
    expect(md).toContain("(effacé)");
    expect(noteToEntry(md)).toEqual(e);
  });
  it("export : l'effacement est écrit", () => {
    const e = markRemoved(note("a"), T2);
    expect(buildJournalExport([e], T2).entries).toEqual([e]);
  });
});

describe("une note n'est ni séance ni jour tenu", () => {
  const p = b.programme!;
  const date = p.start;
  const n = dayNoteEntry({ date, text: "bof", now: T1 });
  it("revue : pas de séance, note dans la section Notes", () => {
    const r = buildReview({
      bundle: b,
      entries: [n],
      period: { kind: "semaine", from: date, to: date },
    });
    expect(r.seances.done).toBe(0);
    expect(r.notes).toEqual([{ date, what: "Note du jour", note: "bof" }]);
    expect(reviewText(r, (s) => s)).toContain("Note du jour : « bof »");
  });
  it("revue : une note effacée est ignorée", () => {
    const r = buildReview({
      bundle: b,
      entries: [markRemoved(n, T2)],
      period: { kind: "semaine", from: date, to: date },
    });
    expect(r.notes).toEqual([]);
  });
  it("état du jour, jour tenu et fête inchangés", () => {
    const base = { date, today: date, start: null, plan: undefined, bundle: b };
    expect(dayStatus({ ...base, entries: [n] })).toBe(dayStatus({ ...base, entries: [] }));
    expect(isHeldDay(date, [n], b)).toBe(isHeldDay(date, [], b));
    expect(celebrationOf({ bundle: b, entries: [n], id: n.id, today: date })).toBeNull();
  });
});
