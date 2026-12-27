import { describe, expect, test } from "vitest";
import type { Bundle } from "./bundle.ts";
import { imprevuId, type ImprevuEntry, type JournalEntry } from "./journal.ts";
import { bundleFixture, programmeFixture } from "../test/fixtures/bundle.ts";
import { buildReview, reviewPeriod } from "./revue.ts";
import {
  heldExtraText,
  heldMonth,
  heldMonthText,
  heldWeek,
  heldWeekText,
  isHeldDay,
} from "./held.ts";

// Programme de la fixture : du lundi 2026-11-02, 4 semaines ; lun = renfo (clé), mer = marche.
const b = bundleFixture;

let n = 0;
const seance = (date: string, slug = "renfo", replaces?: string): JournalEntry => ({
  kind: "seance",
  id: `s${n++}`,
  date,
  startedAt: `${date}T08:00:00`,
  seance: slug,
  ...(replaces !== undefined && { replaces }),
  durationSec: 600,
  pain: 0,
  note: "",
  steps: [],
});
const marche = (date: string): JournalEntry => ({
  kind: "activity",
  id: `a${n++}`,
  date,
  activity: "marche",
  label: "Marche",
});
const imprevu = (
  date: string,
  o: Pick<ImprevuEntry, "reason" | "choice"> & Partial<ImprevuEntry>,
): ImprevuEntry => ({ kind: "imprevu", id: imprevuId(date, "renfo"), date, seance: "renfo", ...o });

describe("isHeldDay", () => {
  test("clé faite → tenu ; clé pas faite → non", () => {
    expect(isHeldDay("2026-11-23", [seance("2026-11-23")], b)).toBe(true);
    expect(isHeldDay("2026-11-23", [], b)).toBe(false);
  });

  test("une autre séance faite à la place de la clé, sans imprévu, ne compte pas", () => {
    expect(isHeldDay("2026-11-23", [seance("2026-11-23", "mixte")], b)).toBe(false);
  });

  test("séance légère faite avec `replaces` → tenu", () => {
    expect(isHeldDay("2026-11-23", [seance("2026-11-23", "mixte", "renfo")], b)).toBe(true);
  });

  test("repos santé → plus tenu ; laisser tomber → non", () => {
    expect(
      isHeldDay("2026-11-23", [imprevu("2026-11-23", { reason: "health", choice: "rest" })], b),
    ).toBe(false);
    expect(
      isHeldDay("2026-11-23", [imprevu("2026-11-23", { reason: "time", choice: "dropped" })], b),
    ).toBe(false);
  });

  test("séance décalée : l'origine ne compte pas, la cible compte quand elle y est faite", () => {
    const moved = imprevu("2026-11-23", { reason: "time", choice: "moved", to: "2026-11-24" });
    const entries = [moved, seance("2026-11-24")];
    expect(isHeldDay("2026-11-23", entries, b)).toBe(false);
    expect(isHeldDay("2026-11-24", entries, b)).toBe(true);
    expect(isHeldDay("2026-11-24", [moved], b)).toBe(false);
  });

  test("séance arrêtée seule : le jour n'est pas tenu", () => {
    const stopped = { ...seance("2026-11-23"), status: "stopped", plannedSteps: 9 } as JournalEntry;
    expect(isHeldDay("2026-11-23", [stopped], b)).toBe(false);
    expect(
      heldWeek({ bundle: b, entries: [stopped], date: "2026-11-25", today: "2026-11-25" }).held,
    ).toBe(0);
  });

  test("séance `daily` seule un jour sans élément principal → tenu ; `quick` seule → non", () => {
    const withDaily: Bundle = {
      ...b,
      seances: [
        ...b.seances,
        {
          slug: "matin",
          title: "Matin",
          daily: true,
          phases: b.seances.find((s) => s.slug === "bureau")!.phases,
        },
      ],
    };
    expect(isHeldDay("2026-11-24", [seance("2026-11-24", "matin")], withDaily)).toBe(true);
    expect(isHeldDay("2026-11-24", [seance("2026-11-24", "bureau")], withDaily)).toBe(false);
  });

  test("activité principale cochée « Fait » → tenu", () => {
    expect(isHeldDay("2026-11-25", [marche("2026-11-25")], b)).toBe(true);
    expect(isHeldDay("2026-11-25", [], b)).toBe(false);
  });

  test("jour de repos : tenu si une séance ou une activité y est enregistrée", () => {
    expect(isHeldDay("2026-11-24", [seance("2026-11-24", "mixte")], b)).toBe(true);
    expect(isHeldDay("2026-11-24", [marche("2026-11-24")], b)).toBe(true);
    expect(isHeldDay("2026-11-24", [], b)).toBe(false);
    const reposSante = imprevu("2026-11-24", { reason: "health", choice: "rest" });
    expect(isHeldDay("2026-11-24", [reposSante], b)).toBe(false);
  });

  test("avant le début du programme : pas de clé, une séance compte", () => {
    const later: Bundle = { ...b, programme: { ...programmeFixture, start: "2026-11-09" } };
    expect(isHeldDay("2026-11-02", [], later)).toBe(false);
    expect(isHeldDay("2026-11-02", [seance("2026-11-02", "mixte")], later)).toBe(true);
    expect(isHeldDay("2026-11-03", [seance("2026-11-03", "mixte")], later)).toBe(true);
  });

  test("hors programme, un élément décalé là et pas fait ne cache pas la séance faite", () => {
    const later: Bundle = { ...b, programme: { ...programmeFixture, start: "2026-11-09" } };
    const moved = imprevu("2026-11-02", { choice: "moved", to: "2026-11-03" });
    expect(isHeldDay("2026-11-03", [moved, seance("2026-11-03", "mixte")], later)).toBe(true);
    expect(isHeldDay("2026-11-03", [moved, seance("2026-11-03")], later)).toBe(true);
    expect(isHeldDay("2026-11-03", [moved], later)).toBe(false);
  });

  test("après la fin du programme, un jour sans entrée n'est pas tenu et une activité le tient", () => {
    // Fini le 2026-11-29. Lundi 2026-12-07 : l'ancienne semaine répétée avait renfo pour clé.
    expect(isHeldDay("2026-12-07", [], b)).toBe(false);
    expect(isHeldDay("2026-12-07", [marche("2026-12-07")], b)).toBe(true);
  });

  test("sans programme : tenu si une séance ou une activité y est enregistrée", () => {
    const none: Bundle = { ...b, programme: null };
    expect(isHeldDay("2026-11-23", [seance("2026-11-23", "mixte")], none)).toBe(true);
    expect(isHeldDay("2026-11-23", [], none)).toBe(false);
    expect(isHeldDay("2026-11-23", [seance("2026-11-23")], null)).toBe(true);
  });
});

