import { describe, expect, test } from "vitest";
import type { JournalEntry } from "./journal.ts";
import {
  calendarContext,
  calendarDay,
  calendarWeek,
  doneEntry,
  moveToNextDay,
  studioMonth,
} from "./studio-calendar.ts";
import type { Studio } from "./studio.ts";

// Plan inventé : début lundi 30 novembre 2026, quatre semaines. « Aujourd'hui » : mercredi 9 décembre.
const TODAY = "2026-12-09";
const exercise = (slug: string, type: string, legs = false) => ({
  slug,
  name: `Nom ${slug}`,
  type,
  zones: legs ? ["jambes"] : [],
  ...(legs && { movement: "squat" }),
  equipment: [],
  postures: [],
  cues: [],
  notes: "",
  private: false,
});
const seance = (slug: string, title: string, over: object = {}) => ({
  slug,
  title,
  type: "renfo",
  notes: "",
  phases: [
    {
      title: "Corps",
      steps: [{ id: `${slug}-1`, slug: "pompe", label: "Pompes", dose: { sets: 2, reps: 8 } }],
    },
  ],
  ...over,
});
const days = {
  lun: { items: [{ seance: "renfo-a", main: true }] },
  mer: { items: [{ seance: "souple", main: true }] },
  jeu: { items: [{ activity: "marche", label: "Marche", main: true, minutes: [20, 30] }] },
  dim: { items: [{ seance: "renfo-b", main: true }] },
};
const studio = (programme: object = {}) =>
  ({
    exercises: [exercise("pompe", "renfo"), exercise("squat", "renfo", true)],
    seances: [
      seance("renfo-a", "Renfo A", { plan: { court: "Renfo" } }),
      seance("renfo-b", "Renfo B"),
      seance("souple", "Souplesse", { type: "mobilite" }),
      seance("matin", "Matin", { type: "mobilite", daily: true }),
      seance("pause", "Pause", { type: "bureau", quick: true }),
      seance("bilan", "Bilan", {
        phases: [
          {
            title: "Tests",
            steps: [
              { id: "bilan-1", slug: "pompe", label: "Pompes", dose: { sets: 1, reps: 8 } },
              { id: "bilan-2", repere: "gainage", label: "Gainage" },
            ],
          },
        ],
      }),
    ],
    conseils: [],
    reperes: [
      { slug: "gainage", label: "Tenir le gainage", court: "Gainage", how: [], kind: "temps" },
    ],
    programmes: [
      {
        slug: "plan-a",
        name: "Plan A",
        start: "2026-11-30",
        weeks: 4,
        goal: "But",
        rules: [],
        tests: [
          { week: 1, day: "sam", repere: "gainage" },
          { week: 2, day: "sam", repere: "gainage" },
        ],
        blocks: [{ weeks: 4, days, changes: [] }],
        notes: "",
        ...programme,
      },
    ],
    reponses: [
      { slug: "r", date: "2026-12-08", entry: "s1", note: "Bien passé", text: "Garde ce rythme." },
    ],
  }) as unknown as Studio;
const done = (over: object = {}): JournalEntry =>
  ({
    kind: "seance",
    id: "s1",
    date: "2026-12-07",
    startedAt: "2026-12-07T08:00:00Z",
    seance: "renfo-a",
    durationSec: 1500,
    note: "",
    steps: [],
    ...over,
  }) as JournalEntry;
const steps = (...states: string[]) =>
  states.map((state, i) => ({ id: `e${i}`, slug: "pompe", label: "Pompes", state }));
const imprevu = (over: object = {}): JournalEntry =>
  ({
    kind: "imprevu",
    id: "imprevu-2026-12-07-renfo-a",
    date: "2026-12-07",
    seance: "renfo-a",
    choice: "moved",
    to: "2026-12-08",
    ...over,
  }) as JournalEntry;
const releve = (over: object = {}): JournalEntry =>
  ({
    kind: "releve",
    id: "t1",
    date: "2026-12-05",
    repere: "gainage",
    label: "Tenir le gainage",
    value: 40,
    text: "40 s",
    ...over,
  }) as JournalEntry;
const ctx = (entries: JournalEntry[] = [], programme: object = {}) => {
  const s = studio(programme);
  return calendarContext({ studio: s, programme: s.programmes[0]!, entries, today: TODAY });
};
const day = (date: string, entries: JournalEntry[] = []) => calendarDay(ctx(entries), date);
const lines = (date: string, entries: JournalEntry[] = []) =>
  day(date, entries).lines.map((l) => `${l.name} | ${l.detail} | ${l.statusText}`);

