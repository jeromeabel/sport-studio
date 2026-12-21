import { describe, expect, test } from "vitest";
import type { Bundle } from "./bundle.ts";
import { calendarMonth, calendarRange, dayDone, dayMark } from "./calendar.ts";
import type { DayCard } from "./day-card.ts";
import { imprevuId, type JournalEntry } from "./journal.ts";
import { releveEntry, RepereFrontmatter, type Repere } from "./reperes.ts";
import { bundleFixture, programmeFixture } from "../test/fixtures/bundle.ts";

const withProgramme = (start: string, weeks = 4): Bundle => ({
  ...bundleFixture,
  seances: bundleFixture.seances.map((s) => (s.slug === "renfo" ? { ...s, type: "renfo" } : s)),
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

const TODAY = "2026-11-30";
const noProgramme: Bundle = { ...bundleFixture, programme: null };
const input = (bundle: Bundle, entries: JournalEntry[] = [], today = TODAY) => ({
  bundle,
  entries,
  adjustments: [],
  today,
  session: null,
});

const seance = (date: string, over: Record<string, unknown> = {}): JournalEntry =>
  ({
    kind: "seance",
    id: `s-${date}-${over.seance ?? "renfo"}`,
    date,
    startedAt: `${date}T08:00:00`,
    seance: "renfo",
    durationSec: 40 * 60,
    note: "",
    steps: [{ id: "pompes", label: "Pompes", state: "done" }],
    ...over,
  }) as JournalEntry;
const activity = (date: string, over: Record<string, unknown> = {}): JournalEntry =>
  ({
    kind: "activity",
    id: `a-${date}`,
    date,
    label: "Karaté",
    activity: "karate",
    ...over,
  }) as JournalEntry;

describe("dayMark", () => {
  const subject = {
    kind: "seance",
    slug: "renfo",
    title: "Renfo",
    type: "renfo",
    exercises: 1,
    kit: "",
  } as const;
  const mark = (card: DayCard, held = false, entries: JournalEntry[] = []) =>
    dayMark({ card, held, date: "2026-11-02", entries, bundle: bundleFixture });

  test("états de la carte", () => {
    expect(mark({ state: "done", subject, entryId: "e", declared: false }).mark).toBe("done");
    expect(mark({ state: "planned", subject }).mark).toBe("planned");
    expect(mark({ state: "running", subject, at: 1, of: 2 }).mark).toBe("planned");
    expect(mark({ state: "stopped", subject, entryId: "e", minutes: 1, done: 1, of: 2 }).mark).toBe(
      "planned",
    );
    expect(mark({ state: "dropped", subject, imprevuId: "i" }).mark).toBe("dropped");
    expect(mark({ state: "moved", subject, imprevuId: "i", to: "2026-11-04" }).mark).toBe(
      "dropped",
    );
    expect(mark({ state: "planned", subject }).subject).toEqual({ kind: "seance", type: "renfo" });
  });

  test("arrêtée et tenue : reste planned", () => {
    const stopped = {
      state: "stopped",
      subject,
      entryId: "e",
      minutes: 1,
      done: 1,
      of: 2,
    } as const;
    expect(mark(stopped, true).mark).toBe("planned");
  });

  test("vide et tenu : done avec le sujet de l'activité du jour", () => {
    const r = mark({ state: "empty" }, true, [activity("2026-11-02")]);
    expect(r).toEqual({ mark: "done", subject: { kind: "activity", activity: "karate" } });
  });

  test("vide sans entrée : rien", () => {
    expect(mark({ state: "empty" })).toEqual({ mark: "none", subject: null });
  });
});

describe("calendarRange", () => {
  test("programme commencé aujourd'hui", () => {
    expect(calendarRange({ bundle: withProgramme(TODAY), entries: [], today: TODAY })).toEqual({
      from: "2026-11-30",
      to: "2026-12-27",
    });
  });
  test("entrée ancienne : au plus 12 semaines avant", () => {
    expect(
      calendarRange({
        bundle: withProgramme(TODAY),
        entries: [activity("2026-06-01")],
        today: TODAY,
      }),
    ).toMatchObject({ from: "2026-09-07" });
  });
  test("programme long : au plus 12 semaines après la semaine courante", () => {
    expect(calendarRange({ bundle: withProgramme(TODAY, 30), entries: [], today: TODAY })).toEqual({
      from: "2026-11-30",
      to: "2027-02-28",
    });
  });
  test("sans programme : dimanche de la semaine courante + 2 semaines", () => {
    expect(calendarRange({ bundle: noProgramme, entries: [], today: TODAY })).toEqual({
      from: "2026-11-30",
      to: "2026-12-20",
    });
  });
});

describe("calendarMonth : marques des jours", () => {
  test("une seule cellule aujourd'hui, jours passés marqués", () => {
    const a = input(withProgramme("2026-11-02"));
    const days = calendarMonth(a).weeks.flatMap((w) => w.days);
    expect(days.filter((d) => d.isToday).map((d) => d.date)).toEqual([TODAY]);
    expect(days.find((d) => d.date === "2026-11-02")?.past).toBe(true);
    expect(days.find((d) => d.date === "2026-12-01")?.mark).toBe("none"); // après la fin
  });

  test("jour passé avec imprévu : dropped", () => {
    const entries: JournalEntry[] = [
      {
        kind: "imprevu",
        id: imprevuId("2026-11-09", "renfo"),
        date: "2026-11-09",
        seance: "renfo",
        choice: "dropped",
      },
    ];
    const a = input(withProgramme("2026-11-02"), entries);
    const days = calendarMonth(a, "2026-11").weeks.flatMap((w) => w.days);
    const day = days.find((d) => d.date === "2026-11-09");
    expect(day?.mark).toBe("dropped");
  });
});

describe("calendarMonth : test prévu", () => {
  const demo: Repere = {
    ...RepereFrontmatter.parse({ label: "Test démo", kind: "nombre", paliers: [5] }),
    slug: "demo",
  };
  const base = withProgramme("2026-11-02");
  // Semaine 2, mardi = 10 novembre.
  const b: Bundle = {
    ...base,
    reperes: [demo],
    programme: { ...base.programme!, tests: [{ week: 2, day: "mar", repere: "demo" }] },
  };
  const day = (entries: JournalEntry[], date: string) =>
    calendarMonth(input(b, entries), "2026-11")
      .weeks.flatMap((w) => w.days)
      .find((d) => d.date === date)!;

  test("`test: true` le jour d'un test prévu, `false` ailleurs", () => {
    expect(day([], "2026-11-10").test).toBe(true);
    expect(day([], "2026-11-09").test).toBe(false);
    expect(day([], "2026-11-17").test).toBe(false);
  });

  test("un test noté ne change pas la marque du jour", () => {
    const noted = releveEntry({
      repere: demo,
      date: "2026-11-10",
      value: 6,
      now: "2026-11-10T08:00:00.000Z",
    });
    const without = calendarMonth(input(base), "2026-11")
      .weeks.flatMap((w) => w.days)
      .find((d) => d.date === "2026-11-10")!;
    expect(day([noted], "2026-11-10")).toMatchObject({ test: true, mark: without.mark });
  });
});

describe("dayDone", () => {
  const b = withProgramme(TODAY);
  test("séance quick exclue ; déclarée : Faite, sans détail", () => {
    const entries = [
      seance("2026-11-02", { seance: "bureau", id: "q" }),
      seance("2026-11-02", { status: "declared", durationSec: 0, steps: [], id: "d" }),
    ];
    const lines = dayDone({ date: "2026-11-02", entries, bundle: b });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ id: "d", sub: "Faite", detail: false, title: "Renfo" });
  });
  test("séance menée : minutes et détail ; arrêtée", () => {
    const l = dayDone({
      date: "2026-11-02",
      entries: [
        seance("2026-11-02"),
        seance("2026-11-02", { id: "st", status: "stopped", plannedSteps: 3, durationSec: 720 }),
      ],
      bundle: b,
    });
    expect(l.map((x) => x.sub)).toEqual(["40 min", "Arrêtée · 12 min"]);
    expect(l[0]!.detail).toBe(true);
  });
  test("activité qui remplace une séance", () => {
    const l = dayDone({
      date: "2026-11-02",
      entries: [activity("2026-11-02", { durationMin: 40, replaces: "renfo" })],
      bundle: b,
    });
    expect(l[0]).toMatchObject({
      kind: "activity",
      sub: "40 min · remplace Renfo",
      detail: false,
    });
    expect(
      dayDone({ date: "2026-11-02", entries: [activity("2026-11-02")], bundle: b })[0]!.sub,
    ).toBe("Fait");
  });
});

