import { describe, expect, test } from "vitest";
import {
  buildJournalExport,
  isCleanStep,
  JOURNAL_FORMAT,
  JournalEntry,
  JournalExport,
  low,
  StepLog,
  toVaultLine,
  imprevuId,
  IMPREVU_REASON_TEXT,
  ActivityEntry as ActivitySchema,
  ImprevuEntry as ImprevuSchema,
  SeanceEntry as SeanceSchema,
  type ActivityEntry,
  type SeanceEntry,
} from "./journal.ts";

const planned = { sets: 3, reps: 10, rest: 60 };
const entry = (over: Partial<SeanceEntry> = {}): SeanceEntry => ({
  kind: "seance",
  id: "e1",
  date: "2026-11-26",
  startedAt: "2026-11-26T08:00:00.000Z",
  seance: "renfo",
  durationSec: 900,
  pain: 2,
  note: "",
  steps: [],
  ...over,
});
const activity = (over: Partial<ActivityEntry> = {}): ActivityEntry => ({
  kind: "activity",
  id: "a1",
  date: "2026-11-26",
  activity: "velo",
  label: "Vélo",
  ...over,
});

describe("low", () => {
  test("entier tel quel, intervalle : borne basse", () => {
    expect(low(5)).toBe(5);
    expect(low([8, 12])).toBe(8);
  });
});

describe("isCleanStep", () => {
  const base = { id: "pompes", label: "Pompes" } as const;
  test("faite à la dose prévue, sans douleur, fin ≤ 3", () => {
    expect(isCleanStep({ ...base, state: "done", planned, done: planned }, entry())).toBe(true);
  });
  test("pas propre : une série de moins", () => {
    expect(
      isCleanStep({ ...base, state: "done", planned, done: { ...planned, sets: 2 } }, entry()),
    ).toBe(false);
  });
  test("pas propre : dose faite absente alors que prévue", () => {
    expect(isCleanStep({ ...base, state: "done", planned }, entry())).toBe(false);
  });
  test("pas propre : douleur sur l'étape, ou douleur de fin 4", () => {
    const s = { ...base, state: "done", planned, done: planned } as const;
    expect(isCleanStep({ ...s, pain: 1 }, entry())).toBe(false);
    expect(isCleanStep({ ...s, pain: 0 }, entry())).toBe(false);
    expect(isCleanStep(s, entry({ pain: 4 }))).toBe(false);
    expect(isCleanStep(s, entry({ pain: 3 }))).toBe(true);
  });
  test("étape propre sans douleur de fin notée", () => {
    const s = { ...base, state: "done", planned, done: planned } as const;
    const noPain = entry();
    delete noPain.pain;
    expect(isCleanStep(s, noPain)).toBe(true);
  });
  test("pas propre : passée", () => {
    expect(isCleanStep({ ...base, state: "skipped", reason: "time" }, entry())).toBe(false);
  });
  test("propre : faite sans dose prévue", () => {
    expect(isCleanStep({ id: "libre", label: "Libre", state: "done" }, entry())).toBe(true);
  });
  test("intervalles : bornes basses comparées", () => {
    const r = { sets: 3, reps: [8, 12] as [number, number] };
    expect(isCleanStep({ ...base, state: "done", planned: r, done: r }, entry())).toBe(true);
    expect(
      isCleanStep({ ...base, state: "done", planned: r, done: { sets: 3, reps: 7 } }, entry()),
    ).toBe(false);
    expect(
      isCleanStep({ ...base, state: "done", planned: r, done: { sets: 3, reps: 9 } }, entry()),
    ).toBe(true);
  });
  test("hold et duration comparés aussi ; rest ignoré", () => {
    const p = { hold: 30, duration: 60, rest: 60 };
    expect(isCleanStep({ ...base, state: "done", planned: p, done: { hold: 20 } }, entry())).toBe(
      false,
    );
    expect(
      isCleanStep(
        { ...base, state: "done", planned: p, done: { hold: 30, duration: 60 } },
        entry(),
      ),
    ).toBe(true);
  });
});

