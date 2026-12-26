import { describe, expect, test } from "vitest";
import type { Bundle } from "./bundle.ts";
import {
  cardReplaces,
  cardMinutes,
  cardStatus,
  cardSession,
  dayCard,
  cardSummary,
  type DayCard,
} from "./day-card.ts";
import { buildPlan } from "./player.ts";
import { imprevuId, type ImprevuEntry, type JournalEntry } from "./journal.ts";
import { bundleFixture, programmeFixture } from "../test/fixtures/bundle.ts";

const steps = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `s${i + 1}`,
    slug: "gainage",
    label: `Étape ${i + 1}`,
    dose: { hold: 30 },
  }));

const bundle: Bundle = {
  ...bundleFixture,
  exos: [
    ...bundleFixture.exos,
    {
      slug: "gainage",
      name: "Gainage",
      type: "renfo",
      zones: [],
      equipment: ["matelas"],
      cues: [],
      postures: [],
    },
  ],
  seances: [
    ...bundleFixture.seances.filter((s) => s.slug !== "renfo"),
    {
      slug: "renfo",
      title: "Renfo",
      type: "renfo",
      minutes: 35,
      phases: [{ title: "Corps", steps: steps(9) }],
    },
    {
      slug: "legere",
      title: "Légère",
      light: true,
      variantOf: "renfo",
      minutes: 10,
      phases: [{ title: "Corps", steps: [{ id: "a", label: "A" }] }],
    },
  ],
  programme: {
    ...programmeFixture,
    schedule: programmeFixture.schedule.map((w) => ({
      ...w,
      days: {
        lun: { items: [{ seance: "renfo", main: true }] },
        mar: { items: [{ activity: "karate", label: "Karaté", main: true }] },
      },
    })),
  },
};

const LUN = "2026-11-02";
const MAR = "2026-11-03";
const JEU = "2026-11-05";

const base = { bundle, adjustments: [], week: 1, session: null };
const card = (
  entries: JournalEntry[],
  over: Partial<Parameters<typeof dayCard>[0]> = {},
  date = LUN,
) => dayCard({ ...base, entries, date, today: "2026-11-30", ...over });

const seanceEntry = (over: Record<string, unknown> = {}): JournalEntry =>
  ({
    kind: "seance",
    id: "e1",
    date: LUN,
    startedAt: `${LUN}T08:00:00`,
    seance: "renfo",
    durationSec: 32 * 60,
    note: "",
    steps: steps(9).map((s) => ({ id: s.id, label: s.label, state: "done" })),
    ...over,
  }) as JournalEntry;

const activityEntry = (over: Record<string, unknown> = {}): JournalEntry =>
  ({ kind: "activity", id: "a1", date: LUN, label: "Footing", ...over }) as JournalEntry;

const imprevu = (over: Partial<ImprevuEntry>): JournalEntry => ({
  kind: "imprevu",
  id: imprevuId(LUN, "renfo"),
  date: LUN,
  seance: "renfo",
  choice: "dropped",
  ...over,
});

const planOf = (n: number) => Array.from({ length: n }, (_, i) => ({ step: { id: `e${i}` } }));

