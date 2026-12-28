import { describe, expect, test } from "vitest";
import type { Bundle } from "./bundle.ts";
import {
  activityEntry,
  declaredSeanceEntry,
  dropEntry,
  moveEntry,
  firstFreeDay,
  tomorrowTarget,
  dayNoteEntry,
  undeclare,
  dayNoteOf,
  noteTarget,
  pauseCount,
  planReplacementEntry,
  withImprevuNote,
  withNote,
} from "./gestures.ts";
import {
  ActivityEntry,
  ImprevuEntry,
  imprevuId,
  SeanceEntry,
  type JournalEntry,
} from "./journal.ts";
import type { Day, DayPlan } from "./schema.ts";
import { mergeJournal } from "./journal-note.ts";
import { bundleFixture, programmeFixture } from "../test/fixtures/bundle.ts";

type Exo = Bundle["exos"][number];
const exo = (slug: string, type: Exo["type"], zones: string[]): Exo => ({
  slug,
  name: slug,
  type,
  zones,
  equipment: [],
  cues: [],
  postures: [],
});
const seance = (slug: string, exoSlug: string) => ({
  slug,
  title: slug,
  phases: [{ title: "Corps", steps: [{ id: "a", slug: exoSlug, label: slug }] }],
});
const withDays = (days: Partial<Record<Day, DayPlan>>): Bundle => ({
  ...bundleFixture,
  exos: [
    ...bundleFixture.exos,
    exo("squat", "renfo", ["Cuisses"]),
    exo("bras", "renfo", ["haut du corps"]),
  ],
  seances: [
    ...bundleFixture.seances,
    seance("jambes", "squat"),
    seance("jambes2", "squat"),
    seance("haut", "bras"),
  ],
  programme: {
    ...programmeFixture,
    schedule: programmeFixture.schedule.map((w) => ({ ...w, days })),
  },
});
const main = (s: string): DayPlan => ({ items: [{ seance: s, main: true }] });

const LUN = "2026-11-23";
const NOW = "2026-11-23T08:00:00";

describe("entrées d'imprévu", () => {
  test("dropEntry : dropped, sans raison, id déterministe", () => {
    const e = dropEntry({ date: LUN, seance: "haut" });
    expect(e.choice).toBe("dropped");
    expect("reason" in e).toBe(false);
    expect(e.id).toBe(imprevuId(LUN, "haut"));
    expect(ImprevuEntry.safeParse(e).success).toBe(true);
  });

  test("moveEntry après dropEntry : même id (le geste écrase)", () => {
    const m = moveEntry({ date: LUN, seance: "haut", to: "2026-11-24", programme: "p", week: 2 });
    expect(m.id).toBe(dropEntry({ date: LUN, seance: "haut" }).id);
    expect(m).toMatchObject({ choice: "moved", to: "2026-11-24", programme: "p", week: 2 });
    expect(ImprevuEntry.safeParse(m).success).toBe(true);
  });

  test("« Pas aujourd'hui » puis « Reporter à mardi » : l'export du second remplace le premier (R11)", () => {
    const d = dropEntry({ date: LUN, seance: "haut", now: "2026-11-23T08:00:00.000Z" });
    const m = moveEntry({
      date: LUN,
      seance: "haut",
      to: "2026-11-24",
      now: "2026-11-23T08:01:00.000Z",
    });
    expect(d.updatedAt).toBe("2026-11-23T08:00:00.000Z");
    expect(mergeJournal([d], [m])).toMatchObject({ updated: [m], conflicts: [] });
    expect(mergeJournal([m], [d])).toMatchObject({ updated: [], same: 1, conflicts: [] });
  });

  test("planReplacementEntry : replaced + replacement", () => {
    const e = planReplacementEntry({ date: LUN, seance: "haut", replacement: "mobi" });
    expect(e).toMatchObject({ choice: "replaced", replacement: "mobi" });
    expect(ImprevuEntry.safeParse(e).success).toBe(true);
  });
});

describe("firstFreeDay", () => {
  const base = { date: LUN, today: LUN, seance: "haut", entries: [] as JournalEntry[] };

  test("premier jour libre", () => {
    const bundle = withDays({ lun: main("haut"), mer: main("jambes") });
    expect(firstFreeDay({ ...base, bundle })).toBe("2026-11-24");
  });

  test("aucun jour possible : undefined", () => {
    const days = Object.fromEntries(
      (["lun", "mar", "mer", "jeu", "ven", "sam", "dim"] as Day[]).map((d) => [d, main("haut")]),
    );
    expect(firstFreeDay({ ...base, bundle: withDays(days) })).toBeUndefined();
  });

  test("jambes dures : respecte les 48 h", () => {
    const bundle = withDays({ lun: main("jambes"), mer: main("jambes2"), sam: main("haut") });
    expect(firstFreeDay({ ...base, bundle, seance: "jambes" })).toBe("2026-11-27");
  });
});

