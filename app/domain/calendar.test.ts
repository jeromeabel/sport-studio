import { describe, expect, test } from "vitest";
import type { Bundle } from "./bundle.ts";
import {
  calendarList,
  calendarMonth,
  calendarRange,
  calendarWeeks,
  dayDone,
  dayMark,
  weekCap,
  type CalDay,
} from "./calendar.ts";
import type { DayCard } from "./day-card.ts";
import { imprevuId, type JournalEntry } from "./journal.ts";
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

describe("calendarWeeks", () => {
  const weeks = calendarWeeks(input(withProgramme("2026-11-02")));

  test("mois en tête de la 1re semaine et de celle qui contient un 1er", () => {
    expect(weeks.map((w) => w.monday)).toEqual([
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
    ]);
    expect(weeks.map((w) => w.monthLabel)).toEqual([
      "Novembre",
      null,
      null,
      null,
      null,
      "Décembre",
      null,
    ]);
  });

  test("lundi 30 novembre : semaine sous Novembre, pas de titre Décembre", () => {
    const nov30 = weeks.find((x) => x.monday === "2026-11-30")!;
    expect(nov30.month).toBe("2026-11");
    expect(nov30.monthLabel).toBeNull();
    const dec7 = weeks.find((x) => x.monday === "2026-12-07")!;
    expect(dec7.month).toBe("2026-12");
    expect(dec7.monthLabel).toBe("Décembre");
  });

  test("semaine à cheval : titre du mois du lundi, suivante sous le nouveau mois", () => {
    const w = calendarWeeks(input(withProgramme("2026-10-26"), [], "2026-11-02"));
    expect(w[0]).toMatchObject({ monday: "2026-10-26", month: "2026-10", monthLabel: "Octobre" });
    expect(w[0]!.days[6]!.date).toBe("2026-11-01");
    expect(w.find((x) => x.monday === "2026-11-02")!.monthLabel).toBe("Novembre");
    const autre = calendarWeeks(input(withProgramme("2026-10-12"), [], "2026-11-02"));
    expect(autre.find((x) => x.monday === "2026-10-26")!.monthLabel).toBeNull();
  });

  test("1er du mois un lundi : titre sur cette semaine", () => {
    const w = calendarWeeks(input(noProgramme, [], "2027-03-01"));
    expect(w.find((x) => x.monday === "2027-03-01")).toMatchObject({
      month: "2027-03",
      monthLabel: "Mars",
    });
  });

  test("première semaine affichée : toujours un titre", () => {
    const w = calendarWeeks(input(noProgramme)); // lundi 30 novembre, pas un premier lundi
    expect(w[0]!.monday).toBe("2026-11-30");
    expect(w[0]!.monthLabel).toBe("Novembre");
  });

  test("une seule cellule aujourd'hui, jours passés marqués", () => {
    const days = weeks.flatMap((w) => w.days);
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
    const w = calendarWeeks(input(withProgramme("2026-11-02"), entries));
    const day = w.flatMap((x) => x.days).find((d: CalDay) => d.date === "2026-11-09");
    expect(day?.mark).toBe("dropped");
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
      sub: "40 min · à la place de Renfo",
      detail: false,
    });
    expect(
      dayDone({ date: "2026-11-02", entries: [activity("2026-11-02")], bundle: b })[0]!.sub,
    ).toBe("Fait");
  });
});

