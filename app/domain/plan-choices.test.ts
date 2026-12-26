import { describe, expect, test } from "vitest";
import { planAlerts } from "./plan-alerts.ts";
import {
  applyFix,
  dropNote,
  PLAN_STEPS,
  planChoices,
  replaceItem,
  setItemMinutes,
  setPlanRounds,
} from "./plan-choices.ts";
import { bumpDose } from "./dose-edit.ts";
import { itemRises, type PlanContext } from "./plan-grid.ts";
import type { Regle } from "./regles.ts";
import type { Block, Day, DayItem, DayPlan, Exercise, Programme, Seance } from "./schema.ts";
import { daysOfWeek, fromWeekType, setException, toWeekType, type WeekType } from "./week-type.ts";

const exo = (slug: string, movement?: Exercise["movement"], type: Exercise["type"] = "renfo") =>
  ({ slug, name: slug, type, ...(movement && { movement }) }) as Exercise;
const se = (slug: string, exercise: string, more: Partial<Seance> = {}): Seance => ({
  slug,
  title: slug.toUpperCase(),
  notes: "",
  type: "renfo",
  phases: [
    {
      title: "Corps",
      steps: [
        {
          id: "x",
          slug: exercise,
          label: exercise,
          dose: { sets: exercise === "squat" ? 3 : 2, reps: 8 },
        },
      ],
    },
  ],
  ...more,
});
const S = (seance: string, main?: boolean): DayItem => ({ seance, ...(main && { main }) });
const SEANCES = [
  se("actuelle", "pompe"),
  se("bras", "tirage"),
  se("autre", "tirage"),
  se("jambes", "squat"),
  se("jambes-deux", "squat"),
  se("etirer", "etire", { type: "souplesse" }),
  se("bureau", "tirage", { quick: true }),
  se("quotidien", "tirage", { daily: true }),
  se("depart", "tirage", { depart: true }),
];
const ctx = (
  days: Partial<Record<Day, DayPlan>>,
  seances = SEANCES,
  more: Partial<Programme> = {},
): PlanContext => ({
  seances,
  exercises: [
    exo("pompe", "pousser"),
    exo("tirage", "tirer"),
    exo("squat", "cuisses"),
    exo("etire", undefined, "souplesse"),
  ],
  programme: {
    slug: "plan",
    name: "Plan",
    start: "2030-01-07",
    weeks: 4,
    goal: "",
    rules: [],
    notes: "",
    blocks: [{ weeks: 4, days: days as Block["days"], changes: [] }],
    ...more,
  },
});
const withPlan = (c: PlanContext, w: WeekType): PlanContext => ({
  ...c,
  programme: { ...c.programme, ...fromWeekType(w) },
});
const slugs = (c: PlanContext, regles: Regle[] = [], day: Day = "mar") =>
  planChoices(c, regles, { week: 2, day }, { from: 2, to: 4 }).map((x) =>
    "seance" in x.item ? x.item.seance : x.item.activity,
  );
const attente = (cible: string): Regle => ({
  id: "r",
  genre: "attente",
  cible,
  pourquoi: "Attendre.",
  origine: "moi",
});

const setNote = (w: WeekType, week: number, note: string): WeekType =>
  setException(w, week, "mar", { ...daysOfWeek(w, week).mar!, note });

describe("planChoices", () => {
  test("trois au plus, même sorte d'abord, puis par titre", () => {
    expect(slugs(ctx({ mar: { items: [S("actuelle")] } }))).toEqual(["autre", "bras", "jambes"]);
  });

  test("ce qui ajoute une alerte passe après, avec son titre", () => {
    const c = ctx({ mar: { items: [S("actuelle")] }, mer: { items: [S("jambes")] } });
    const out = planChoices(c, [], { week: 2, day: "mar" }, { from: 2, to: 4 });
    const at = (s: string) => out.find((x) => "seance" in x.item && x.item.seance === s);
    expect(at("autre")?.alert).toBeNull();
    expect(out.map((x) => x.alert === null)).toEqual(
      [...out.map((x) => x.alert === null)].sort((a, b) => Number(b) - Number(a)),
    );
    // Les jambes deux jours de suite passent derrière la souplesse, d'une autre sorte.
    expect(slugs(c)).toEqual(["autre", "bras", "etirer"]);
    const few = { ...c, seances: c.seances.filter((s) => !["autre", "bras"].includes(s.slug)) };
    const last = planChoices(few, [], { week: 2, day: "mar" }, { from: 2, to: 4 }).at(-1)!;
    expect(last.alert).toEqual(expect.any(String));
  });

  test("jamais ce qu'une règle fait attendre : exercice, geste, séance", () => {
    const c = ctx({ mar: { items: [S("actuelle")] } });
    expect(slugs(c, [attente("tirage")])).toEqual(["jambes", "jambes-deux", "etirer"]);
    expect(slugs(c, [attente("tirer")])).toEqual(["jambes", "jambes-deux", "etirer"]);
    expect(slugs(c, [attente("autre")])).toEqual(["bras", "jambes", "jambes-deux"]);
  });

  test("les activités du plan se proposent aussi, avec leur durée", () => {
    const velo: DayItem = { activity: "velo", label: "Vélo", main: true, minutes: [30, 40] };
    const c = ctx({ mar: { items: [S("actuelle")] }, sam: { items: [velo] } }, SEANCES.slice(0, 1));
    expect(planChoices(c, [], { week: 2, day: "mar" }, { from: 2, to: 4 })).toMatchObject([
      { item: { activity: "velo", minutes: [30, 40] }, title: "Vélo", sorte: "souffle" },
    ]);
  });
});