describe("tomorrowTarget", () => {
  const base = { date: LUN, today: LUN, seance: "haut", entries: [] as JournalEntry[] };

  test("demain occupé par une autre séance : proposé quand même ; par la même : non", () => {
    const week = (other: string) =>
      withDays(
        Object.fromEntries(
          (["lun", "mar", "mer", "jeu", "ven", "sam", "dim"] as Day[]).map((d) => [
            d,
            main(d === "lun" ? "haut" : other),
          ]),
        ),
      );
    expect(tomorrowTarget({ ...base, bundle: week("jambes2") })).toBe("2026-11-24");
    expect(tomorrowTarget({ ...base, bundle: week("haut") })).toBeUndefined();
  });

  test("jambes dures : pas demain si les 48 h ne tiennent pas", () => {
    const bundle = withDays({ lun: main("jambes"), mer: main("jambes2") });
    expect(tomorrowTarget({ ...base, bundle, seance: "jambes" })).toBeUndefined();
  });

  test("dimanche : demain est une autre semaine, rien", () => {
    const dim = "2026-11-29";
    const bundle = withDays({ dim: main("haut") });
    expect(tomorrowTarget({ ...base, bundle, date: dim, today: dim })).toBeUndefined();
  });
});

describe("declaredSeanceEntry", () => {
  test("séance déclarée valide", () => {
    const e = declaredSeanceEntry({ date: LUN, seance: "haut", now: NOW });
    expect(e).toMatchObject({
      status: "declared",
      steps: [],
      durationSec: 0,
      note: "",
      startedAt: NOW,
      updatedAt: NOW,
    });
    expect(SeanceEntry.safeParse(e).success).toBe(true);
  });
  test("id injectable", () => {
    expect(declaredSeanceEntry({ date: LUN, seance: "haut", now: NOW, id: "x" }).id).toBe("x");
  });
  test("replaces repris", () => {
    expect(
      declaredSeanceEntry({ date: LUN, seance: "m", now: NOW, replaces: "haut" }).replaces,
    ).toBe("haut");
  });
});

describe("activityEntry", () => {
  test("libellé libre : champs vides omis, valide", () => {
    const e = activityEntry({ date: LUN, label: "Jardin", note: "", now: NOW });
    expect(Object.keys(e).sort()).toEqual(["date", "id", "kind", "label", "updatedAt"]);
    expect(ActivityEntry.safeParse(e).success).toBe(true);
  });
  test("id repris, sinon généré", () => {
    expect(activityEntry({ date: LUN, label: "x", now: NOW, id: "abc" }).id).toBe("abc");
    expect(activityEntry({ date: LUN, label: "x", now: NOW }).id).toMatch(/[0-9a-f-]{36}/);
  });
  test("activité, durée, replaces", () => {
    const e = activityEntry({
      date: LUN,
      label: "Marche",
      activity: "marche",
      durationMin: 30,
      replaces: "haut",
      now: NOW,
    });
    expect(e).toMatchObject({ activity: "marche", durationMin: 30, replaces: "haut" });
    expect(ActivityEntry.safeParse(e).success).toBe(true);
  });
});

describe("withNote", () => {
  const later = "2026-11-23T09:00:00";
  test("activité : note, durée, updatedAt, jamais de douleur ; sans muter", () => {
    const a = activityEntry({ date: LUN, label: "x", now: NOW });
    const frozen = structuredClone(a);
    const r = withNote(a, { note: "ok", pain: 2, durationMin: 20 }, later);
    expect(r).toMatchObject({ note: "ok", durationMin: 20, updatedAt: later });
    expect("pain" in r).toBe(false);
    expect(ActivityEntry.safeParse(r).success).toBe(true);
    expect(a).toEqual(frozen);
  });
  test("séance : douleur posée, durée ignorée", () => {
    const s = declaredSeanceEntry({ date: LUN, seance: "haut", now: NOW });
    const r = withNote(s, { note: "n", pain: 4, durationMin: 20 }, later);
    expect(r.pain).toBe(4);
    expect("durationMin" in r).toBe(false);
    expect(SeanceEntry.safeParse(r).success).toBe(true);
  });
  test("douleur absente si non donnée, retirée si plus donnée", () => {
    const s = withNote(
      declaredSeanceEntry({ date: LUN, seance: "haut", now: NOW }),
      { note: "", pain: 3 },
      NOW,
    );
    expect(s.pain).toBe(3);
    const r = withNote(s, { note: "" }, NOW);
    expect("pain" in r).toBe(false);
  });
});

describe("withNote, note vide", () => {
  test("activité : note vide → pas de clé note (une ancienne note est retirée)", () => {
    const a = { ...activityEntry({ date: LUN, label: "x", now: NOW }), note: "vieux" };
    const r = withNote(a, { note: "  " }, NOW);
    expect("note" in r).toBe(false);
  });
});

describe("pauses", () => {
  const e = (date: string, seance: string): JournalEntry =>
    declaredSeanceEntry({ date, seance, now: NOW });
  test("pauseCount : séances de ce slug ce jour, tout statut", () => {
    const entries = [
      e(LUN, "pause"),
      declaredSeanceEntry({ date: LUN, seance: "pause", now: NOW }),
      e(LUN, "autre"),
      e("2026-11-24", "pause"),
      activityEntry({ date: LUN, label: "pause", now: NOW }),
    ];
    expect(pauseCount(entries, LUN, "pause")).toBe(2);
  });
});