describe("toVaultLine", () => {
  test("| et retours à la ligne neutralisés", () => {
    expect(toVaultLine(entry({ pain: 3, note: "ok | bien\nfin" }), "Renfo")).toBe(
      "| 2026-11-26 | Renfo | 3 | ok \\| bien fin |",
    );
  });
  test("ligne de vault sans douleur", () => {
    const noPain = { ...entry({ note: "ok" }), date: "2026-11-30" };
    delete (noPain as { pain?: number }).pain;
    expect(toVaultLine(noPain, "Renfo")).toBe("| 2026-11-30 | Renfo |  | ok |");
  });
  test("titre et note hostiles : une seule rangée de 4 cellules", () => {
    const l = toVaultLine(entry({ note: "a | b" }), "Nat | mer");
    expect(l.replace(/\\\|/g, "").split("|")).toHaveLength(6);
  });
});

describe("schémas", () => {
  test("refuse une douleur 11 et une clé inconnue", () => {
    expect(JournalEntry.safeParse(entry({ pain: 11 })).success).toBe(false);
    expect(JournalEntry.safeParse({ ...entry(), extra: 1 }).success).toBe(false);
    expect(JournalEntry.safeParse(entry()).success).toBe(true);
  });
  test("activité valide, activité inconnue refusée", () => {
    expect(JournalEntry.safeParse(activity()).success).toBe(true);
    expect(JournalEntry.safeParse(activity({ activity: "yoga" as never })).success).toBe(false);
  });
  test("StepLog strict, label obligatoire, raison de la liste", () => {
    const ok = { id: "pompes", label: "Pompes", state: "skipped", reason: "pain", pain: 5 };
    expect(StepLog.safeParse(ok).success).toBe(true);
    expect(StepLog.safeParse({ ...ok, extra: 1 }).success).toBe(false);
    expect(StepLog.safeParse({ ...ok, label: undefined }).success).toBe(false);
    expect(StepLog.safeParse({ ...ok, reason: "lazy" }).success).toBe(false);
  });
  test("programme est un slug optionnel", () => {
    expect(JournalEntry.safeParse(entry({ programme: "base", week: 2 })).success).toBe(true);
  });
});

describe("buildJournalExport", () => {
  test("trie par date puis startedAt, format 1, valide au schéma", () => {
    const a = entry({ id: "a", date: "2026-11-27", startedAt: "2026-11-27T07:00:00.000Z" });
    const b = entry({ id: "b", startedAt: "2026-11-26T18:00:00.000Z" });
    const c = entry({ id: "c", startedAt: "2026-11-26T08:00:00.000Z" });
    const d = activity({ id: "d", date: "2026-11-25" });
    const input = [a, b, c, d];
    const out = buildJournalExport(input, "2026-11-28T00:00:00.000Z");
    expect(out.entries.map((e) => e.id)).toEqual(["d", "c", "b", "a"]);
    expect(out.format).toBe(JOURNAL_FORMAT);
    expect(out.exportedAt).toBe("2026-11-28T00:00:00.000Z");
    expect(input.map((e) => e.id)).toEqual(["a", "b", "c", "d"]);
    expect(JournalExport.parse(out)).toEqual(out);
  });
  test("une activité sans startedAt passe avant une séance du même jour", () => {
    const s = entry({ id: "s" });
    const v = activity({ id: "v" });
    expect(buildJournalExport([s, v], "x").entries.map((e) => e.id)).toEqual(["v", "s"]);
  });
  test("JournalExport refuse un autre format", () => {
    expect(JournalExport.safeParse({ format: 3, exportedAt: "x", entries: [] }).success).toBe(
      false,
    );
  });
});

