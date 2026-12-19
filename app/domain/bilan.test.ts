import { describe, expect, it } from "vitest";
import { bundleFixture } from "../test/fixtures/bundle.ts";
import {
  answerTest,
  bilanIssues,
  bilanResult,
  bilanWhere,
  canValidate,
  choiceMode,
  isBilan,
  nextBilan,
  programmeTestIssues,
  testPosition,
} from "./bilan.ts";
import { isHeldDay } from "./held.ts";
import { SeanceEntry, isCleanStep, type JournalEntry, type ReleveEntry } from "./journal.ts";
import {
  buildPlan,
  buildSegments,
  createPlayer,
  reducePlayer,
  toSeanceEntry,
  type PlanStep,
  type PlayerState,
} from "./player.ts";
import { RepereFrontmatter, releveAt, releveEntry, type Repere } from "./reperes.ts";
import { settle } from "./settle.ts";

const make = (slug: string, data: object): Repere => ({
  ...RepereFrontmatter.parse({ label: slug, ...data }),
  slug,
});

const step = (id: string, extra: object = {}) => ({ id, label: `Étape ${id}`, ...extra });
const seance = (...steps: { id: string; label: string; repere?: string }[]) => ({
  phases: [{ steps }],
});
const reperes = new Map<string, { status?: "paused" }>([
  ["planche", {}],
  ["pause", { status: "paused" }],
  ["pont", {}],
]);

describe("isBilan", () => {
  it("vrai dès qu'une étape vise un test", () => {
    expect(isBilan(seance(step("a"), step("b", { repere: "planche" })))).toBe(true);
  });
  it("faux sans étape de test", () => {
    expect(isBilan(seance(step("a")))).toBe(false);
  });
});

describe("programmeTestIssues", () => {
  const t = (week: number, repere: string) => ({ week, day: "lun" as const, repere });
  it("rien sans test ou avec des tests connus", () => {
    expect(programmeTestIssues(undefined, reperes)).toEqual([]);
    expect(programmeTestIssues([t(1, "planche"), t(2, "pont")], reperes)).toEqual([]);
  });
  it("test inconnu ou en pause, avec la semaine", () => {
    const [a, b, ...rest] = programmeTestIssues([t(1, "nope"), t(3, "pause")], reperes);
    expect(rest).toEqual([]);
    expect(a).toContain("tests.0");
    expect(a).toContain("« nope » introuvable");
    expect(b).toContain("« pause » en pause");
  });
});

describe("bilanIssues", () => {
  it("rien pour une séance ordinaire, même avec un slug inconnu ailleurs", () => {
    expect(bilanIssues(seance(step("a")), reperes)).toEqual([]);
  });
  it("accepte un bilan : échauffement puis tests", () => {
    const s = seance(step("a"), step("b", { repere: "planche" }), step("c", { repere: "pont" }));
    expect(bilanIssues(s, reperes)).toEqual([]);
  });
  it("test inconnu, message avec l'étape", () => {
    const [m, ...rest] = bilanIssues(seance(step("a"), step("b", { repere: "nope" })), reperes);
    expect(rest).toEqual([]);
    expect(m).toContain("étape b");
    expect(m).toContain("« nope » introuvable");
  });
  it("test en pause", () => {
    const [m] = bilanIssues(seance(step("a"), step("b", { repere: "pause" })), reperes);
    expect(m).toContain("étape b");
    expect(m).toContain("en pause");
  });
  it("test cité deux fois", () => {
    const s = seance(step("a"), step("b", { repere: "planche" }), step("c", { repere: "planche" }));
    const issues = bilanIssues(s, reperes);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("étape c");
    expect(issues[0]).toContain("deux fois");
  });
  it("test avant toute étape ordinaire", () => {
    const s = seance(step("b", { repere: "planche" }), step("a"));
    const issues = bilanIssues(s, reperes);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("étape b");
    expect(issues[0]).toContain("échauffement");
  });
});

