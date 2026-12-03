import { describe, expect, test } from "vitest";
import { BundleSchema } from "./bundle.ts";
import { imprevuId, type ImprevuEntry, type JournalEntry } from "./journal.ts";
import type { DayPlan } from "./schema.ts";
import { bundleFixture, programmeFixture as prog } from "../test/fixtures/bundle.ts";
import {
  dayOf,
  dayStatus,
  effectiveItems,
  isItemDone,
  isPrincipalSeance,
  mondayOf,
  principalItem,
  programmeWeek,
  sameActivity,
  weekDates,
  weekKeys,
} from "./week.ts";

const lun: DayPlan = { items: [{ seance: "renfo", main: true }] };
const mer: DayPlan = { items: [{ activity: "marche", label: "Marche" }] };

const seanceEntry = (date: string, seance = "renfo", replaces?: string): JournalEntry => ({
  kind: "seance",
  id: "e1",
  date,
  startedAt: `${date}T08:00:00`,
  seance,
  ...(replaces !== undefined && { replaces }),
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
  test("dernier jour / lendemain", () => {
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
      bundle: bundleFixture,
    }),
  ).toBe("done");
});

test("séance faite un autre jour ou une autre séance : pas tenu", () => {
  const base = {
    date: "2026-11-23",
    today: "2026-11-26",
    start: prog.start,
    plan: lun,
    bundle: bundleFixture,
  };
  expect(dayStatus({ ...base, entries: [seanceEntry("2026-11-24")] })).toBe("missed");
  expect(dayStatus({ ...base, entries: [seanceEntry("2026-11-23", "autre")] })).toBe("missed");
});

test("manqué, aujourd'hui, à venir, repos", () => {
  const base = { today: "2026-11-25", start: prog.start, entries: [], bundle: bundleFixture };
  expect(dayStatus({ ...base, date: "2026-11-23", plan: lun })).toBe("missed");
  expect(dayStatus({ ...base, date: "2026-11-25", plan: mer })).toBe("today");
  expect(dayStatus({ ...base, date: "2026-11-30", plan: lun })).toBe("upcoming");
  expect(dayStatus({ ...base, date: "2026-11-24", plan: undefined })).toBe("rest");
  expect(dayStatus({ ...base, date: "2026-11-24", plan: { items: [] } })).toBe("rest");
});

test("jour de repos avec une séance ou une activité enregistrée : tenu (même règle que held.ts)", () => {
  const base = { today: "2026-11-25", start: prog.start, bundle: bundleFixture, plan: undefined };
  const date = "2026-11-24";
  expect(dayStatus({ ...base, date, entries: [seanceEntry(date, "mixte")] })).toBe("done");
  expect(dayStatus({ ...base, date, entries: [activityEntry(date)] })).toBe("done");
  expect(dayStatus({ ...base, date, entries: [seanceEntry("2026-11-23")] })).toBe("rest");
});

test("activité cochée : jour tenu", () => {
  expect(
    dayStatus({
      date: "2026-11-25",
      today: "2026-11-25",
      start: prog.start,
      plan: mer,
      entries: [activityEntry("2026-11-25")],
      bundle: bundleFixture,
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
      bundle: bundleFixture,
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
      bundle: bundleFixture,
    }),
  ).toBe("today");
});