describe("un jour : le prévu", () => {
  test("à venir, aujourd'hui, passé sans rien de noté", () => {
    expect(lines("2026-12-10")).toEqual(["Marche | 20 à 30 min | Prévu"]);
    expect(day(TODAY).lines[0]).toMatchObject({ name: "Souplesse", status: "today" });
    expect(day("2026-12-07").lines[0]).toMatchObject({ name: "Renfo", status: "missed" });
  });
  test("un jour vide, un jour hors du plan : aucune ligne", () => {
    expect(lines("2026-12-08")).toEqual([]);
    expect(lines("2026-11-23")).toEqual([]);
    expect(lines("2026-12-28")).toEqual([]);
  });
  test("sans programme, seul le fait se lit", () => {
    const s = studio();
    const c = calendarContext({ studio: s, programme: null, entries: [done()], today: TODAY });
    expect(calendarDay(c, "2026-12-07").lines.map((l) => l.status)).toEqual(["done"]);
    expect(calendarDay(c, "2026-12-10").lines).toEqual([]);
  });
});

describe("un jour : le fait", () => {
  test("durée, et compte seulement s'il manque des exercices", () => {
    expect(lines("2026-12-07", [done({ steps: steps("done", "done") })])).toEqual([
      "Renfo | en 25 min | Fait",
    ]);
    expect(lines("2026-12-07", [done({ steps: steps("done", "skipped") })])).toEqual([
      "Renfo | en 25 min · 1 exercice sur 2 | Fait",
    ]);
  });
  test("une autre séance faite un jour passé : le prévu n'est pas répété", () => {
    expect(lines("2026-12-07", [done({ seance: "renfo-b" })])).toEqual([
      "Renfo B | en 25 min | Fait",
    ]);
  });
  test("une séance de chaque jour ne cache pas le prévu manqué", () => {
    expect(
      day("2026-12-07", [done({ seance: "matin" })]).lines.map((l) => [l.name, l.status]),
    ).toEqual([
      ["Matin", "done"],
      ["Renfo", "missed"],
    ]);
  });
  test("aujourd'hui, le reste du prévu se voit encore", () => {
    expect(
      day(TODAY, [done({ date: TODAY, seance: "renfo-b" })]).lines.map((l) => l.status),
    ).toEqual(["done", "today"]);
  });
  test("cocher un élément du jour ne déplace ni ne cache les autres", () => {
    const two = {
      blocks: [
        {
          weeks: 4,
          days: { lun: { items: [{ seance: "renfo-a", main: true }, { seance: "renfo-b" }] } },
          changes: [],
        },
      ],
    };
    const names = (entries: JournalEntry[]) =>
      calendarDay(ctx(entries, two), "2026-12-07").lines.map((l) => [l.name, l.status]);
    const tick = (id: string, seance: string) =>
      done({ id, seance, status: "declared", durationSec: 0 });
    expect(names([tick("a", "renfo-b")])).toEqual([
      ["Renfo", "missed"],
      ["Renfo B", "done"],
    ]);
    expect(names([tick("a", "renfo-a")])).toEqual([
      ["Renfo", "done"],
      ["Renfo B", "missed"],
    ]);
  });
  test("les pauses ne se listent pas", () => {
    expect(lines("2026-12-08", [done({ date: "2026-12-08", seance: "pause" })])).toEqual([]);
  });
  test("notée deux fois : la plus détaillée reste", () => {
    const twice = [
      done({ id: "a", status: "declared", durationSec: 0 }),
      done({ id: "b", steps: steps("done") }),
    ];
    expect(lines("2026-12-07", twice)).toEqual(["Renfo | en 25 min | Fait"]);
  });
  test("une séance disparue garde un nom lisible", () => {
    expect(lines("2026-12-08", [done({ date: "2026-12-08", seance: "vieille-seance" })])).toEqual([
      "Vieille seance | en 25 min | Fait",
    ]);
  });
  test("arrêtée : ni faite, ni répétée ; cachée si elle est faite ensuite", () => {
    const stopped = done({ status: "stopped", plannedSteps: 4, steps: steps("done") });
    expect(lines("2026-12-07", [stopped])).toEqual([
      "Renfo | en 25 min · 1 exercice sur 4 | Arrêtée",
    ]);
    expect(lines("2026-12-07", [stopped, done({ id: "s2" })])).toEqual([
      "Renfo | en 25 min | Fait",
    ]);
  });
  test("activité faite", () => {
    const e = {
      kind: "activity",
      id: "a1",
      date: "2026-12-03",
      activity: "marche",
      label: "Marche",
      durationMin: 35,
    } as JournalEntry;
    expect(lines("2026-12-03", [e])).toEqual(["Marche | en 35 min | Fait"]);
  });
});

