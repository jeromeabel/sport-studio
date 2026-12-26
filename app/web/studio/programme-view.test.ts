import { expect, test } from "vitest";
import type { Studio } from "../../domain/studio";
import type { WeekType } from "../../domain/week-type";
import {
  dayChoices,
  daysFrom,
  newWeek,
  evolutionRows,
  noteBeside,
  typeLine,
} from "./programme-view";

const step = { id: "s1", label: "Planche", dose: { sets: 2, hold: 20 } };
const seance = (slug: string, title: string, over = {}) => ({
  slug,
  title,
  notes: "",
  phases: [{ title: "Corps", steps: [step] }],
  ...over,
});
const studio = {
  seances: [
    seance("a", "Renfo", { type: "renfo" }),
    seance("b", "Mobilité", { type: "mobilite" }),
    seance("d", "Départ", { type: "mobilite", depart: true }),
    seance("p", "Pause", { type: "bureau", quick: true }),
    seance("x", "Sans type"),
  ],
  exercises: [],
  programmes: [],
  conseils: [],
  reperes: [{ slug: "r", label: "Tenir la planche" }],
} as unknown as Studio;
const main = (slug: string) => ({ items: [{ seance: slug, main: true as const }] });
const plan: WeekType = {
  weeks: 5,
  type: { lun: main("a") },
  exceptions: [{ week: 2, day: "lun", plan: main("b") }],
  changes: [{ week: 3, seance: "a", step: "s1", dose: { sets: 3, hold: 20 } }],
  rounds: [],
  tests: [{ week: 5, day: "ven", repere: "r" }],
};

test("évolution : une ligne par semaine, seulement ce qui change", () => {
  const rows = evolutionRows(plan, "2026-11-30", studio, "2026-12-09");
  expect(rows.map((r) => r.week)).toEqual([1, 2, 3, 4, 5]);
  expect(rows.map((r) => r.now)).toEqual([false, true, false, false, false]);
  expect(rows[0]).toMatchObject({ days: [], doses: [], tests: [], same: "comme la semaine type" });
  expect(rows[1]!.days).toEqual([
    { day: "lun", name: "Lundi", text: "Mobilité", instead: "Renfo", note: "" },
  ]);
  expect(rows[2]!.doses).toMatchObject([
    { label: "Planche", seance: "Renfo", before: "2 × 20 s", after: "3 × 20 s" },
  ]);
  expect(rows[3]!.same).toBe("comme la semaine type, avec les doses de la semaine 3");
  expect(rows[4]).toMatchObject({
    tests: [{ name: "vendredi", label: "Tenir la planche" }],
    same: "",
  });
});

test("évolution : une note seule ne dit pas « au lieu de », un nom disparu n'est pas montré", () => {
  const rows = evolutionRows(
    {
      ...plan,
      exceptions: [
        { week: 1, day: "lun", plan: { ...main("a"), note: "Doucement" } },
        { week: 2, day: "mar", plan: main("perdue") },
      ],
    },
    "2026-11-30",
    studio,
    "2026-01-01",
  );
  expect(rows[0]!.days[0]).toMatchObject({ text: "Renfo", instead: "", note: "Doucement" });
  expect(rows[1]!.days[0]!.text).toBe("Séance supprimée");
});

test("sous-titre de la semaine type : dit les jours qui en diffèrent", () => {
  expect(typeLine({ ...plan, exceptions: [] })).toBe("répétée chaque semaine");
  expect(typeLine(plan)).toBe("répétée chaque semaine, sauf 1 jour");
});

test("choix d'un jour : le rôle filtre, le bilan de départ n'y est jamais", () => {
  const titles = (role?: Parameters<typeof dayChoices>[1]) =>
    dayChoices(studio, role).flatMap((g) => g.choices.map((c) => c.title));
  expect(titles("force")).toEqual(["Renfo", "Sans type"]);
  expect(titles("souplesse")).toEqual(["Mobilité", "Sans type"]);
  expect(titles("cardio")).toContain("Vélo");
  expect(titles("cardio")).not.toContain("Renfo");
  expect(titles("repos")).toEqual([]);
  expect(titles()).toContain("Pause");
  expect(titles()).not.toContain("Départ");
});

test("semaine neuve : rien sans choix, le repos reste vide, « comme avant » reprend le jour", () => {
  const before = { mar: { items: [{ seance: "b", main: true as const }], note: "Doucement" } };
  expect(newWeek(studio, { lun: { role: "force", key: "" } })).toEqual({});
  expect(newWeek(studio, { lun: { role: "repos", key: "seance:a" } })).toEqual({});
  expect(newWeek(studio, { lun: { role: "force", key: "seance:a" } })).toEqual({ lun: main("a") });
  expect(newWeek(studio, { mar: { role: "", key: "before" } }, before)).toEqual(before);
  // Un jour qu'on ne garde pas ne revient pas de la semaine d'origine.
  expect(newWeek(studio, {}, before)).toEqual({});
});

test("noteBeside : ni Markdown, ni titre redit", () => {
  expect(noteBeside("**Renfo du haut** : 25 min", "Renfo du haut · Pause en plus")).toBe("25 min");
  expect(noteBeside("Journée *calme*", "Renfo du haut")).toBe("Journée calme");
  expect(noteBeside(undefined, "")).toBe("");
});

test("partir d'une autre semaine garde les jours touchés à la main", () => {
  const type = { lun: main("a"), mar: main("b"), mer: main("a") };
  const days = {
    lun: { role: "force" as const, key: "seance:b" },
    jeu: { role: "" as const, key: "" },
  };
  expect(daysFrom(type, days, new Set(["lun", "mar", "jeu"]))).toEqual({
    lun: { role: "force", key: "seance:b" },
    mer: { role: "", key: "before" },
    jeu: { role: "", key: "" },
  });
  // Semaine vide : « Comme avant » n'a plus de sens, le reste demeure.
  expect(daysFrom({}, { lun: { role: "", key: "before" } }, new Set(["lun"]))).toEqual({
    lun: { role: "", key: "" },
  });
  expect(daysFrom({}, { lun: { role: "", key: "before" } }, new Set())).toEqual({});
});