test("sans programme (start null) : un jour passé est manqué", () => {
  expect(
    dayStatus({
      date: "2026-11-23",
      today: "2026-11-25",
      start: null,
      plan: lun,
      entries: [],
      bundle: null,
    }),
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

const imprevu = (over: Partial<ImprevuEntry> & Pick<ImprevuEntry, "date" | "seance">) =>
  ({
    kind: "imprevu",
    id: imprevuId(over.date, over.seance),
    reason: "time",
    choice: "dropped",
    ...over,
  }) as ImprevuEntry;

describe("effectiveItems", () => {
  const moved = imprevu({ date: "2026-11-23", seance: "renfo", choice: "moved", to: "2026-11-26" });

  test("sans imprévu : les éléments du programme", () => {
    expect(effectiveItems(lun, "2026-11-23", [], bundleFixture)).toEqual(lun.items);
    expect(effectiveItems(undefined, "2026-11-23", [], bundleFixture)).toEqual([]);
  });

  test("séance décalée vers un jour vide : élément principal, marquée « décalée de »", () => {
    expect(effectiveItems(undefined, "2026-11-26", [moved], bundleFixture)).toEqual([
      { seance: "renfo", main: true, movedFrom: "2026-11-23" },
    ]);
  });

  test("jour avec activité seule : la décalée passe principale, après l'activité", () => {
    const items = effectiveItems(mer, "2026-11-26", [moved], bundleFixture);
    expect(items).toEqual([...mer.items, { seance: "renfo", main: true, movedFrom: "2026-11-23" }]);
    expect(principalItem({ items })).toMatchObject({ seance: "renfo" });
  });

  test("jour avec un main au programme : la décalée reste secondaire", () => {
    const plan: DayPlan = { items: [{ activity: "marche", label: "Marche", main: true }] };
    expect(effectiveItems(plan, "2026-11-26", [moved], bundleFixture).at(-1)).toEqual({
      seance: "renfo",
      movedFrom: "2026-11-23",
    });
  });

  test("séance déjà faite au jour d'origine (elle-même ou remplacée) : pas ajoutée au jour cible", () => {
    const on = (e: JournalEntry) =>
      effectiveItems(undefined, "2026-11-26", [e, moved], bundleFixture);
    expect(on(seanceEntry("2026-11-23"))).toEqual([]);
    expect(on(seanceEntry("2026-11-23", "douce", "renfo"))).toEqual([]);
    expect(on(seanceEntry("2026-11-24"))).toHaveLength(1);
  });

  test("activité faite à la place au jour d'origine : la séance décalée arrive quand même (R10)", () => {
    const act: JournalEntry = {
      kind: "activity",
      id: "a-r",
      date: "2026-11-23",
      label: "Footing",
      replaces: "renfo",
    };
    expect(effectiveItems(undefined, "2026-11-26", [act, moved], bundleFixture)).toEqual([
      { seance: "renfo", main: true, movedFrom: "2026-11-23" },
    ]);
  });

  test("autre jour, autre choix, séance absente du bundle ou bundle nul : ignorée", () => {
    const gone = imprevu({
      date: "2026-11-23",
      seance: "absente",
      choice: "moved",
      to: "2026-11-26",
    });
    expect(effectiveItems(undefined, "2026-11-27", [moved], bundleFixture)).toEqual([]);
    expect(effectiveItems(undefined, "2026-11-26", [gone], bundleFixture)).toEqual([]);
    expect(effectiveItems(undefined, "2026-11-26", [moved], null)).toEqual([]);
    expect(
      effectiveItems(
        undefined,
        "2026-11-26",
        [imprevu({ date: "2026-11-23", seance: "renfo" })],
        bundleFixture,
      ),
    ).toEqual([]);
  });
});

test("isItemDone : séance faite ou remplacée", () => {
  const replaced = seanceEntry("2026-11-23", "mixte", "renfo");
  expect(isItemDone({ seance: "renfo" }, "2026-11-23", [replaced])).toBe(true);
  expect(isItemDone({ seance: "mixte" }, "2026-11-23", [replaced])).toBe(true);
  expect(isItemDone({ seance: "renfo" }, "2026-11-24", [replaced])).toBe(false);
});

describe("dayStatus avec imprévu", () => {
  const base = {
    date: "2026-11-23",
    today: "2026-11-26",
    start: prog.start,
    plan: lun,
    bundle: bundleFixture,
  };

  test("repos santé : changé, plus tenu", () => {
    const e = [imprevu({ date: "2026-11-23", seance: "renfo", choice: "rest", reason: "health" })];
    expect(dayStatus({ ...base, entries: e })).toBe("changed");
  });

  test("pas aujourd'hui sans raison : changé, jamais manqué", () => {
    const e = [imprevu({ date: "2026-11-23", seance: "renfo", choice: "dropped" })];
    expect(dayStatus({ ...base, today: "2026-11-30", entries: [e[0]!] })).toBe("changed");
  });

  test("activité faite à la place de la séance du jour : jour fait", () => {
    const e: JournalEntry[] = [
      {
        kind: "activity",
        id: "a",
        date: "2026-11-23",
        label: "Footing",
        activity: "footing",
        replaces: "renfo",
      },
    ];
    expect(dayStatus({ ...base, entries: e })).toBe("done");
    expect(isItemDone({ seance: "renfo" }, "2026-11-23", e)).toBe(true);
  });

  const stoppedEntry = (seance = "renfo", replaces?: string, id = "e1") =>
    ({
      ...seanceEntry("2026-11-23", seance, replaces),
      id,
      status: "stopped",
      plannedSteps: 9,
    }) as JournalEntry;

  test("séance arrêtée seule : jour non tenu", () => {
    const e = [stoppedEntry()];
    expect(dayStatus({ ...base, entries: e })).toBe("missed");
    expect(dayStatus({ ...base, today: "2026-11-23", entries: e })).toBe("today");
    expect(isItemDone({ seance: "renfo" }, "2026-11-23", e)).toBe(false);
  });

  test("séance déclarée : jour fait", () => {
    const declared = {
      ...seanceEntry("2026-11-23"),
      status: "declared",
      durationSec: 0,
    } as JournalEntry;
    expect(dayStatus({ ...base, entries: [declared] })).toBe("done");
  });

  test("séance arrêtée puis séance complète : jour fait", () => {
    const e = [stoppedEntry(), seanceEntry("2026-11-23")];
    expect(dayStatus({ ...base, entries: e })).toBe("done");
  });

  test("séance arrêtée puis activité `replaces` : faite ; séance arrêtée à la place d'une activité : non", () => {
    const activity: JournalEntry = {
      kind: "activity",
      id: "a",
      date: "2026-11-23",
      label: "Footing",
      activity: "footing",
      replaces: "renfo",
    };
    expect(isItemDone({ seance: "renfo" }, "2026-11-23", [stoppedEntry(), activity])).toBe(true);
    expect(
      isItemDone(
        { activity: "marche", label: "Marche" },
        "2026-11-23",
        [stoppedEntry("renfo", "marche")],
      ),
    ).toBe(false);
  });

  test("séance arrêtée à la place de la séance prévue : pas faite", () => {
    const e = [stoppedEntry("mixte", "renfo")];
    expect(isItemDone({ seance: "renfo" }, "2026-11-23", e)).toBe(false);
    expect(dayStatus({ ...base, entries: e })).toBe("missed");
  });

  describe("jour libre", () => {
    const free = { ...base, date: "2026-11-24", plan: undefined };
    const pause = (id: string) =>
      ({
        ...seanceEntry("2026-11-24", "bureau"),
        id,
        status: "declared",
        durationSec: 0,
      }) as JournalEntry;
    test("trois pauses bureau ne le tiennent pas", () => {
      expect(dayStatus({ ...free, entries: [pause("p1"), pause("p2"), pause("p3")] })).toBe("rest");
    });
    test("pause bureau + séance arrêtée ne le tiennent pas", () => {
      const stopped = {
        ...seanceEntry("2026-11-24", "renfo"),
        id: "s2",
        status: "stopped",
        plannedSteps: 9,
      } as JournalEntry;
      expect(dayStatus({ ...free, entries: [pause("p1"), stopped] })).toBe("rest");
    });
    test("bundle absent : toute séance compte", () => {
      expect(dayStatus({ ...free, bundle: null, entries: [pause("p1")] })).toBe("done");
    });
  });

  test("laissée, décalée ou remplacée non faite : changé, jamais manqué", () => {
    for (const e of [
      imprevu({ date: "2026-11-23", seance: "renfo", choice: "dropped" }),
      imprevu({ date: "2026-11-23", seance: "renfo", choice: "moved", to: "2026-11-27" }),
      imprevu({ date: "2026-11-23", seance: "renfo", choice: "replaced", replacement: "mixte" }),
    ]) {
      expect(dayStatus({ ...base, entries: [e] })).toBe("changed");
      expect(dayStatus({ ...base, today: "2026-11-23", entries: [e] })).toBe("changed");
    }
  });

  test("remplacement fait : jour tenu", () => {
    const e = [
      imprevu({ date: "2026-11-23", seance: "renfo", choice: "replaced", replacement: "mixte" }),
      seanceEntry("2026-11-23", "mixte", "renfo"),
    ];
    expect(dayStatus({ ...base, entries: e })).toBe("done");
  });

  test("jour qui reçoit la séance décalée : à venir, puis tenu une fois faite", () => {
    const moved = imprevu({
      date: "2026-11-23",
      seance: "renfo",
      choice: "moved",
      to: "2026-11-27",
    });
    const target = { ...base, date: "2026-11-27", plan: undefined };
    expect(dayStatus({ ...target, entries: [moved] })).toBe("upcoming");
    expect(dayStatus({ ...target, entries: [moved, seanceEntry("2026-11-27")] })).toBe("done");
  });

  test("décalée vers jeudi puis bundle sans cette séance : jeudi au repos, sans erreur", () => {
    const moved = imprevu({
      date: "2026-11-23",
      seance: "renfo",
      choice: "moved",
      to: "2026-11-26",
    });
    const b = {
      ...bundleFixture,
      seances: bundleFixture.seances.filter((s) => s.slug !== "renfo"),
    };
    expect(
      dayStatus({ ...base, date: "2026-11-26", plan: undefined, entries: [moved], bundle: b }),
    ).toBe("rest");
  });
});

describe("isPrincipalSeance", () => {
  const moved = imprevu({ date: "2026-11-23", seance: "renfo", choice: "moved", to: "2026-11-26" });

  test("élément principal du jour au programme", () => {
    expect(isPrincipalSeance(bundleFixture, "2026-11-23", [], "renfo")).toBe(true);
    expect(isPrincipalSeance(bundleFixture, "2026-11-23", [], "mixte")).toBe(false);
    expect(isPrincipalSeance(bundleFixture, "2026-11-24", [], "renfo")).toBe(false);
  });

  test("séance décalée vers ce jour : principale ce jour-là", () => {
    expect(isPrincipalSeance(bundleFixture, "2026-11-26", [moved], "renfo")).toBe(true);
  });

  test("sans programme : jamais", () => {
    const b = { ...bundleFixture, programme: null };
    expect(isPrincipalSeance(b, "2026-11-23", [], "renfo")).toBe(false);
  });
});

describe("weekKeys", () => {
  test("une clé par jour à élément principal ; le reste compté comme optionnel", () => {
    const days = {
      lun: {
        items: [
          { seance: "renfo", main: true },
          { activity: "marche" as const, label: "Marche" },
        ],
      },
      mer: mer,
    };
    const b = {
      ...bundleFixture,
      programme: { ...prog, schedule: prog.schedule.map((w) => ({ ...w, days })) },
    };
    const r = weekKeys({ bundle: b, entries: [seanceEntry("2026-11-23")], today: "2026-11-25" });
    expect(r.keys).toEqual([
      { date: "2026-11-23", item: { seance: "renfo", main: true }, done: true },
      { date: "2026-11-25", item: { activity: "marche", label: "Marche" }, done: false },
    ]);
    expect(r.optional).toBe(1);
  });

  test("séance décalée vers un jour de repos : elle y devient la clé", () => {
    const moved: ImprevuEntry = {
      kind: "imprevu",
      id: imprevuId("2026-11-23", "renfo"),
      date: "2026-11-23",
      seance: "renfo",
      reason: "time",
      choice: "moved",
      to: "2026-11-27",
    };
    const r = weekKeys({ bundle: bundleFixture, entries: [moved], today: "2026-11-23" });
    expect(r.keys.map((k) => k.date)).toEqual(["2026-11-23", "2026-11-25", "2026-11-27"]);
    expect(r.keys[2]!.item).toMatchObject({ seance: "renfo", movedFrom: "2026-11-23" });
  });

  test("avant le début du programme : aucune clé", () => {
    const later = { ...bundleFixture, programme: { ...prog, start: "2026-11-09" } };
    expect(weekKeys({ bundle: later, entries: [], today: "2026-11-04" })).toEqual({
      keys: [],
      optional: 0,
    });
  });

  test("clé tenue par séance légère `replaces` : cochée ; repos santé : non", () => {
    const rest: ImprevuEntry = {
      kind: "imprevu",
      id: imprevuId("2026-11-23", "renfo"),
      date: "2026-11-23",
      seance: "renfo",
      reason: "health",
      choice: "rest",
    };
    const keyDone = (entries: JournalEntry[]) =>
      weekKeys({ bundle: bundleFixture, entries, today: "2026-11-25" }).keys[0]!.done;
    expect(keyDone([rest])).toBe(false);
    expect(keyDone([seanceEntry("2026-11-23", "mixte", "renfo")])).toBe(true);
    expect(keyDone([seanceEntry("2026-11-23", "mixte")])).toBe(false);
  });

  test("sans programme : aucune clé", () => {
    const r = weekKeys({
      bundle: { ...bundleFixture, programme: null },
      entries: [],
      today: "2026-11-25",
    });
    expect(r).toEqual({ keys: [], optional: 0 });
  });
});

describe("isItemDone : activité principale remplacée", () => {
  const item = { activity: "karate", label: "Karaté", main: true } as const;
  test("séance faite avec replaces = activité : faite", () => {
    const e = seanceEntry("2026-12-01", "souplesse", "karate");
    expect(isItemDone(item, "2026-12-01", [e])).toBe(true);
  });
  test("séance arrêtée à la place : pas faite", () => {
    const e = {
      ...seanceEntry("2026-12-01", "souplesse", "karate"),
      status: "stopped",
    } as JournalEntry;
    expect(isItemDone(item, "2026-12-01", [e])).toBe(false);
  });
});

describe("sameActivity", () => {
  test("élément avec activité : même activité seulement", () => {
    const item = { activity: "marche", label: "Marche" } as const;
    expect(sameActivity({ activity: "marche", label: "Balade" }, item)).toBe(true);
    expect(sameActivity({ activity: "velo", label: "Marche" }, item)).toBe(false);
    expect(sameActivity({ label: "Marche" }, item)).toBe(false);
  });
  test("sans activité : même libellé seulement (Yoga ≠ Natation)", () => {
    expect(sameActivity({ label: "Yoga" }, { label: "Yoga" })).toBe(true);
    expect(sameActivity({ label: "Natation" }, { label: "Yoga" })).toBe(false);
  });
  test("isItemDone : deux entrées libres le même jour ne cochent pas une activité prévue", () => {
    const free = (label: string): JournalEntry =>
      ({ kind: "activity", id: `a-${label}`, date: "2026-12-01", label }) as JournalEntry;
    const item = { activity: "marche", label: "Marche" } as const;
    expect(isItemDone(item, "2026-12-01", [free("Yoga"), free("Natation")])).toBe(false);
  });
});