// Programme à deux jours prévus : lundi renfo, mardi karaté, 4 semaines.
const withProgramme = (start: string, weeks = 4): Bundle => ({
  ...b,
  programme: {
    ...programmeFixture,
    start,
    weeks,
    schedule: programmeFixture.schedule
      .filter((w) => w.week <= weeks)
      .map((w) => ({
        ...w,
        days: {
          lun: { items: [{ seance: "renfo", main: true }] },
          mar: { items: [{ activity: "karate", label: "Karaté", main: true }] },
        },
      })),
  },
});
const karate = (date: string): JournalEntry => ({
  kind: "activity",
  id: `k${n++}`,
  date,
  activity: "karate",
  label: "Karaté",
});

describe("heldWeek", () => {
  // Semaine du lundi 30 novembre.
  const bundle = withProgramme("2026-11-30");
  const week = (entries: JournalEntry[] = [], today = "2026-11-30", date = today) =>
    heldWeek({ bundle, entries, date, today });
  const move = (to: string): ImprevuEntry =>
    imprevu("2026-11-30", { reason: "time", choice: "moved", to });

  test("jours tenus sur prévus, jours à venir compris", () => {
    expect(week()).toEqual({ held: 0, planned: 2, extra: 0 });
    expect(week([seance("2026-11-30")])).toEqual({ held: 1, planned: 2, extra: 0 });
  });

  test("n'importe quel jour de la semaine donne la même semaine", () => {
    const entries = [seance("2026-11-30")];
    expect(week(entries, "2026-12-03", "2026-12-06")).toEqual(week(entries, "2026-12-03"));
  });

  test("séance arrêtée : prévue, pas tenue", () => {
    const stopped = { ...seance("2026-11-30"), status: "stopped", plannedSteps: 3 } as JournalEntry;
    expect(week([stopped])).toEqual({ held: 0, planned: 2, extra: 0 });
  });

  test("« Pas aujourd'hui » sort le jour du prévu", () => {
    const dropped = imprevu("2026-11-30", { reason: "time", choice: "dropped" });
    expect(week([dropped])).toEqual({ held: 0, planned: 1, extra: 0 });
  });

  test("séance décalée du lundi au mercredi : prévue une fois, tenue au jour d'arrivée", () => {
    expect(week([move("2026-12-02")])).toEqual({ held: 0, planned: 2, extra: 0 });
    const done = week([move("2026-12-02"), seance("2026-12-02")], "2026-12-02");
    expect(done).toEqual({ held: 1, planned: 2, extra: 0 });
  });

  test("séance décalée à la semaine suivante : ne compte plus dans celle-ci", () => {
    expect(week([move("2026-12-09")])).toEqual({ held: 0, planned: 1, extra: 0 });
    const next = heldWeek({
      bundle,
      entries: [move("2026-12-09")],
      date: "2026-12-09",
      today: "2026-12-09",
    });
    expect(next.planned).toBe(3);
  });

  test("jour libre tenu : en plus, jamais dans le compte prévu", () => {
    const entries = [seance("2026-11-30"), seance("2026-12-02", "mixte")];
    expect(week(entries, "2026-12-02")).toEqual({ held: 1, planned: 2, extra: 1 });
  });

  test("aucun jour futur n'est tenu", () => {
    const entries = [seance("2026-11-30"), karate("2026-12-01"), marche("2026-12-03")];
    expect(week(entries, "2026-11-30")).toEqual({ held: 1, planned: 2, extra: 0 });
  });

  test("sans programme (ou hors de ses semaines) : planned null, tous les jours tenus", () => {
    const none: Bundle = { ...b, programme: null };
    const entries = [seance("2026-11-30"), marche("2026-12-02")];
    expect(heldWeek({ bundle: none, entries, date: "2026-12-02", today: "2026-12-02" })).toEqual({
      held: 2,
      planned: null,
      extra: 0,
    });
    expect(
      heldWeek({ bundle: null, entries, date: "2026-12-02", today: "2026-12-02" }).planned,
    ).toBeNull();
    const late = withProgramme("2026-12-07");
    expect(heldWeek({ bundle: late, entries, date: "2026-12-02", today: "2026-12-02" })).toEqual({
      held: 2,
      planned: null,
      extra: 0,
    });
  });

  test("semaine à cheval sur deux mois", () => {
    const entries = [seance("2026-11-30"), karate("2026-12-01")];
    expect(week(entries, "2026-12-01")).toEqual({ held: 2, planned: 2, extra: 0 });
  });

  test("même chiffre à l'écran et dans la revue", () => {
    const entries = [seance("2026-11-30"), seance("2026-12-02", "mixte")];
    const today = "2026-12-02";
    const w = week(entries, today);
    const r = buildReview({ entries, bundle, period: reviewPeriod("semaine", today, today) });
    expect([r.held, r.heldPlanned, r.heldExtra]).toEqual([w.held, w.planned, w.extra]);
  });
});

