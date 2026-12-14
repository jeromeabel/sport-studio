// @vitest-environment jsdom
import { expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import type { Exercise, Programme, Seance } from "../../../domain/schema";
import WeekCoverage from "./WeekCoverage.vue";

const pompes: Exercise = {
  slug: "pompes",
  name: "Pompes",
  type: "renfo",
  zones: [],
  equipment: [],
  postures: [],
  private: false,
  cues: [],
  notes: "",
  movement: "pousser",
  muscles: { principal: ["poitrine"], aide: ["bras"] },
};
const coquillage: Exercise = {
  ...pompes,
  slug: "coquillage",
  movement: undefined,
  muscles: undefined,
};
const haut: Seance = {
  slug: "haut",
  title: "Haut",
  notes: "",
  phases: [
    {
      title: "Corps",
      steps: [
        { id: "p", slug: "pompes", label: "Pompes", dose: { sets: 2, reps: 8 } },
        { id: "c", slug: "coquillage", label: "Coquillage" },
      ],
    },
  ],
};
const day = { items: [{ seance: "haut", main: true as const }] };
const programme: Programme = {
  slug: "p",
  name: "P",
  start: "2026-11-30",
  weeks: 3,
  goal: "",
  rules: [],
  notes: "",
  blocks: [
    { weeks: 2, days: { lun: day, jeu: day }, changes: [] },
    {
      weeks: 1,
      days: { mar: day },
      changes: [{ seance: "haut", step: "p", dose: { sets: 3, reps: 8 } }],
    },
  ],
};
const table = (over: { today?: string; block?: number } = {}) =>
  mount(WeekCoverage, {
    props: {
      programme,
      seances: [haut],
      exercises: [pompes, coquillage],
      today: "2026-12-03",
      ...over,
    },
  });
const row = (w: ReturnType<typeof table>, m: string) =>
  w.findAll(`[data-movement=${m}] td`).map((c) => c.text());

test("gestes × jours avec le total ; zéros et étapes sans geste nommés", () => {
  const w = table();
  expect(row(w, "pousser")).toEqual(["2", "", "", "2", "", "", "", "4"]);
  expect(row(w, "tirer")).toEqual(["", "", "", "", "", "", "", "0"]);
  const gaps = w.findAll("[data-testid=coverage-gap]").map((p) => p.text());
  expect(gaps[0]).toMatch(/^À zéro : tirer, cuisses/);
  expect(gaps[1]).toBe("Sans geste, non comptées : Coquillage.");
});

test("bloc : celui du jour ouvert, sinon la semaine en cours, sinon le premier", () => {
  const label = (w: ReturnType<typeof table>) => w.get("[data-testid=coverage-block]").text();
  expect(label(table())).toContain("Bloc 1");
  expect(label(table({ today: "2026-12-15" }))).toContain("Bloc 2");
  expect(label(table({ today: "2027-02-01" }))).toContain("Bloc 1");
  const open = table({ block: 1 });
  expect(label(open)).toContain("Bloc 2");
  expect(row(open, "pousser")).toEqual(["", "3", "", "", "", "", "", "3"]);
});

test("silhouette : muscles de la semaine nommés, les autres listés ; sans muscle connu, rien", () => {
  const w = table();
  expect(w.findAll("[data-label]").map((l) => l.text())).toEqual(["poitrine", "bras"]);
  expect(w.get("[data-testid=idle-muscles]").text()).toMatch(/^Rien cette semaine : haut du dos, /);
  const none = mount(WeekCoverage, {
    props: { programme, seances: [haut], exercises: [coquillage], today: "2026-12-03" },
  });
  expect(none.find("[data-testid=body-map]").exists()).toBe(false);
});
