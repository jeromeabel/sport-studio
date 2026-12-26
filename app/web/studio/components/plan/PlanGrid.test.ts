// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { describe, expect, test } from "vitest";
import { planGrid } from "../../../../domain/plan-grid";
import { groupAlerts, type PlanAlert } from "../../../../domain/plan-alerts";
import type { Pane } from "../../plan-page";
import { planProgramme, planState } from "../../plan-fixture";
import PlanGrid from "./PlanGrid.vue";

const { studio } = planState();
const context = {
  programme: planProgramme() as never,
  seances: studio.seances,
  exercises: studio.exercises,
};
const open = (props: object = {}) =>
  mount(PlanGrid, {
    props: {
      context,
      grid: planGrid(context),
      goals: [{ id: "tenir", name: "Tenir la planche", cibles: ["renfo-a"], served: true }],
      goal: null,
      alerts: [],
      pane: null as Pane,
      current: 2,
      reperes: studio.reperes ?? [],
      ...props,
    },
    attachTo: document.body,
  });
const cell = (w: ReturnType<typeof open>, day: string, from: number) =>
  w.get<HTMLButtonElement>(`[data-cell="${day}-${from}"]`);

describe("PlanGrid", () => {
  test("sept jours, une colonne par semaine, la semaine en cours nommée", () => {
    const w = open();
    expect(w.findAll("[data-week]")).toHaveLength(4);
    expect(w.findAll("[data-row]")).toHaveLength(7);
    expect(w.get('[data-week="2"]').text()).toContain("en cours");
    expect(w.get('[data-week="1"]').text()).toContain("30 nov.");
    expect(w.get('[data-week="4"]').text()).toContain("On monte");
    expect(cell(w, "mar", 1).text()).toMatch(/2 × 8 \S/);
    expect(cell(w, "mar", 1).attributes("aria-label")).toContain("Mardi, semaines 1 à 3");
    expect(cell(w, "mar", 4).text()).toContain("↗");
    expect(cell(w, "lun", 1).text()).toContain("Rien, chaque semaine");
  });

  test("une case de trois semaines ouvre la semaine sous le pointeur", () => {
    const w = open();
    const b = cell(w, "mar", 1).element;
    b.getBoundingClientRect = () => ({ left: 100, width: 300 }) as DOMRect;
    const click = (clientX: number) =>
      b.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1, clientX }));
    click(250);
    click(399);
    click(400);
    expect(w.emitted("open")).toEqual(
      [2, 3, 3].map((week) => [{ kind: "jour", week, day: "mar" }]),
    );
  });

  test("au clavier, la première semaine de la case", () => {
    const w = open();
    // Entrée sur un bouton : un clic sans position, `detail` à 0.
    cell(w, "mar", 1).element.click();
    expect(w.emitted("open")).toEqual([[{ kind: "jour", week: 1, day: "mar" }]]);
  });

  test("objectif choisi : ce qui ne le sert pas s'efface", () => {
    const w = open({ goal: "tenir" });
    expect(cell(w, "mar", 1).attributes("data-off")).toBeUndefined();
    expect(cell(w, "jeu", 1).attributes("data-off")).toBeDefined();
    expect(cell(w, "lun", 1).attributes("data-off")).toBeDefined();
  });

  test("le jour ouvert se marque dans la case, le jour et la semaine", () => {
    const w = open({ pane: { kind: "jour", week: 2, day: "mar" } });
    expect(cell(w, "mar", 1).attributes("aria-pressed")).toBe("true");
    expect(cell(w, "mar", 4).attributes("aria-pressed")).toBe("false");
    expect(w.get('[data-week="2"]').attributes("data-selected")).toBeDefined();
    expect(w.get('[data-row="mar"]').attributes("data-selected")).toBeDefined();
  });

  test("un avis pose son signe sur la bonne semaine, dit aussi au lecteur d'écran", () => {
    const alert = (key: string, cells: PlanAlert["cells"]): PlanAlert => ({
      key,
      title: "Essai",
      why: "",
      origin: "usage",
      cells,
    });
    const w = open({
      alerts: groupAlerts([
        alert("double:mar:s2", [{ week: 2, day: "mar" }]),
        alert("double:mar:s3", [{ week: 3, day: "mar" }]),
        alert("tests:s2", [{ week: 2, day: "sam" }]),
      ]),
    });
    expect(w.findAll("[data-alert]").map((b) => b.attributes("data-alert"))).toEqual([
      "mar-2",
      "tests-2",
    ]);
    expect(cell(w, "mar", 1).attributes("aria-label")).toContain("à regarder");
  });

  test("l'image, le but et le nom court viennent de la note de séance", () => {
    const [first, ...others] = studio.seances;
    const posture = { image: "essai.png", label: "Essai" };
    const own = {
      ...context,
      seances: [
        { ...first!, plan: { court: "Haut", but: "Pousser sans forcer", image: "pompe-essai" } },
        ...others,
      ],
      exercises: studio.exercises.map((e) => ({ ...e, postures: [posture] })),
    } as typeof context;
    const w = open({ context: own, grid: planGrid(own) });
    const row = w.get('[data-row="mar"]');
    expect(row.get("img").attributes("src")).toContain("essai.png");
    expect(row.get(".title").text()).toBe("Haut · Pousser sans forcer");
    // Une image qui manque sur le disque : la couverture, jamais un cadre vide.
    const missing = open({
      context: { ...own, exercises: studio.exercises },
      grid: planGrid(own),
    });
    expect(missing.html()).not.toContain("essai.png");
  });

  test("une activité dit à quoi elle sert", () => {
    expect(open().get('[data-row="jeu"] .title').text()).toBe(
      "Marche · Bouger dehors, sans courir",
    );
  });

  test("seule la semaine touchée s'inverse ; le titre reste lisible", () => {
    const w = open({ pane: { kind: "jour", week: 2, day: "mar" } });
    const picked = w.findAll(".picked");
    expect(picked).toHaveLength(1);
    expect(picked[0]!.attributes("aria-hidden")).toBe("true");
    expect(picked[0]!.attributes("style")).toContain("--at: 1");
    expect(picked[0]!.attributes("style")).toContain("--n: 3");
    expect(w.find(".inverted").exists()).toBe(false);
  });

  test("un test se nomme par son nom court", () => {
    const reperes = [{ slug: "gainage", label: "Tenir la planche longtemps", court: "Planche" }];
    expect(open({ reperes }).get('[data-test-week="2"] button').text()).toBe("sam. Planche");
  });

  test("la ligne des tests ouvre leur jour", async () => {
    const w = open();
    const b = w.get('[data-test-week="2"] button');
    expect(b.text()).toBe("sam. Gainage");
    await b.trigger("click");
    expect(w.emitted("open")).toEqual([[{ kind: "jour", week: 2, day: "sam" }]]);
    expect(w.get('[data-test-week="1"]').text()).toBe("Aucun");
  });

  test("un jour de bilan se lit dans la ligne des tests et ouvre son jour", async () => {
    const grid = planGrid(context);
    grid.tests[3] = [{ week: 4, day: "dim", bilan: "Bilan d'essai", count: 3 }];
    const w = open({ grid });
    const b = w.get('[data-test-week="4"] button');
    expect(b.text()).toBe("dim. Bilan d'essai, 3 tests");
    await b.trigger("click");
    expect(w.emitted("open")).toEqual([[{ kind: "jour", week: 4, day: "dim" }]]);
  });

  test("la hausse se lit juste après la dose, avant le nom qui peut être coupé", () => {
    const text = cell(open(), "mar", 4).text();
    expect(text.indexOf("↗")).toBeLessThan(text.search(/\p{L}/u));
  });

  test("toucher le signe ouvre la semaine du point, pas celle sous le pointeur", async () => {
    const alert: PlanAlert = {
      key: "hausse:renfo-a/pompes:s2",
      title: "Pompes",
      why: "",
      origin: "",
      cells: [{ day: "mar", week: 2 }],
    };
    const w = open({ alerts: groupAlerts([alert]) });
    const b = cell(w, "mar", 1).element;
    b.getBoundingClientRect = () => ({ left: 0, width: 300 }) as DOMRect;
    w.get('[data-alert="mar-2"]').element.dispatchEvent(
      new MouseEvent("click", { bubbles: true, detail: 1, clientX: 290 }),
    );
    expect(w.emitted("open")).toEqual([[{ kind: "jour", week: 2, day: "mar" }]]);
  });
});