describe("noteTarget", () => {
  const done = SeanceEntry.parse({
    kind: "seance",
    id: "s-2026-11-23-renfo",
    date: "2026-11-23",
    startedAt: "2026-11-23T10:00:00.000Z",
    seance: "renfo",
    durationSec: 600,
    note: "",
    steps: [],
  });
  const stopped = { ...done, status: "stopped" as const, plannedSteps: 3 };
  const act = ActivityEntry.parse({
    kind: "activity",
    id: "a-2026-11-23-velo",
    date: "2026-11-23",
    activity: "velo",
    label: "Vélo",
    updatedAt: "2026-11-23T18:00:00.000Z",
  });
  const drop = dropEntry({ date: "2026-11-23", seance: "renfo", now: "2026-11-23T08:00:00.000Z" });
  const date = "2026-11-23";

  test("séance faite, arrêtée ou activité : son entrée", () => {
    expect(noteTarget({ date, entry: done })).toEqual({ kind: "entry", entry: done });
    expect(noteTarget({ date, entry: stopped })).toEqual({ kind: "entry", entry: stopped });
    expect(noteTarget({ date, entry: act })).toEqual({ kind: "entry", entry: act });
  });
  test("imprévu qui porte déjà une note : l'imprévu", () => {
    const noted = withImprevuNote(drop, "trop de vent", "2026-11-23T09:00:00.000Z");
    expect(noteTarget({ date, imprevu: noted })).toEqual({ kind: "imprevu", entry: noted });
  });
  test("imprévu sans note, ou rien : la note du jour", () => {
    expect(noteTarget({ date, imprevu: drop })).toEqual({ kind: "day", date });
    expect(noteTarget({ date })).toEqual({ kind: "day", date });
  });
});

describe("dayNoteOf", () => {
  test("la note du jour parmi les entrées, absente sinon", () => {
    const n = dayNoteEntry({ date: "2026-11-23", text: "mot", now: "2026-11-23T20:00:00.000Z" });
    expect(dayNoteOf([n], "2026-11-23")).toEqual(n);
    expect(dayNoteOf([n], "2026-11-24")).toBeUndefined();
    expect(dayNoteOf([], "2026-11-23")).toBeUndefined();
  });
  test("une note effacée ne compte pas", () => {
    const gone = dayNoteEntry({ date: "2026-11-23", text: "", now: "2026-11-23T20:00:00.000Z" });
    expect(dayNoteOf([gone], "2026-11-23")).toBeUndefined();
  });
});

describe("undeclare", () => {
  const now = "2026-12-01T08:00:00.000Z";
  const velo = activityEntry({ date: "2026-11-30", label: "Vélo", activity: "velo", now, id: "a" });

  test("« Fait » simple : rien à garder", () => {
    expect(undeclare(velo, [velo], now)).toEqual({ remove: "a" });
  });

  test("durée et note : se défait aussi, la note devient la note du jour", () => {
    const e = { ...velo, durationMin: 30, note: "Pas fait" };
    expect(undeclare(e, [e], now)).toEqual({
      remove: "a",
      keep: dayNoteEntry({ date: "2026-11-30", text: "Pas fait", now }),
    });
  });

  test("note du jour déjà écrite : la note s'ajoute à la suite, la douleur aussi", () => {
    const day = dayNoteEntry({ date: "2026-11-30", text: "Fatigue", now });
    const e = {
      ...declaredSeanceEntry({ date: "2026-11-30", seance: "renfo", now, id: "s" }),
      note: "Erreur",
      pain: 4,
    };
    expect(undeclare(e, [day, e], now)?.keep).toMatchObject({
      id: day.id,
      text: "Fatigue\nErreur\nDouleur 4/10",
    });
  });

  test("séance faite au lecteur ou arrêtée : jamais défaite", () => {
    const s = declaredSeanceEntry({ date: "2026-11-30", seance: "renfo", now, id: "s" });
    expect(undeclare({ ...s, status: "stopped" }, [], now)).toBeUndefined();
    const played = { ...s };
    delete played.status;
    expect(undeclare(played, [], now)).toBeUndefined();
  });
});

describe("distance d'un footing", () => {
  const base = activityEntry({
    date: LUN,
    label: "Footing",
    now: NOW,
    distanceKm: 5,
    parcours: "lac",
  });

  test("gardée à l'écriture", () => {
    expect(ActivityEntry.parse(base)).toMatchObject({ distanceKm: 5, parcours: "lac" });
  });
  test("autre distance : le parcours part ; vidée : plus de distance", () => {
    const other = withNote(base, { note: "", distanceKm: 7.15 }, NOW);
    expect(other).toMatchObject({ distanceKm: 7.15 });
    expect(other).not.toHaveProperty("parcours");
    expect(withNote(base, { note: "", distanceKm: null }, NOW)).not.toHaveProperty("distanceKm");
  });
  test("une note seule ne touche pas la distance", () => {
    expect(withNote(base, { note: "bien" }, NOW)).toMatchObject({ distanceKm: 5, parcours: "lac" });
  });
});