describe("dayCard", () => {
  test("planned : séance principale, exercices du plan, minutes, kit", () => {
    const c = card([]);
    expect(c.state).toBe("planned");
    if (c.state !== "planned" || c.subject.kind !== "seance") throw new Error("attendu");
    expect(c.subject.exercises).toBe(
      buildPlan({ bundle, seance: "renfo", day: "lun", week: 1, adjustments: [] }).length,
    );
    expect(c.subject.minutes).toBe(35);
    expect(c.subject.title).toBe("Renfo");
    expect(cardSummary(c)).toBe("35 min · 9 exercices · matelas");
    // Carte illustrée (lot 14a) : « durée · matériel ».
    expect(cardSummary(c, "today", true)).toBe("matelas");
  });

  test("bilan : compte ses tests (pas l'échauffement), même en résumé court", () => {
    const tests = [1, 2].map((n) => ({ id: `t${n}`, label: `Test ${n}`, repere: `r${n}` }));
    const c = card([], {
      bundle: {
        ...bundle,
        seances: [
          {
            slug: "renfo",
            title: "Bilan",
            phases: [{ title: "C", steps: [...steps(1), ...tests] }],
          },
        ],
      },
    });
    if (c.state !== "planned" || c.subject.kind !== "seance") throw new Error("attendu");
    expect(c.subject.tests).toBe(2);
    expect(cardSummary(c, "today", true)).toBe("2 tests · matelas");
    expect(cardSummary(c)).toBe("2 tests · matelas");
  });

  test("singulier et segments vides omis", () => {
    const c = card([], {
      bundle: {
        ...bundle,
        seances: [{ slug: "renfo", title: "Renfo", phases: [{ title: "C", steps: steps(1) }] }],
      },
    });
    expect(cardSummary(c)).toBe("1 exercice · matelas");
  });

  test("empty : jour sans élément principal", () => {
    expect(card([], {}, JEU)).toEqual({ state: "empty" });
    expect(cardSummary({ state: "empty" })).toBe("Rien de prévu");
  });

  test("une pause bureau faite seule un jour vide reste empty", () => {
    const e = seanceEntry({ date: JEU, seance: "bureau" });
    expect(card([e], {}, JEU)).toEqual({ state: "empty" });
  });

  test("done complète", () => {
    const c = card([seanceEntry()]);
    expect(c.state).toBe("done");
    expect(cardSummary(c)).toBe("Faite · 32 min · 9 exercices sur 9");
  });

  test("done déclarée", () => {
    const c = card([seanceEntry({ status: "declared", durationSec: 0, steps: [] })]);
    expect(c).toMatchObject({ state: "done", declared: true });
    expect(cardSummary(c)).toBe("Faite");
  });

  test("séance faite + activité libre sans replaces : done sur la séance", () => {
    const c = card([activityEntry(), seanceEntry()]);
    expect(c).toMatchObject({ state: "done", subject: { kind: "seance", slug: "renfo" } });
  });

  test("stopped : résumé et resumeAt seulement si la séance en cours correspond", () => {
    const e = seanceEntry({
      status: "stopped",
      plannedSteps: 9,
      durationSec: 12 * 60,
      steps: steps(4).map((s) => ({ id: s.id, label: s.label, state: "done" })),
    });
    const sess = (over = {}) => ({
      seance: "renfo",
      date: LUN,
      plan: planOf(9),
      state: { stepIndex: 3, finished: false },
      ...over,
    });
    const c = card([e]);
    expect(cardSummary(c)).toBe("Arrêtée · 12 min · 4 exercices sur 9");
    expect(c).not.toHaveProperty("resumeAt");
    expect(card([e], { session: sess() })).toMatchObject({ state: "stopped", resumeAt: 4 });
    for (const over of [
      { seance: "autre" },
      { date: MAR },
      { state: { stepIndex: 3, finished: true } },
    ])
      expect(card([e], { session: sess(over) })).not.toHaveProperty("resumeAt");
  });

  // Lot 14d : la carte illustrée (`short`) dit l'exercice de reprise et « 4 exercices sur 9 ».
  test("résumé court : reprise dans le résumé, durée seule, séance remplacée à part", () => {
    const stopped = seanceEntry({
      status: "stopped",
      plannedSteps: 9,
      durationSec: 12 * 60,
      steps: steps(4).map((s) => ({ id: s.id, label: s.label, state: "done" })),
    });
    const session = {
      seance: "renfo",
      date: LUN,
      plan: planOf(9),
      state: { stepIndex: 3, finished: false },
    };
    expect(cardSummary(card([stopped], { session }), "today", true)).toBe("Exercice 4 sur 9");
    expect(cardSummary(card([stopped]), "today", true)).toBe("4 exercices sur 9");
    const done = seanceEntry({
      steps: steps(9).map((s, i) => ({
        id: s.id,
        label: s.label,
        state: i < 4 ? "done" : "skipped",
      })),
    });
    expect(cardSummary(card([done]), "today", true)).toBe("4 exercices sur 9");
    expect(cardSummary(card([done]))).toBe("Faite · 32 min · 4 exercices sur 9");
    const replaced: DayCard = {
      state: "done",
      subject: { kind: "activity", label: "Vélo" },
      entryId: "e",
      minutes: 40,
      declared: false,
      replaces: { slug: "renfo", title: "Renfo" },
    };
    expect(cardSummary(replaced, "today", true)).toBe("40 min");
    expect(cardSummary(replaced)).toBe("Fait · 40 min · remplace Renfo");
    expect(cardReplaces(replaced)).toBe("Renfo");
    expect(cardReplaces({ state: "empty" })).toBeNull();
  });

  test("aucun exercice fait : « 9 exercices », jamais « 0 exercice sur 9 »", () => {
    const stopped = seanceEntry({ status: "stopped", plannedSteps: 9, durationSec: 60, steps: [] });
    expect(cardSummary(card([stopped]))).toBe("Arrêtée · 1 min · 9 exercices");
    const skipped = seanceEntry({
      steps: steps(9).map((s) => ({ id: s.id, label: s.label, state: "skipped" })),
    });
    expect(cardSummary(card([skipped]))).toBe("Faite · 32 min · 9 exercices");
  });

  test("arrêtée puis séance de remplacement en cours : running sur la remplaçante", () => {
    const stopped = seanceEntry({ status: "stopped", plannedSteps: 9, steps: [] });
    const replaced = imprevu({ choice: "replaced", replacement: "legere" });
    const session = {
      seance: "legere",
      date: LUN,
      plan: planOf(1),
      state: { stepIndex: 0, finished: false },
    };
    expect(card([stopped, replaced], { session, today: LUN })).toMatchObject({
      state: "running",
      subject: { slug: "legere" },
    });
  });

  test("séance faite + activité replaces le même slug : done sur la séance", () => {
    const c = card([seanceEntry(), activityEntry({ replaces: "renfo" })]);
    expect(c).toMatchObject({ state: "done", subject: { kind: "seance", slug: "renfo" } });
    expect(c).not.toHaveProperty("replaces");
  });

  test("arrêtée aujourd'hui avec séance en cours : stopped, resumeAt", () => {
    const e = seanceEntry({ status: "stopped", plannedSteps: 9, steps: [] });
    const session = {
      seance: "renfo",
      date: LUN,
      plan: planOf(9),
      state: { stepIndex: 4, finished: false },
    };
    expect(card([e], { session, today: LUN })).toMatchObject({ state: "stopped", resumeAt: 5 });
  });

  test("remplacée par une activité", () => {
    const c = card([activityEntry({ durationMin: 40, replaces: "renfo" })]);
    expect(c).toMatchObject({
      state: "done",
      subject: { kind: "activity" },
      replaces: { slug: "renfo", title: "Renfo" },
    });
    expect(cardSummary(c)).toBe("Fait · 40 min · remplace Renfo");
  });

  test("remplacée par une séance", () => {
    const c = card([
      seanceEntry({ seance: "legere", replaces: "renfo", durationSec: 600, steps: [] }),
    ]);
    expect(c).toMatchObject({ replaces: { slug: "renfo", title: "Renfo" } });
    expect(cardSummary(c)).toBe("Faite · 10 min · remplace Renfo");
  });

  test("dropped et moved", () => {
    const d = card([imprevu({ choice: "dropped" })]);
    expect(d.state).toBe("dropped");
    expect(cardSummary(d)).toBe("Pas aujourd'hui");
    expect(cardSummary(d, "today")).toBe("Pas aujourd'hui");
    expect(cardSummary(d, "past")).toBe("Pas faite");
    expect(cardSummary(d, "future")).toBe("Pas ce jour-là");
    const m = card([imprevu({ choice: "moved", to: MAR })]);
    expect(m).toMatchObject({ state: "moved", to: MAR });
    expect(cardSummary(m)).toBe("Mise à mardi");
    // Carte : l'état est dans `cardStatus`, le résumé garde le reste.
    expect(cardSummary(d, "today", true)).toBe("matelas");
    expect(cardSummary(m, "today", true)).toBe("matelas");
  });

  // La carte du jour garde ses lignes d'un état à l'autre : durée, puis une ligne d'info.
  test("même squelette dans tous les états d'une séance", () => {
    const stoppedEntry = seanceEntry({
      status: "stopped",
      plannedSteps: 9,
      durationSec: 12 * 60,
      steps: steps(4).map((s) => ({ id: s.id, label: s.label, state: "done" })),
    });
    const cards = [
      card([]),
      card([imprevu({ choice: "dropped" })]),
      card([imprevu({ choice: "moved", to: MAR })]),
      card([seanceEntry()]),
      card([seanceEntry({ status: "declared", durationSec: 0, steps: [] })]),
      card([stoppedEntry]),
    ];
    for (const c of cards) {
      expect(cardMinutes(c), c.state).toBeDefined();
      expect(cardSummary(c, "today", true), c.state).not.toBe("");
    }
  });

  test("état du jour : rien à faire, sinon un mot", () => {
    const label = (c: DayCard, mode: "today" | "past" | "future" = "today") =>
      cardStatus(c, mode)?.label ?? null;
    expect(label({ state: "empty" })).toBeNull();
    expect(label(card([]))).toBeNull();
    expect(label(card([]), "future")).toBeNull();
    expect(label(card([]), "past")).toBe("Pas notée");
    expect(cardStatus(card([seanceEntry()]), "today")).toEqual({ label: "Faite", tone: "done" });
    expect(label(card([activityEntry({ replaces: "renfo" })]))).toBe("Fait");
    expect(cardStatus(card([seanceEntry({ status: "stopped" })]), "today")).toEqual({
      label: "Arrêtée",
      tone: "stopped",
    });
    expect(label(card([imprevu({ choice: "dropped" })]), "past")).toBe("Pas faite");
    expect(label(card([imprevu({ choice: "moved", to: MAR })]))).toBe("À mardi");
    expect(cardStatus(card([imprevu({ choice: "moved", to: MAR })]), "today")?.tone).toBe("open");
  });

  describe("arrêtée, puis un autre choix", () => {
    const stopped = seanceEntry({
      status: "stopped",
      plannedSteps: 9,
      steps: [],
      updatedAt: `${LUN}T08:12:00.000Z`,
    });
    const later = `${LUN}T09:00:00.000Z`;

    test("le choix fait après l'arrêt l'emporte", () => {
      expect(card([stopped, imprevu({ choice: "dropped", updatedAt: later })]).state).toBe(
        "dropped",
      );
      expect(card([stopped, imprevu({ choice: "moved", to: MAR, updatedAt: later })]).state).toBe(
        "moved",
      );
      expect(
        card([stopped, imprevu({ choice: "replaced", replacement: "legere", updatedAt: later })]),
      ).toMatchObject({ state: "planned", subject: { slug: "legere" } });
    });

    test("un choix d'avant l'arrêt ne le cache pas", () => {
      const before = imprevu({ choice: "dropped", updatedAt: `${LUN}T07:00:00.000Z` });
      expect(card([stopped, before]).state).toBe("stopped");
    });
  });

  test("replaced : planned avec la remplaçante", () => {
    const c = card([imprevu({ choice: "replaced", replacement: "legere" })]);
    expect(c).toMatchObject({
      state: "planned",
      subject: { slug: "legere" },
      replaces: { slug: "renfo", title: "Renfo" },
    });
    expect(cardSummary(c)).toMatch(/ · remplace Renfo$/);
  });

  test("running (aujourd'hui seulement) ; finie = plus en cours", () => {
    const session = (finished: boolean) => ({
      seance: "renfo",
      date: LUN,
      plan: planOf(9),
      state: { stepIndex: 2, finished },
    });
    expect(card([], { session: session(false), today: LUN })).toMatchObject({
      state: "running",
      at: 3,
      of: 9,
    });
    expect(card([], { session: session(true), today: LUN }).state).toBe("planned");
    expect(card([], { session: session(false), today: "2026-11-30" }).state).toBe("planned");
  });

  test("principal activité : planned puis done", () => {
    expect(card([], {}, MAR)).toMatchObject({
      state: "planned",
      subject: { kind: "activity", label: "Karaté", activity: "karate" },
    });
    const done = card([activityEntry({ date: MAR, activity: "karate", label: "Karaté" })], {}, MAR);
    expect(done.state).toBe("done");
    expect(cardSummary(done)).toBe("Fait");
  });

  test("principal activité sans identifiant : seule l'entrée de même libellé la fait", () => {
    const yoga: Bundle = {
      ...bundle,
      programme: {
        ...programmeFixture,
        schedule: programmeFixture.schedule.map((w) => ({
          ...w,
          days: { mar: { items: [{ label: "Yoga", main: true } as never] } },
        })),
      },
    };
    const other = activityEntry({ date: MAR, label: "Natation" });
    expect(card([other], { bundle: yoga }, MAR).state).toBe("planned");
    const same = activityEntry({ id: "a2", date: MAR, label: "Yoga" });
    expect(card([other, same], { bundle: yoga }, MAR)).toMatchObject({
      state: "done",
      entryId: "a2",
    });
  });

  test("jour cible d'une séance décalée (movedFrom) : planned, puis done une fois faite", () => {
    const moved = imprevu({ choice: "moved", to: JEU });
    expect(card([moved], {}, JEU)).toMatchObject({
      state: "planned",
      subject: { kind: "seance", slug: "renfo", title: "Renfo" },
    });
    expect(card([moved], {}, JEU)).not.toHaveProperty("replaces");
    const done = card([moved, seanceEntry({ date: JEU })], {}, JEU);
    expect(done).toMatchObject({ state: "done", subject: { slug: "renfo" } });
    // Le jour d'origine montre la séance mise à jeudi.
    expect(cardSummary(card([moved]))).toBe("Mise à jeudi");
  });

  test("imprévu un jour d'activité principale : la carte reste sur l'activité", () => {
    const i = imprevu({ id: imprevuId(MAR, "renfo"), date: MAR, choice: "dropped" });
    expect(card([i], {}, MAR)).toMatchObject({
      state: "planned",
      subject: { kind: "activity", label: "Karaté" },
    });
    const done = card(
      [i, activityEntry({ date: MAR, activity: "karate", label: "Karaté" })],
      {},
      MAR,
    );
    expect(done).toMatchObject({ state: "done", subject: { kind: "activity" } });
  });

  test("séance absente du bundle : titre = slug, 0 exercice", () => {
    const c = card([], {
      bundle: { ...bundle, seances: bundle.seances.filter((s) => s.slug !== "renfo") },
    });
    expect(c).toMatchObject({ state: "planned", subject: { title: "renfo", exercises: 0 } });
  });
});