describe("un jour : le déplacé", () => {
  test("décalé au départ, venu à l'arrivée", () => {
    expect(day("2026-12-07", [imprevu()]).lines[0]).toMatchObject({
      status: "moved",
      statusText: "Décalé au 8 déc.",
    });
    expect(day("2026-12-08", [imprevu()]).lines[0]).toMatchObject({
      name: "Renfo",
      status: "missed",
    });
    expect(day("2026-12-08", [imprevu()]).lines[0]!.detail).toContain("venu du 7 déc.");
  });
  test("fait à sa date d'origine : le décalage ne se voit plus", () => {
    const es = [imprevu(), done()];
    expect(day("2026-12-07", es).lines.map((l) => l.status)).toEqual(["done"]);
    expect(day("2026-12-08", es).lines).toEqual([]);
  });
  test("remplacé, retiré", () => {
    const swap = imprevu({ choice: "replaced", to: undefined, replacement: "souple" });
    expect(day("2026-12-07", [swap]).lines[0]!.statusText).toBe("Remplacé par Souplesse");
    expect(
      day("2026-12-07", [swap, done({ seance: "souple", replaces: "renfo-a" })]).lines.map(
        (l) => l.name,
      ),
    ).toEqual(["Souplesse"]);
    const drop = imprevu({ choice: "dropped", to: undefined });
    expect(day("2026-12-07", [drop]).lines[0]!.statusText).toBe("Retiré");
  });
});

describe("les tests", () => {
  test("prévu, passé sans relevé, noté", () => {
    expect(day("2026-12-12").tests).toEqual(["Test : Gainage"]);
    expect(day("2026-12-05").tests).toEqual(["Test : Gainage, rien de noté"]);
    expect(day("2026-12-05", [releve()]).tests).toEqual(["Test : Gainage, 40 s"]);
  });
  test("noté un autre jour de la semaine : le prévu disparaît", () => {
    const e = releve({ date: "2026-12-04" });
    expect(day("2026-12-05", [e]).tests).toEqual([]);
    expect(day("2026-12-04", [e]).tests).toEqual(["Test : Gainage, 40 s"]);
  });
  test("une réponse sans mesure n'est pas un test ; plus de trois : un compte", () => {
    expect(day("2026-12-03", [releve({ date: "2026-12-03", mode: "inconnu" })]).tests).toEqual([]);
    const many = ["a", "b", "c", "d"].map((r) =>
      releve({ id: r, repere: r, date: "2026-12-03", label: r }),
    );
    expect(day("2026-12-03", many).tests).toEqual(["4 tests notés"]);
  });
});

describe("les notes", () => {
  test("avec la réponse du coach ; le nom de l'exercice devant une note d'étape", () => {
    const e = done({
      note: "Bien passé",
      steps: [{ id: "e0", slug: "pompe", label: "Pompes", state: "done", note: "Facile" }],
    });
    expect(day("2026-12-07", [e]).notes).toEqual([
      { key: "s1", about: null, text: "Bien passé", answer: "Garde ce rythme.", stale: false },
      { key: "s1#e0", about: "Nom pompe", text: "Facile", answer: null, stale: false },
    ]);
  });
});