describe("replaceItem", () => {
  const items = (w: WeekType, week: number) => daysOfWeek(w, week).mar?.items ?? [];

  test("garde la place et « main », retire le texte du jour, ne touche pas les autres semaines", () => {
    const c = ctx({ mar: { note: "Doucement", items: [S("bras"), S("actuelle", true)] } });
    const w = replaceItem(
      toWeekType(c.programme),
      "mar",
      { from: 3, to: 4 },
      S("actuelle", true),
      S("autre"),
    );
    expect(items(w, 3)).toEqual([S("bras"), S("autre", true)]);
    expect(daysOfWeek(w, 3).mar?.note).toBeUndefined();
    expect(daysOfWeek(w, 2).mar).toEqual({
      note: "Doucement",
      items: [S("bras"), S("actuelle", true)],
    });
  });

  test("une semaine suivante qui porte autre chose garde ce qu'elle a", () => {
    const c = ctx({ mar: { items: [S("actuelle")] } });
    let w = toWeekType(c.programme);
    w = replaceItem(w, "mar", { from: 4, to: 4 }, S("actuelle"), S("jambes"));
    w = replaceItem(w, "mar", { from: 2, to: 4 }, S("actuelle"), S("bras"));
    expect([1, 2, 3, 4].map((n) => items(w, n)[0])).toEqual([
      S("actuelle"),
      S("bras"),
      S("bras"),
      S("jambes"),
    ]);
  });

  test("repos : ajoute les jours vides ; retirer rend le jour vide ; jamais deux fois la même", () => {
    const w = replaceItem(
      toWeekType(ctx({}).programme),
      "mar",
      { from: 2, to: 4 },
      null,
      S("bras"),
    );
    expect([1, 2, 4].map((n) => items(w, n))).toEqual([[], [S("bras")], [S("bras")]]);
    expect(items(replaceItem(w, "mar", { from: 2, to: 2 }, S("bras"), null), 2)).toEqual([]);
    const both = toWeekType(ctx({ mar: { items: [S("actuelle"), S("bras")] } }).programme);
    expect(
      items(replaceItem(both, "mar", { from: 1, to: 4 }, S("actuelle"), S("bras")), 1),
    ).toEqual([S("bras")]);
  });
});

test("durée : pas de 15 s sur le plan, l'éditeur de séance garde le sien", () => {
  expect(bumpDose({ duration: 30 }, "duration", 1, PLAN_STEPS)).toEqual({ duration: 45 });
  expect(bumpDose({ duration: 15 }, "duration", -1, PLAN_STEPS)).toEqual({ duration: 15 });
  expect(bumpDose({ duration: 30 }, "duration", 1)).toEqual({ duration: 40 });
  expect(bumpDose({ sets: 2, reps: [8, 10] }, "reps", -1, PLAN_STEPS).reps).toEqual([7, 9]);
});

test("setItemMinutes : seulement les semaines où l'activité est là", () => {
  const velo: DayItem = { activity: "velo", label: "Vélo", main: true };
  const w = setItemMinutes(
    toWeekType(ctx({ sam: { items: [velo] } }).programme),
    "sam",
    { from: 2, to: 3 },
    velo,
    [30, 30],
  );
  expect([1, 2, 4].map((n) => daysOfWeek(w, n).sam?.items[0])).toEqual([
    velo,
    { ...velo, minutes: [30, 30] },
    velo,
  ]);
});

test("setPlanRounds : un plan qui visait une autre étape de la phase n'a pas deux valeurs", () => {
  const tours = se("tours", "pompe", {
    phases: [
      {
        title: "Corps",
        rounds: { count: 3, between: 10, rest: 60 },
        steps: [
          { id: "a", slug: "pompe", label: "a", dose: { duration: 30 } },
          { id: "b", slug: "tirage", label: "b", dose: { duration: 30 } },
        ],
      },
    ],
  });
  const c = ctx({ mar: { items: [S("tours")] } }, [tours]);
  const start = setPlanRounds(
    toWeekType(c.programme),
    c,
    { seance: "tours", step: "b" },
    { from: 2, to: 4 },
    4,
  );
  const w = setPlanRounds(start, c, { seance: "tours", step: "a" }, { from: 3, to: 3 }, 5);
  expect(w.rounds).toEqual([
    { week: 2, seance: "tours", step: "b", count: 4 },
    { week: 3, seance: "tours", step: "b", count: 5 },
    { week: 4, seance: "tours", step: "b", count: 4 },
  ]);
});