describe("heldMonth", () => {
  test("tous les jours tenus du 1er à aujourd'hui, sans futur ni autre mois", () => {
    const entries = [
      seance("2026-11-02"),
      marche("2026-11-04"),
      seance("2026-11-16"),
      seance("2026-11-23"),
      marche("2026-11-25"),
      seance("2026-10-26"),
    ];
    const a = { bundle: b, entries, month: "2026-11" };
    expect(heldMonth({ ...a, today: "2026-11-25" })).toBe(5);
    expect(heldMonth({ ...a, today: "2026-11-24" })).toBe(4);
    expect(heldMonth({ ...a, today: "2026-12-20" })).toBe(5);
    expect(heldMonth({ ...a, month: "2026-10", today: "2026-12-20" })).toBe(1);
  });
});

test("textes : pluriel, singulier, sans prévu, en plus, mois", () => {
  expect(heldWeekText({ held: 1, planned: 4, extra: 0 })).toBe("1 jour tenu sur 4 prévus");
  expect(heldWeekText({ held: 2, planned: 1, extra: 0 })).toBe("2 jours tenus sur 1 prévu");
  expect(heldWeekText({ held: 3, planned: null, extra: 0 })).toBe("3 jours tenus");
  expect(heldExtraText({ held: 1, planned: 2, extra: 2 })).toBe("Et 2 jours en plus");
  expect(heldExtraText({ held: 1, planned: 2, extra: 1 })).toBe("Et 1 jour en plus");
  expect(heldExtraText({ held: 1, planned: 2, extra: 0 })).toBeNull();
  expect(heldMonthText(6)).toBe("6 jours tenus");
  expect(heldMonthText(1)).toBe("1 jour tenu");
});