describe("les gestes", () => {
  const first = (date: string, entries: JournalEntry[] = []) => day(date, entries).lines[0]!;
  test("« Je l'ai fait » jusqu'à aujourd'hui, « Décaler » à partir d'aujourd'hui", () => {
    expect(first("2026-12-07")).toMatchObject({ canDo: true, move: null });
    expect(first(TODAY)).toMatchObject({ canDo: true, move: { to: "2026-12-10" } });
    expect(first("2026-12-10")).toMatchObject({ canDo: false, move: { to: "2026-12-11" } });
  });
  test("dimanche : pas de lendemain dans la semaine, rien n'est proposé ni répété", () => {
    expect(first("2026-12-13").move).toBeNull();
  });
  test("noté d'un geste, l'élément garde sa durée prévue", () => {
    const now = "2026-12-09T10:00:00.000Z";
    for (const date of [TODAY, "2026-12-03"]) {
      const before = first(date);
      expect(before.detail).toMatch(/min$/);
      expect(first(date, [doneEntry(before, date, now)]).detail).toBe(before.detail);
    }
  });
  test("48 h entre deux jours de jambes", () => {
    const s = studio();
    const legs = {
      title: "Corps",
      steps: [{ id: "x", slug: "squat", label: "Squat", dose: { sets: 3, reps: 8 } }],
    };
    for (const x of s.seances) if (x.slug !== "matin") x.phases = [legs] as never;
    s.programmes[0]!.blocks[0]!.days = {
      jeu: { items: [{ seance: "renfo-a", main: true }] },
      sam: { items: [{ seance: "renfo-b", main: true }] },
    };
    const c = calendarContext({
      studio: s,
      programme: s.programmes[0]!,
      entries: [],
      today: TODAY,
    });
    expect(calendarDay(c, "2026-12-10").lines[0]!.move).toEqual({
      why: "Il faut 48 h entre deux jours de jambes.",
    });
  });
  test("l'entrée écrite rend le jour fait, ou décalé", () => {
    const c = ctx();
    const now = "2026-12-09T10:00:00.000Z";
    const did = doneEntry(first(TODAY), TODAY, now)!;
    expect(did).toMatchObject({ kind: "seance", seance: "souple", status: "declared" });
    expect(day(TODAY, [did]).lines.map((l) => l.status)).toEqual(["done"]);
    const moved = moveToNextDay(c, first(TODAY), TODAY, now)!;
    expect(moved).toMatchObject({
      choice: "moved",
      to: "2026-12-10",
      programme: "plan-a",
      week: 2,
    });
    expect(day("2026-12-10", [moved]).lines.map((l) => l.name)).toEqual(["Marche", "Souplesse"]);
    const walk = doneEntry(day("2026-12-03").lines[0]!, "2026-12-03", now)!;
    expect(walk).toMatchObject({ kind: "activity", activity: "marche", label: "Marche" });
  });
  test("ce qui vient d'un simple geste se défait ; une séance menée ou notée, non", () => {
    const declared = done({ status: "declared", durationSec: 0 });
    expect(first("2026-12-07", [declared]).undo).toMatchObject({ id: "s1" });
    expect(first("2026-12-07", [done()]).undo).toBeNull();
    expect(
      first("2026-12-07", [done({ status: "declared", durationSec: 0, note: "x" })]).undo,
    ).toBeNull();
    expect(first("2026-12-07", [imprevu()]).undo).toMatchObject({ kind: "imprevu" });
    // Déjà faite à son jour d'arrivée : rien à remettre.
    expect(first("2026-12-07", [imprevu(), done({ date: "2026-12-08" })]).undo).toBeNull();
  });
});

describe("la semaine et le mois", () => {
  test("lundi à dimanche, semaine du plan", () => {
    const w = calendarWeek(ctx(), TODAY);
    expect(w).toMatchObject({ title: "Semaine du 7 déc.", week: 2 });
    expect(w.days.map((d) => d.date)).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
    expect(calendarWeek(ctx(), "2026-11-24").week).toBeNull();
  });
  test("cases entières, points par sorte et par état", () => {
    const m = studioMonth(
      ctx([done(), imprevu({ id: "i", date: TODAY, seance: "souple" })]),
      "2026-12",
    );
    expect(m.title).toBe("Décembre 2026");
    expect(m.cells).toHaveLength(35);
    expect(m.cells[0]).toMatchObject({ date: "2026-11-30", outside: true });
    const at = (d: string) => m.cells.find((c) => c.date === d)!.dots;
    expect(at("2026-12-07")).toEqual([{ sorte: "force", state: "done" }]);
    expect(at("2026-12-02")).toEqual([{ sorte: "souplesse", state: "missed" }]);
    expect(at("2026-12-10")).toEqual([{ sorte: "souffle", state: "planned" }]);
    expect(at(TODAY)).toEqual([]);
  });
  test("un bilan mesure : ni « Force » ni autre sorte sur son point", () => {
    const bilan = { ven: { items: [{ seance: "bilan", main: true }] } };
    const m = studioMonth(ctx([], { blocks: [{ weeks: 4, days: bilan, changes: [] }] }), "2026-12");
    expect(m.cells.find((c) => c.date === "2026-12-11")!.dots).toEqual([
      { sorte: null, state: "planned" },
    ]);
  });
  test("bornes : du premier jour connu à la fin du plan", () => {
    expect(studioMonth(ctx(), "2026-12")).toMatchObject({ prev: "2026-11", next: null });
    expect(studioMonth(ctx(), "2026-11")).toMatchObject({ prev: null, next: "2026-12" });
    expect(
      studioMonth(ctx([], { weeks: 8, blocks: [{ weeks: 8, days, changes: [] }] }), "2026-12").next,
    ).toBe("2027-01");
  });
});
