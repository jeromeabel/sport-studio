import { describe, expect, test } from "vitest";
import { BundleSchema } from "./bundle";
import type { JournalEntry } from "./journal";
import type { DayPlan } from "./schema";
import { bundleFixture, programmeFixture as prog } from "../test/fixtures/bundle";
import { dayOf, dayStatus, mondayOf, principalItem, programmeWeek, weekDates } from "./week";

const lun: DayPlan = { items: [{ seance: "renfo", main: true }] };
const mer: DayPlan = { items: [{ activity: "marche", label: "Marche" }] };

const seanceEntry = (date: string, seance = "renfo"): JournalEntry => ({
  kind: "seance",
  id: "e1",
  date,
  startedAt: `${date}T08:00:00`,
  seance,
  durationSec: 600,
  pain: 0,
  note: "",
  steps: [],
});
const activityEntry = (date: string): JournalEntry => ({
  kind: "activity",
  id: "a1",
  date,
  activity: "marche",
  label: "Marche",
});

test("la fixture respecte BundleSchema", () => {
  expect(BundleSchema.safeParse(bundleFixture).success).toBe(true);
});

test("dayOf / mondayOf / weekDates", () => {
  expect(dayOf("2026-11-26")).toBe("jeu");
  expect(dayOf("2026-11-29")).toBe("dim");
  expect(mondayOf("2026-11-29")).toBe("2026-11-23");
  expect(mondayOf("2026-11-23")).toBe("2026-11-23");
  expect(weekDates("2026-11-26")).toEqual([
    "2026-11-23",
    "2026-11-24",
    "2026-11-25",
    "2026-11-26",
    "2026-11-27",
    "2026-11-28",
    "2026-11-29",
  ]);
});

test("changement d'heure : la semaine reste de 7 dates distinctes", () => {
  expect(weekDates("2026-10-28")).toEqual([
    "2026-10-26",
    "2026-10-27",
    "2026-10-28",
    "2026-10-29",
    "2026-10-30",
    "2026-10-31",
    "2026-11-01",
  ]);
  expect(weekDates("2026-03-25")[6]).toBe("2026-03-29");
});

describe("programmeWeek", () => {
  test("semaine 4/4 le 2026-11-26", () => {
    expect(programmeWeek(prog, "2026-11-26")).toMatchObject({ week: 4, of: 4, phase: "during" });
  });
  test("avant le début : semaine 1, phase before", () => {
    expect(programmeWeek(prog, "2026-10-28")).toMatchObject({ week: 1, phase: "before" });
  });
  test("après la fin : dernière semaine, phase after", () => {
    expect(programmeWeek(prog, "2026-12-15")).toMatchObject({ week: 4, phase: "after" });
  });
  test("la veille de la fin et le dernier jour restent dans le programme", () => {
    expect(programmeWeek(prog, "2026-11-29").phase).toBe("during");
    expect(programmeWeek(prog, "2026-11-30").phase).toBe("after");
  });
  test("le plan est celui de la semaine", () => {
    expect(programmeWeek(prog, "2026-11-09").plan.week).toBe(2);
  });
});

test("jour tenu : séance principale faite ce jour-là", () => {
  const e = [seanceEntry("2026-11-23")];
  expect(
    dayStatus({
      date: "2026-11-23",
      today: "2026-11-26",
      start: prog.start,
      plan: lun,
      entries: e,
    }),
  ).toBe("done");
});

test("séance faite un autre jour ou une autre séance : pas tenu", () => {
  const base = { date: "2026-11-23", today: "2026-11-26", start: prog.start, plan: lun };
  expect(dayStatus({ ...base, entries: [seanceEntry("2026-11-24")] })).toBe("missed");
  expect(dayStatus({ ...base, entries: [seanceEntry("2026-11-23", "autre")] })).toBe("missed");
});

test("manqué, aujourd'hui, à venir, repos", () => {
  const base = { today: "2026-11-25", start: prog.start, entries: [] };
  expect(dayStatus({ ...base, date: "2026-11-23", plan: lun })).toBe("missed");
  expect(dayStatus({ ...base, date: "2026-11-25", plan: mer })).toBe("today");
  expect(dayStatus({ ...base, date: "2026-11-30", plan: lun })).toBe("upcoming");
  expect(dayStatus({ ...base, date: "2026-11-24", plan: undefined })).toBe("rest");
  expect(dayStatus({ ...base, date: "2026-11-24", plan: { items: [] } })).toBe("rest");
});

test("activité cochée : jour tenu", () => {
  expect(
    dayStatus({
      date: "2026-11-25",
      today: "2026-11-25",
      start: prog.start,
      plan: mer,
      entries: [activityEntry("2026-11-25")],
    }),
  ).toBe("done");
});

test("jour passé avant le début du programme : jamais manqué", () => {
  expect(
    dayStatus({
      date: "2026-10-26",
      today: "2026-10-28",
      start: "2026-11-02",
      plan: lun,
      entries: [],
    }),
  ).toBe("upcoming");
});

test("aujourd'hui avant le début : reste today (Commencer permis)", () => {
  expect(
    dayStatus({
      date: "2026-10-26",
      today: "2026-10-26",
      start: "2026-11-02",
      plan: lun,
      entries: [],
    }),
  ).toBe("today");
});

test("sans programme (start null) : un jour passé est manqué", () => {
  expect(
    dayStatus({ date: "2026-11-23", today: "2026-11-25", start: null, plan: lun, entries: [] }),
  ).toBe("missed");
});

test("sans élément main : le premier élément est principal", () => {
  expect(principalItem({ items: [{ seance: "a" }, { seance: "b" }] })).toEqual({ seance: "a" });
  expect(principalItem({ items: [{ seance: "a" }, { seance: "b", main: true }] })).toEqual({
    seance: "b",
    main: true,
  });
  expect(principalItem({ items: [] })).toBeUndefined();
});