describe("hors programme", () => {
  const p = bundle.programme!;
  test("hors programme : avant le début, rien de prévu", () => {
    const b: Bundle = { ...bundle, programme: { ...p, start: "2026-11-30" } };
    expect(
      dayCard({ ...base, bundle: b, entries: [], date: "2026-11-23", today: "2026-11-30" }),
    ).toEqual({
      state: "empty",
    });
  });
  test("hors programme : après la dernière semaine, pas de semaine répétée", () => {
    const b: Bundle = {
      ...bundle,
      programme: { ...p, weeks: 1, schedule: p.schedule.filter((w) => w.week === 1) },
    };
    expect(
      dayCard({ ...base, bundle: b, entries: [], date: "2026-12-07", today: "2026-11-30" }),
    ).toEqual({
      state: "empty",
    });
  });
});

describe("cardSession", () => {
  test("ne garde que ce que lit la carte ; absente → null", () => {
    expect(cardSession(null)).toBeNull();
    expect(cardSession(undefined)).toBeNull();
    const row = {
      id: "current",
      seance: "renfo",
      date: "2026-11-23",
      plan: planOf(2),
      week: 1,
      state: { stepIndex: 1, finished: false, startedAt: 0 },
    };
    expect(cardSession(row)).toEqual({
      seance: "renfo",
      date: "2026-11-23",
      plan: planOf(2),
      state: { stepIndex: 1, finished: false },
    });
  });
});