const planche = make("planche", { kind: "palier", paliers: ["Genoux", "Pieds", "Une jambe"] });
const pompes = make("pompes", { kind: "nombre", paliers: [5, 10] });
const DATE = "2026-11-23";
const T0 = Date.parse(`${DATE}T08:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString();

const ordinary = (id: string): PlanStep => ({
  step: { id, label: `Étape ${id}` },
  phase: "Échauffement",
  adjusted: false,
  caution: false,
  segments: buildSegments(undefined),
});
const testStep = (id: string, repere: Repere): PlanStep => ({
  step: { id, label: "", repere: repere.slug },
  phase: "Bilan",
  repere,
  adjusted: false,
  caution: false,
  segments: buildSegments(undefined),
});
/** Échauffement, deux tests, retour au calme. */
const plan = [ordinary("e1"), testStep("t1", planche), testStep("t2", pompes), ordinary("r1")];

const morning = releveEntry({
  repere: planche,
  date: DATE,
  value: 1,
  note: "Matin",
  now: `${DATE}T07:00:00.000Z`,
});

/** Joue un « Valider » / « Je passe » : état suivant et journal mis à jour (comme Dexie). */
function answer(
  state: PlayerState,
  entries: JournalEntry[],
  value: number | null,
  now: number,
): { state: PlayerState; entries: JournalEntry[]; write: ReleveEntry | null } {
  const step = plan[state.stepIndex]!;
  const r = answerTest({ step, state, entries, date: DATE, value, now });
  const next = reducePlayer(plan, state, r.event);
  const rest = r.write ? entries.filter((e) => e.id !== r.write!.id) : entries;
  return { state: next, entries: r.write ? [...rest, r.write] : entries, write: r.write };
}

/** Lecteur posé sur le premier test (échauffement fait). */
const atFirstTest = () =>
  reducePlayer(plan, createPlayer(plan, T0), { type: "primary", now: T0 + 1000 });

describe("testPosition", () => {
  it("compte les tests seulement, échauffement sauté", () => {
    expect(testPosition(plan, 0)).toBeNull();
    expect(testPosition(plan, 1)).toEqual({ n: 1, total: 2 });
    expect(testPosition(plan, 2)).toEqual({ n: 2, total: 2 });
    expect(testPosition(plan, 3)).toBeNull();
    expect(testPosition(plan, 4)).toBeNull();
  });
});

describe("buildPlan d'un test", () => {
  it("`dose.hold` sur un test : un seul segment manuel, ni minuteur ni côté", () => {
    const seance = {
      slug: "bilan",
      title: "Bilan",
      phases: [
        {
          title: "Tout",
          steps: [
            { id: "e1", label: "Marche" },
            { id: "t1", repere: "planche", label: "", dose: { hold: 20, side: true, rest: 30 } },
          ],
        },
      ],
    };
    const b = {
      ...bundleFixture,
      seances: [...bundleFixture.seances, seance],
      reperes: [planche],
    } as unknown as typeof bundleFixture;
    const p = buildPlan({ bundle: b, seance: "bilan", day: "lun", week: null, adjustments: [] });
    expect(p[1]!.segments).toEqual([
      { kind: "work", mode: "manual", label: "Fait", set: 1, sets: 1 },
    ]);
  });
});

describe("answerTest", () => {
  it("valider : relevé du jour écrit, étape faite, test suivant", () => {
    const r = answer(atFirstTest(), [], 2, T0 + 2000);
    expect(r.write).toMatchObject({ kind: "releve", repere: "planche" });
    expect(r.write).toMatchObject({ date: DATE, value: 2, updatedAt: iso(T0 + 2000) });
    expect(r.state.stepIndex).toBe(2);
    expect(r.state.tests?.t1).toEqual({ before: null, value: 2 });
    expect(r.state.skipped[1]).toBeNull();
    expect(r.state.setsDone[1]).toBe(1);
  });

  it("valider garde la note d'un relevé du même jour", () => {
    const r = answer(atFirstTest(), [morning], 2, T0 + 2000);
    expect(r.write).toMatchObject({ value: 2, note: "Matin" });
    expect(r.state.tests?.t1?.before).toEqual(morning);
  });

  it("passer d'emblée : rien n'est écrit, le relevé du matin reste", () => {
    const r = answer(atFirstTest(), [morning], null, T0 + 2000);
    expect(r.write).toBeNull();
    expect(r.entries).toEqual([morning]);
    expect(r.state.stepIndex).toBe(2);
    expect(r.state.skipped[1]).toEqual({});
    expect(r.state.tests?.t1).toEqual({ before: morning, value: null });
  });

  it("valider → précédent → autre valeur", () => {
    const a = answer(atFirstTest(), [], 2, T0 + 2000);
    const back = reducePlayer(plan, a.state, { type: "previous", now: T0 + 3000 });
    expect(back.stepIndex).toBe(1);
    expect(back.tests?.t1).toEqual({ before: null, value: 2 });
    const b = answer(back, a.entries, 3, T0 + 4000);
    expect(b.write).toMatchObject({ value: 3 });
    expect(b.entries.filter((e) => e.kind === "releve")).toHaveLength(1);
    expect(b.state.tests?.t1).toEqual({ before: null, value: 3 });
  });

  it("valider → précédent → passer, sans relevé avant : relevé effacé", () => {
    const a = answer(atFirstTest(), [], 2, T0 + 2000);
    const back = reducePlayer(plan, a.state, { type: "previous", now: T0 + 3000 });
    const b = answer(back, a.entries, null, T0 + 4000);
    expect(b.write).toMatchObject({ id: a.write!.id, removed: true, updatedAt: iso(T0 + 4000) });
    expect(releveAt(b.entries, "planche", DATE)).toBeUndefined();
    expect(b.state.skipped[1]).toEqual({});
  });

  it("valider → précédent → passer, avec relevé du matin : rétabli tel quel", () => {
    const a = answer(atFirstTest(), [morning], 2, T0 + 2000);
    const back = reducePlayer(plan, a.state, { type: "previous", now: T0 + 3000 });
    const b = answer(back, a.entries, null, T0 + 4000);
    expect(b.write).toEqual({ ...morning, updatedAt: iso(T0 + 4000) });
    expect(releveAt(b.entries, "planche", DATE)).toMatchObject({ value: 1, note: "Matin" });
  });

  it("valider → passer → valider → passer : `before` d'origine", () => {
    let s = atFirstTest();
    let entries: JournalEntry[] = [morning];
    let t = T0 + 2000;
    for (const value of [2, null, 3, null] as const) {
      const r = answer(s, entries, value, (t += 1000));
      entries = r.entries;
      s = reducePlayer(plan, r.state, { type: "previous", now: (t += 1000) });
      expect(s.tests?.t1?.before).toEqual(morning);
    }
    expect(releveAt(entries, "planche", DATE)).toMatchObject({ value: 1, note: "Matin" });
  });

  it("passer puis passer encore : rien n'est écrit deux fois", () => {
    const a = answer(atFirstTest(), [morning], null, T0 + 2000);
    const back = reducePlayer(plan, a.state, { type: "previous", now: T0 + 3000 });
    expect(answer(back, a.entries, null, T0 + 4000).write).toBeNull();
  });

  it("un test hors de l'étape en cours n'agit pas", () => {
    const s = atFirstTest();
    const e = { type: "test" as const, id: "t2", before: null, value: 1, now: T0 + 2000 };
    expect(reducePlayer(plan, s, e)).toBe(s);
  });

  it("en pause : valider clôt la pause", () => {
    const paused = reducePlayer(plan, atFirstTest(), { type: "pause", now: T0 + 2000 });
    const r = answer(paused, [], 1, T0 + 5000);
    expect(r.state.pausedAt).toBeNull();
    expect(r.state.pausedMs).toBe(3000);
    expect(r.state.stepIndex).toBe(2);
  });

  it("refaire et ancien état sans `tests` : rien ne casse", () => {
    const old = atFirstTest();
    expect(old.tests).toBeUndefined();
    const r = answer(old, [], null, T0 + 2000);
    expect(r.state.tests?.t1).toEqual({ before: null, value: null });
    const a = answer(atFirstTest(), [], 2, T0 + 2000);
    const back = reducePlayer(plan, a.state, { type: "previous", now: T0 + 3000 });
    const again = reducePlayer(plan, back, { type: "restart", now: T0 + 3500 });
    expect(again.tests).toEqual(a.state.tests);
  });
});

describe("bilan au journal", () => {
  const args = (stopped?: boolean) => ({
    id: "bilan-1",
    seance: "bilan",
    date: DATE,
    now: T0 + 60_000,
    ...(stopped && { stopped }),
  });

  it("test fait → fait, passé → passé, sans dose faite ; jamais une étape propre", () => {
    let s = atFirstTest();
    s = answer(s, [], 2, T0 + 2000).state;
    s = answer(s, [], null, T0 + 3000).state;
    s = reducePlayer(plan, s, { type: "primary", now: T0 + 4000 });
    const entry = toSeanceEntry(plan, s, args());
    expect(entry.steps[1]).toMatchObject({ id: "t1", repere: "planche", state: "done" });
    expect(entry.steps[1]!.done).toBeUndefined();
    expect(entry.steps[2]).toMatchObject({ id: "t2", repere: "pompes", state: "skipped" });
    expect(isCleanStep(entry.steps[1]!, entry)).toBe(false);
    expect(SeanceEntry.safeParse(entry).success).toBe(true);
  });

  it("bilan mené au bout, tests tous passés : jour tenu", () => {
    let s = atFirstTest();
    s = answer(s, [], null, T0 + 2000).state;
    s = answer(s, [], null, T0 + 3000).state;
    s = reducePlayer(plan, s, { type: "primary", now: T0 + 4000 });
    const entry = toSeanceEntry(plan, s, args());
    expect(isHeldDay(DATE, [entry], null)).toBe(true);
  });

  it("bilan arrêté : jour non tenu, relevés gardés", () => {
    const a = answer(atFirstTest(), [], 2, T0 + 2000);
    const row = { seance: "bilan", date: DATE, week: null, plan, state: a.state };
    const { entry, discard } = settle(row, "2026-11-24", T0 + 86_400_000);
    expect(discard).toBe(true);
    expect(entry?.status).toBe("stopped");
    const entries = [...a.entries, entry!];
    expect(isHeldDay(DATE, entries, null)).toBe(false);
    expect(releveAt(entries, "planche", DATE)).toMatchObject({ value: 2 });
  });
});

describe("bilanWhere", () => {
  it("« Bilan · » et la partie du test, « Mesure » sans partie", () => {
    expect(bilanWhere(make("a", { kind: "temps", paliers: [10], part: "force" }))).toBe(
      "Bilan · Force",
    );
    expect(bilanWhere(make("b", { kind: "palier", paliers: ["x"], part: "geste" }))).toBe(
      "Bilan · Geste",
    );
    expect(bilanWhere(make("c", { kind: "nombre", paliers: [1] }))).toBe("Bilan · Mesure");
  });
});

describe("answerTest, combien", () => {
  it("les deux côtés sont passés au relevé et à l'événement", () => {
    const state = atFirstTest();
    const step = plan[state.stepIndex]!;
    const sides = { left: 2, right: 1 };
    const r = answerTest({ step, state, entries: [], date: DATE, value: 1, sides, now: T0 + 2000 });
    expect(r.write).toMatchObject({ value: 1, sides });
    expect(reducePlayer(plan, state, r.event).tests?.[step.step.id]?.sides).toEqual(sides);
  });

  it("`amount` est passé au relevé et à l'événement", () => {
    const state = atFirstTest();
    const step = plan[state.stepIndex]!;
    const r = answerTest({
      step,
      state,
      entries: [],
      date: DATE,
      value: 2,
      amount: 8,
      now: T0 + 2000,
    });
    expect(r.write).toMatchObject({ value: 2, amount: 8 });
    expect(r.event).toMatchObject({ type: "test", amount: 8 });
    expect(reducePlayer(plan, state, r.event).tests?.[step.step.id]?.amount).toBe(8);
  });
});

describe("choiceMode", () => {
  const steps = (paliers: string[], images?: (string | null)[]) =>
    make("t", { kind: "palier", paliers, ...(images && { images }) });
  it("deux paliers, deux images : deux grandes images", () => {
    expect(choiceMode(steps(["a", "b"], ["a.png", "b.png"]))).toBe("pair");
  });
  it("deux paliers dont un sans image : échelle", () => {
    expect(choiceMode(steps(["a", "b"], ["a.png", null]))).toBe("ladder");
  });
  it("quatre ou six paliers illustrés : échelle", () => {
    expect(choiceMode(steps(["a", "b", "c", "d"], ["a.png", "b.png", null, "d.png"]))).toBe(
      "ladder",
    );
    expect(choiceMode(steps(["a", "b", "c", "d", "e", "f"], Array(6).fill("x.png")))).toBe(
      "ladder",
    );
  });
  it("paliers sans image : liste", () => {
    expect(choiceMode(steps(["a", "b", "c"]))).toBe("list");
    expect(choiceMode(steps(["a", "b"], [null, null]))).toBe("list");
  });
  it("nombre, temps : saisie", () => {
    expect(choiceMode(make("n", { kind: "nombre", paliers: [5] }))).toBe("number");
    expect(choiceMode(make("s", { kind: "temps", paliers: [20] }))).toBe("number");
  });
});

describe("canValidate", () => {
  const steps = make("t", { kind: "palier", paliers: ["a", "b"] });
  const time = make("s", { kind: "temps", paliers: [20] });
  it("rien de choisi : non", () => {
    expect(canValidate(steps, null)).toBe(false);
    expect(canValidate(time, null)).toBe(false);
  });
  it("« Pas encore » (0) vaut un choix pour un palier", () => {
    expect(canValidate(steps, 0)).toBe(true);
    expect(canValidate(steps, 2)).toBe(true);
    expect(canValidate(steps, 3)).toBe(false);
  });
  it("une mesure : une valeur positive ou nulle", () => {
    expect(canValidate(time, 0)).toBe(true);
    expect(canValidate(time, 35)).toBe(true);
    expect(canValidate(time, -1)).toBe(false);
  });
});

describe("bilanResult", () => {
  const before = (
    repere: Repere,
    date: string,
    value: number,
    extra: object = {},
  ): ReleveEntry => ({
    ...releveEntry({ repere, date, value, now: `${date}T07:00:00.000Z` }),
    ...extra,
  });
  const run = (
    tests: Record<string, { before: ReleveEntry | null; value: number | null }>,
    entries: JournalEntry[],
  ) => bilanResult({ plan, tests, entries, date: DATE });

  it("hausse : ancien → nouveau", () => {
    const r = run({ t1: { before: null, value: 2 } }, [before(planche, "2026-11-16", 1)]);
    expect(r.changed).toEqual([{ slug: "planche", label: "planche", from: "Genoux", to: "Pieds" }]);
    expect(r.first).toEqual([]);
  });

  it("baisse : même groupe, même forme", () => {
    const r = run({ t1: { before: null, value: 1 } }, [before(planche, "2026-11-16", 3)]);
    expect(r.changed).toEqual([
      { slug: "planche", label: "planche", from: "Une jambe", to: "Genoux" },
    ]);
  });

  it("même valeur : pareil", () => {
    const r = run({ t2: { before: null, value: 10 } }, [before(pompes, "2026-11-16", 10)]);
    expect(r.same).toEqual([{ slug: "pompes", label: "pompes", to: "10 fois" }]);
    expect(r.changed).toEqual([]);
  });

  it("aucun relevé d'un jour antérieur : première fois", () => {
    const r = run({ t1: { before: null, value: 2 } }, []);
    expect(r.first).toEqual([{ slug: "planche", label: "planche", to: "Pieds" }]);
  });

  it("le relevé du matin n'est pas une référence", () => {
    const r = run({ t1: { before: morning, value: 2 } }, [morning, before(planche, DATE, 2)]);
    expect(r.first).toHaveLength(1);
    expect(r.changed).toEqual([]);
  });

  it("relevé effacé ou d'un autre test : ignoré", () => {
    const gone = before(planche, "2026-11-16", 1, { removed: true });
    const other = before(pompes, "2026-11-16", 5);
    const r = run({ t1: { before: null, value: 2 } }, [gone, other]);
    expect(r.first).toHaveLength(1);
  });

  it("la référence est le dernier relevé antérieur", () => {
    const r = run({ t1: { before: null, value: 3 } }, [
      before(planche, "2026-11-09", 1),
      before(planche, "2026-11-16", 2),
    ]);
    expect(r.changed[0]).toMatchObject({ from: "Pieds", to: "Une jambe" });
  });

  it("ancienne mesure : ne se compare pas, première fois", () => {
    const old = before(planche, "2026-11-16", 1, { unit: "temps", text: "25 s" });
    const r = run({ t1: { before: null, value: 2 } }, [old]);
    expect(r.first).toHaveLength(1);
    expect(r.changed).toEqual([]);
  });

  it("référence déclarée ou passée : première fois, jamais « de … à … »", () => {
    for (const mode of ["declare", "inconnu", "passe"]) {
      const r = run({ t1: { before: null, value: 1 } }, [
        before(planche, "2026-11-16", 3, { mode }),
      ]);
      expect(r.first).toHaveLength(1);
      expect(r.changed).toEqual([]);
    }
  });

  it("« Pas encore » est un palier comme un autre", () => {
    const r = run({ t1: { before: null, value: 0 } }, [before(planche, "2026-11-16", 2)]);
    expect(r.changed[0]).toMatchObject({ from: "Pieds", to: "Pas encore" });
  });

  it("passé : listé ; jamais atteint : nulle part", () => {
    const r = run({ t1: { before: null, value: null } }, []);
    expect(r.skipped).toEqual([{ slug: "planche", label: "planche" }]);
    expect(r.first.concat(r.same as never, r.changed as never)).toEqual([]);
    expect(r.skipped).toHaveLength(1);
  });

  it("étape ordinaire ignorée, ordre du plan gardé", () => {
    const r = run({ t1: { before: null, value: 1 }, t2: { before: null, value: 5 } }, []);
    expect(r.first.map((x) => x.slug)).toEqual(["planche", "pompes"]);
  });
});

describe("nextBilan", () => {
  const bilan = {
    slug: "bilan",
    title: "Bilan de forme",
    minutes: 20,
    phases: [
      {
        title: "Tout",
        steps: [
          { id: "e1", label: "Marche" },
          { id: "t1", repere: "planche", label: "" },
          { id: "t2", repere: "pont", label: "" },
        ],
      },
    ],
  };
  // Samedi de la semaine 2 : 2026-11-14.
  const bundleOn = (days: string[] = ["sam"], weeks = [2]) =>
    ({
      ...bundleFixture,
      seances: [...bundleFixture.seances, bilan],
      programme: {
        ...bundleFixture.programme!,
        schedule: bundleFixture.programme!.schedule.map((w) =>
          weeks.includes(w.week)
            ? {
                ...w,
                days: {
                  ...w.days,
                  ...Object.fromEntries(
                    days.map((d) => [d, { items: [{ seance: "bilan", main: true }] }]),
                  ),
                },
              }
            : w,
        ),
      },
    }) as unknown as typeof bundleFixture;
  const imprevu = (choice: string, date: string, extra: object = {}) =>
    ({
      kind: "imprevu",
      id: `i-${date}`,
      date,
      seance: "bilan",
      choice,
      ...extra,
    }) as unknown as JournalEntry;

  it("le prochain bilan du programme, avec ses tests et sa durée", () => {
    expect(nextBilan({ bundle: bundleOn(), entries: [], today: "2026-11-03" })).toEqual({
      date: "2026-11-14",
      seance: "bilan",
      title: "Bilan de forme",
      tests: 2,
      minutes: 20,
    });
  });
  it("aujourd'hui compte tant qu'il n'est pas fait", () => {
    const b = bundleOn();
    expect(nextBilan({ bundle: b, entries: [], today: "2026-11-14" })?.date).toBe("2026-11-14");
    const done = {
      kind: "seance",
      id: "s",
      date: "2026-11-14",
      seance: "bilan",
      status: "done",
    } as unknown as JournalEntry;
    expect(nextBilan({ bundle: b, entries: [done], today: "2026-11-14" })).toBeNull();
    expect(
      nextBilan({ bundle: bundleOn(["sam"], [2, 3]), entries: [done], today: "2026-11-14" })?.date,
    ).toBe("2026-11-21");
  });
  it("décalé : au jour d'arrivée ; retiré : suivant ou rien", () => {
    const b = bundleOn();
    const moved = imprevu("moved", "2026-11-14", { to: "2026-11-16" });
    expect(nextBilan({ bundle: b, entries: [moved], today: "2026-11-03" })?.date).toBe(
      "2026-11-16",
    );
    const dropped = imprevu("dropped", "2026-11-14");
    expect(nextBilan({ bundle: b, entries: [dropped], today: "2026-11-03" })).toBeNull();
  });
  it("aucun : sans bilan, sans programme, après la fin", () => {
    expect(nextBilan({ bundle: bundleFixture, entries: [], today: "2026-11-03" })).toBeNull();
    expect(
      nextBilan({ bundle: { ...bundleOn(), programme: null }, entries: [], today: "2026-11-03" }),
    ).toBeNull();
    expect(nextBilan({ bundle: bundleOn(), entries: [], today: "2026-11-15" })).toBeNull();
  });
  it("durée absente : null", () => {
    const b = bundleOn();
    const s = b.seances.map((x) => (x.slug === "bilan" ? { ...x, minutes: undefined } : x));
    expect(
      nextBilan({ bundle: { ...b, seances: s }, entries: [], today: "2026-11-03" })?.minutes,
    ).toBeNull();
  });
});

describe("answerTest, départ", () => {
  it("« Je passe » écrit un relevé passé à 0", () => {
    const r = answerTest({
      step: plan[1]!,
      state: atFirstTest(),
      entries: [],
      date: DATE,
      value: null,
      depart: true,
      now: T0 + 2000,
    });
    expect(r.write).toMatchObject({ repere: "planche", value: 0, mode: "passe", date: DATE });
  });
  it("« Je passe » garde la note déjà écrite ce jour-là", () => {
    const morning = releveEntry({
      repere: planche,
      date: DATE,
      value: 2,
      note: "Bras lourds",
      now: "2026-11-23T07:00:00.000Z",
    });
    const r = answerTest({
      step: plan[1]!,
      state: atFirstTest(),
      entries: [morning],
      date: DATE,
      value: null,
      depart: true,
      now: T0 + 2000,
    });
    expect(r.write).toMatchObject({ value: 0, mode: "passe", note: "Bras lourds" });
  });
  it("hors départ, « Je passe » n'écrit toujours rien", () => {
    const r = answerTest({
      step: plan[1]!,
      state: atFirstTest(),
      entries: [],
      date: DATE,
      value: null,
      now: T0 + 2000,
    });
    expect(r.write).toBeNull();
  });
});