describe("calendarList", () => {
  const b = withProgramme(TODAY);
  test("à venir : jours prévus après aujourd'hui, 13 jours au plus", () => {
    const { upcoming, today } = calendarList(input(b));
    expect(upcoming.map((r) => r.date)).toEqual(["2026-12-01", "2026-12-07", "2026-12-08"]);
    expect(today?.title).toBe("Renfo");
    expect(today?.sub).toContain("exercice");
  });
  test("fait : du plus récent au plus ancien ; passé prévu sans entrée absent", () => {
    const entries = [
      seance("2026-11-03", { id: "x" }),
      activity("2026-11-10"),
      seance("2026-11-20"),
    ];
    const { done } = calendarList(input(b, entries, "2026-12-01"));
    expect(done.map((r) => r.date)).toEqual(["2026-11-20", "2026-11-10", "2026-11-03"]);
    const all = calendarList(input(b, [], "2026-12-01"));
    expect(all.done).toEqual([]);
    expect(all.today?.title).toBe("Karaté");
  });
  test("mois passé : rien à venir, « Fait » de ce mois seul", () => {
    const entries = [seance("2026-10-27", { id: "o" }), seance("2026-11-03", { id: "x" })];
    const l = calendarList(
      input(b, [...entries, seance("2026-12-01", { id: "d" })], "2026-12-08"),
      "2026-11",
    );
    expect(l.upcoming).toEqual([]);
    expect(l.today).toBeNull();
    expect(l.done.map((r) => r.date)).toEqual(["2026-11-03"]);
  });
  test("mois à venir : rien de fait, les jours prévus de ce mois", () => {
    const l = calendarList(input(b, [seance("2026-11-20")], "2026-11-30"), "2026-12");
    expect(l.done).toEqual([]);
    expect(l.upcoming.length).toBeGreaterThan(3);
    expect(l.upcoming.every((r) => r.date.startsWith("2026-12"))).toBe(true);
    expect(calendarList(input(b), "2026-11")).toEqual(calendarList(input(b)));
  });
  test("aujourd'hui sans élément principal : ligne de l'entrée si tenu, sinon rien", () => {
    const WED = "2026-12-02";
    expect(calendarList(input(b, [], WED)).today).toBeNull();
    const held = calendarList(input(b, [activity(WED, { label: "Vélo", activity: "velo" })], WED));
    expect(held.today).toEqual({
      date: WED,
      title: "Vélo",
      sub: "Fait",
      subject: { kind: "activity", activity: "velo" },
    });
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

describe("weekCap", () => {
  // Semaine du lundi 30 novembre : lundi renfo, mardi karaté prévus.
  const bundle = withProgramme("2026-11-30");
  const imprevu = (over: Record<string, unknown>): JournalEntry =>
    ({
      kind: "imprevu",
      id: imprevuId("2026-11-30", "renfo"),
      date: "2026-11-30",
      seance: "renfo",
      ...over,
    }) as JournalEntry;

  test("jours tenus sur les jours prévus par le programme, futurs compris", () => {
    expect(weekCap(input(bundle))).toEqual({ held: 0, planned: 2, extra: 0 });
    expect(weekCap(input(bundle, [seance("2026-11-30")]))).toEqual({
      held: 1,
      planned: 2,
      extra: 0,
    });
  });

  test("séance arrêtée : prévue, pas tenue", () => {
    const e = seance("2026-11-30", { status: "stopped", plannedSteps: 3 });
    expect(weekCap(input(bundle, [e]))).toEqual({ held: 0, planned: 2, extra: 0 });
  });

  test("« Pas aujourd'hui » : le jour n'est plus prévu", () => {
    expect(weekCap(input(bundle, [imprevu({ choice: "dropped" })]))).toEqual({
      held: 0,
      planned: 1,
      extra: 0,
    });
  });

  test("séance reportée à un jour libre : le compte prévu ne bouge pas ; faite, elle compte", () => {
    const moved = imprevu({ choice: "moved", to: "2026-12-02" });
    expect(weekCap(input(bundle, [moved]))).toEqual({ held: 0, planned: 2, extra: 0 });
    expect(weekCap(input(bundle, [moved, seance("2026-12-02")], "2026-12-02"))).toEqual({
      held: 1,
      planned: 2,
      extra: 0,
    });
  });

  test("jour libre tenu : en plus, jamais dans le compte prévu", () => {
    const a = input(bundle, [seance("2026-11-30"), activity("2026-12-02")], "2026-12-02");
    expect(weekCap(a)).toEqual({ held: 1, planned: 2, extra: 1 });
  });

  test("sans programme, ou hors de ses semaines : rien", () => {
    expect(weekCap(input(noProgramme, [seance("2026-11-30")]))).toBeNull();
    expect(weekCap(input(withProgramme("2026-12-07")))).toBeNull();
  });
});