describe("dayCard : activité principale remplacée", () => {
  test("karaté remplacé par une activité : carte faite, replaces = karaté", () => {
    const c = card(
      [
        activityEntry({
          date: MAR,
          label: "Vélo",
          activity: "velo",
          replaces: "karate",
          durationMin: 40,
        }),
      ],
      {},
      MAR,
    );
    expect(c).toMatchObject({
      state: "done",
      subject: { kind: "activity", label: "Vélo" },
      minutes: 40,
      replaces: { slug: "karate", title: "Karaté" },
    });
  });
  test("karaté remplacé par une séance déclarée : declared true", () => {
    const c = card(
      [
        seanceEntry({
          date: MAR,
          seance: "legere",
          replaces: "karate",
          status: "declared",
          steps: [],
        }),
      ],
      {},
      MAR,
    );
    expect(c).toMatchObject({
      state: "done",
      declared: true,
      subject: { kind: "seance", slug: "legere" },
      replaces: { slug: "karate", title: "Karaté" },
    });
  });
  test("karaté remplacé par une séance arrêtée : reste prévu", () => {
    const c = card(
      [seanceEntry({ date: MAR, seance: "legere", replaces: "karate", status: "stopped" })],
      {},
      MAR,
    );
    expect(c.state).toBe("planned");
  });
  test("séance de slug karate un jour de séance : replaces lu comme slug, inchangé", () => {
    const c = card([seanceEntry({ seance: "legere", replaces: "karate" })]);
    expect(c.state).toBe("planned");
  });
  test("séance de slug karate à la place de l'activité karate : replaces conservé", () => {
    const b: Bundle = {
      ...bundle,
      seances: [
        ...bundle.seances,
        { slug: "karate", title: "Karaté séance", phases: [{ title: "C", steps: steps(1) }] },
      ],
    };
    const c = card(
      [seanceEntry({ date: MAR, seance: "karate", replaces: "karate" })],
      { bundle: b },
      MAR,
    );
    expect(c).toMatchObject({ state: "done", replaces: { slug: "karate", title: "Karaté" } });
  });
});

test("activité principale : ses minutes prévues sur la carte, rien de plus sans minutes", () => {
  const timed: Bundle = {
    ...bundle,
    programme: {
      ...bundle.programme!,
      schedule: bundle.programme!.schedule.map((w) => ({
        ...w,
        days: {
          mar: { items: [{ activity: "marche", label: "Marche", main: true, minutes: [35, 40] }] },
        },
      })),
    },
  };
  const planned = card([], { bundle: timed }, MAR);
  expect(cardSummary(planned, "today", true)).toMatch(/^35–40 min/);
  expect(cardSummary(planned)).toMatch(/^35–40 min/);
  expect(cardSummary(card([], {}, MAR), "today", true)).not.toContain("min");
});