describe("ImprevuEntry", () => {
  const base = {
    kind: "imprevu",
    id: "imprevu-2026-11-20-renfo-a",
    date: "2026-11-20",
    seance: "renfo-a",
    reason: "time",
    choice: "dropped",
  };
  const ok = (e: object) => JournalEntry.safeParse({ ...base, ...e }).success;

  test("un imprévu valide parse", () => {
    expect(ok({})).toBe(true);
    expect(ok({ choice: "moved", to: "2026-11-22", progress: { done: 2, of: 5 } })).toBe(true);
    expect(ok({ choice: "replaced", replacement: "bureau" })).toBe(true);
    expect(ok({ choice: "rest", reason: "health", pain: 4 })).toBe(true);
  });

  test("to sans moved, replacement sans replaced, rest sans health : refusés", () => {
    expect(ok({ to: "2026-11-22" })).toBe(false);
    expect(ok({ choice: "moved" })).toBe(false);
    expect(ok({ replacement: "bureau" })).toBe(false);
    expect(ok({ choice: "replaced" })).toBe(false);
    expect(ok({ choice: "rest" })).toBe(false);
  });

  test("id et libellés", () => {
    expect(imprevuId("2026-11-20", "renfo-a")).toBe(base.id);
    expect(IMPREVU_REASON_TEXT.health).toBe("Santé / douleur");
  });

  test("ancien export (séance + activité) parse toujours ; replaces optionnel", () => {
    expect(JournalEntry.safeParse({ ...entry(), replaces: "renfo-a" }).success).toBe(true);
    expect(
      JournalExport.safeParse({
        format: JOURNAL_FORMAT,
        exportedAt: "x",
        entries: [entry(), { ...base, kind: "imprevu" }],
      }).success,
    ).toBe(true);
  });

  test("buildJournalExport trie un imprévu comme une activité", () => {
    const i = JournalEntry.parse(base);
    const r = buildJournalExport([entry(), i], "x");
    expect(r.entries.map((e) => e.kind)).toContain("imprevu");
  });
});

describe("format 2", () => {
  const seanceV1 = entry();
  const activityV1 = activity();
  const imprevuV1 = {
    kind: "imprevu" as const,
    id: "imprevu-2026-11-20-renfo",
    date: "2026-11-20",
    seance: "renfo",
    reason: "health" as const,
    choice: "rest" as const,
  };

  test("relit un export format 1 tel quel", () => {
    const v1 = {
      format: 1,
      exportedAt: "2026-11-29T10:00:00.000Z",
      entries: [seanceV1, activityV1, imprevuV1],
    };
    expect(JournalExport.parse(v1).entries).toEqual(v1.entries);
  });
  test("écrit le format 2", () => {
    expect(buildJournalExport([], "2026-11-30T00:00:00.000Z").format).toBe(2);
  });
  test("accepte une séance sans douleur de fin", () => {
    const e: Partial<SeanceEntry> = { ...seanceV1 };
    delete e.pain;
    expect(SeanceSchema.safeParse(e).success).toBe(true);
  });
  test("séance arrêtée : plannedSteps obligatoire", () => {
    expect(SeanceSchema.safeParse({ ...seanceV1, status: "stopped" }).success).toBe(false);
    expect(
      SeanceSchema.safeParse({ ...seanceV1, status: "stopped", plannedSteps: 9 }).success,
    ).toBe(true);
  });
  test("séance déclarée : ni étapes ni durée", () => {
    expect(SeanceSchema.safeParse({ ...seanceV1, status: "declared" }).success).toBe(false);
    expect(
      SeanceSchema.safeParse({ ...seanceV1, status: "declared", steps: [], durationSec: 0 })
        .success,
    ).toBe(true);
  });
  test("activité libre : libellé seul, durée, note, replaces", () => {
    const e = {
      kind: "activity",
      id: "a1",
      date: "2026-11-30",
      label: "Natation",
      durationMin: 40,
      note: "mer calme",
      replaces: "renfo",
    };
    expect(ActivitySchema.safeParse(e).success).toBe(true);
    expect(ActivitySchema.safeParse({ ...e, label: "   " }).success).toBe(false);
    expect(ActivitySchema.safeParse({ ...e, durationMin: 0 }).success).toBe(false);
  });
  test("imprévu sans raison", () => {
    const e = {
      kind: "imprevu",
      id: "imprevu-2026-11-30-renfo",
      date: "2026-11-30",
      seance: "renfo",
      choice: "dropped",
    };
    expect(ImprevuSchema.safeParse(e).success).toBe(true);
  });
  test("note sur une étape passée", () => {
    expect(
      StepLog.safeParse({ id: "planche", label: "Planche", state: "skipped", note: "trop dur" })
        .success,
    ).toBe(true);
  });
});