describe("calendarMonth", () => {
  const a = input(withProgramme("2026-11-02"));

  test("mois courant par défaut : semaines entières, jours voisins marqués `outside`", () => {
    const m = calendarMonth(a);
    expect(m.month).toBe("2026-11");
    expect(m.label).toBe("Novembre 2026");
    expect(m.weeks.map((w) => w.monday)).toEqual([
      "2026-10-26",
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
    ]);
    for (const w of m.weeks) expect(w.days).toHaveLength(7);
    expect(m.weeks[0]!.days.map((d) => d.outside)).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
      false,
    ]);
    const today = m.weeks.at(-1)!.days[0]!;
    expect(today).toMatchObject({ date: TODAY, isToday: true, outside: false });
  });

  test("mois voisins bornés par la plage du calendrier", () => {
    // Plage : du 2 novembre au 20 décembre.
    expect(calendarMonth(a)).toMatchObject({ prev: null, next: "2026-12" });
    expect(calendarMonth(a, "2026-12")).toMatchObject({
      month: "2026-12",
      label: "Décembre 2026",
      prev: "2026-11",
      next: null,
    });
  });

  test("mois hors plage ou mal écrit : le mois courant", () => {
    expect(calendarMonth(a, "2030-01").month).toBe("2026-11");
    expect(calendarMonth(a, "décembre").month).toBe("2026-11");
  });

  test("marques : les mêmes que la grille continue", () => {
    const m = calendarMonth(input(withProgramme("2026-11-02"), [seance("2026-11-02")]));
    const day = m.weeks.flatMap((w) => w.days).find((d) => d.date === "2026-11-02")!;
    expect(day.mark).toBe("done");
  });
});