test("dropNote : le texte part de cette semaine et des suivantes qui portent le même", () => {
  const c = ctx({ mar: { note: "Doucement", items: [S("actuelle")] } });
  const other = setNote(toWeekType(c.programme), 4, "Autre");
  const w = dropNote(other, "mar", 2);
  expect([1, 2, 3, 4].map((n) => daysOfWeek(w, n).mar?.note)).toEqual([
    "Doucement",
    undefined,
    undefined,
    "Autre",
  ]);
  expect(daysOfWeek(w, 2).mar?.items).toEqual([S("actuelle")]);
});

test("itemRises : au-dessus de toutes les semaines d'avant, pour cet élément seulement", () => {
  const c = ctx({ mar: { items: [S("actuelle", true), S("bras")] } }, SEANCES, {
    blocks: [
      {
        weeks: 2,
        days: { mar: { items: [S("actuelle", true), S("bras")] } },
        changes: [],
      },
      {
        weeks: 2,
        days: { mar: { items: [S("actuelle", true), S("bras")] } },
        changes: [{ seance: "bras", step: "x", dose: { sets: 2, reps: 9 } }],
      },
    ] as Programme["blocks"],
  });
  const at = (week: number, seance: string) => itemRises(S(seance), { week, day: "mar" }, c);
  expect([at(1, "bras"), at(2, "bras"), at(3, "bras"), at(4, "bras")]).toEqual([
    false,
    false,
    true,
    false,
  ]);
  expect(at(3, "actuelle")).toBe(false);
});

describe("applyFix", () => {
  test("minutes : la correction proposée fait partir l'avis", () => {
    const velo = (minutes: [number, number]): DayItem => ({
      activity: "velo",
      label: "Vélo",
      main: true,
      minutes,
    });
    const c = ctx({}, SEANCES, {
      weeks: 2,
      blocks: [
        { weeks: 1, days: { sam: { items: [velo([30, 40])] } }, changes: [] },
        { weeks: 1, days: { sam: { items: [velo([60, 80])] } }, changes: [] },
      ],
    });
    const [alert] = planAlerts(c, []).filter((a) => a.fix?.kind === "minutes");
    const next = withPlan(c, applyFix(toWeekType(c.programme), alert!.fix!, c));
    expect(planAlerts(next, []).map((a) => a.key)).not.toContain(alert!.key);
  });

  test("minutes : deux activités le même jour, seule celle de l'avis change", () => {
    const c = ctx({
      mar: {
        items: [
          { activity: "velo", label: "Vélo", main: true, minutes: [50, 60] },
          { activity: "marche", label: "Marche", minutes: [40, 45] },
        ],
      },
    });
    const regle: Regle = {
      id: "marche-courte",
      genre: "max-minutes",
      cible: "marche",
      valeur: 30,
      pourquoi: "Court.",
      origine: "moi",
    };
    const alert = planAlerts(c, [regle]).find((a) => a.key.startsWith("perso:marche-courte"))!;
    const w = applyFix(toWeekType(c.programme), alert.fix!, c);
    expect(daysOfWeek(w, alert.cells[0]!.week).mar!.items).toEqual([
      { activity: "velo", label: "Vélo", main: true, minutes: [50, 60] },
      { activity: "marche", label: "Marche", minutes: [30, 30] },
    ]);
  });

  test("dose : cette semaine seulement", () => {
    const c = ctx({ mar: { items: [S("actuelle")] } });
    const w = applyFix(
      toWeekType(c.programme),
      {
        kind: "dose",
        label: "",
        week: 2,
        seance: "actuelle",
        step: "x",
        dose: { sets: 3, reps: 8 },
      },
      c,
    );
    expect(w.changes).toEqual([
      { week: 2, seance: "actuelle", step: "x", dose: { sets: 3, reps: 8 } },
      { week: 3, seance: "actuelle", step: "x", dose: { sets: 2, reps: 8 } },
    ]);
  });

  test("test : déplacé dans la même semaine, un seul", () => {
    const c = ctx({}, SEANCES, {
      tests: [
        { week: 2, day: "lun", repere: "a" },
        { week: 3, day: "lun", repere: "a" },
      ],
    });
    const w = applyFix(
      toWeekType(c.programme),
      { kind: "test", label: "", from: { week: 2, day: "lun" }, to: "sam" },
      c,
    );
    expect(w.tests).toEqual([
      { week: 2, day: "sam", repere: "a" },
      { week: 3, day: "lun", repere: "a" },
    ]);
  });
});
