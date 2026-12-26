// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { planState } from "../../plan-fixture";
import { useProgrammeDrafts } from "../../programme-drafts";
import { useSeanceDrafts } from "../../seance-drafts";
import { useStudioStore } from "../../store";
import PlanPage from "../../views/PlanPage.vue";

const api = vi.hoisted(() => ({ getState: vi.fn(), saveNote: vi.fn(), getProfilNote: vi.fn() }));
vi.mock("../../api", async (original) => ({ ...(await original<object>()), ...api }));

const days = {
  mar: { items: [{ seance: "renfo-a", main: true }] },
  jeu: { items: [{ activity: "marche", label: "Marche", main: true }] },
};
const lasting = (weeks: number, tests: object[] = []) => ({
  weeks,
  tests,
  blocks: [{ weeks, days, changes: [] }],
});

let view: VueWrapper;
async function open(programme: object = {}) {
  const state = planState({}, programme);
  api.saveNote.mockResolvedValue({ ok: true, data: state });
  useStudioStore().apply(state);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:all(.*)*", component: { template: "<i/>" } }],
  });
  await router.push("/studio/plan/plan-a?volet=reglages");
  view = mount(PlanPage, {
    props: { slug: "plan-a" },
    global: { plugins: [router] },
    attachTo: document.body,
  });
  await flushPromises();
}
const pane = () => view.get("[data-testid=plan-pane]");
const button = (text: string) =>
  pane()
    .findAll("button")
    .find((b) => b.text().startsWith(text))!;
const step = (label: "Moins" | "Plus") => pane().get(`button[aria-label^="${label}"]`);
const draft = () => useProgrammeDrafts().entry!.draft;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  setActivePinia(createPinia());
  vi.resetAllMocks();
  api.getProfilNote.mockImplementation(async (name: string) =>
    name === "objectifs"
      ? {
          ok: true,
          data: {
            name,
            version: "o1",
            body: "",
            data: {
              objectifs: [
                { id: "tenir", texte: "Tenir la planche", rang: "prioritaire" },
                { id: "courir", texte: "Courir", rang: "general" },
              ],
            },
          },
        }
      : { ok: false, error: "absent" },
  );
});
afterEach(() => {
  view.unmount();
  vi.useRealTimers();
});

test("le nom s'écrit au fil de la frappe, en un seul geste à annuler", async () => {
  await open();
  const input = pane().get<HTMLInputElement>('input[aria-label="Nom du plan"]');
  await input.setValue("Plan B");
  await input.setValue("Plan Bis");
  expect(draft().name).toBe("Plan Bis");
  expect(view.get("h1").text()).toBe("Plan Bis");
  useProgrammeDrafts().undo("plan-a");
  expect(draft().name).toBe("Plan A");
});

describe("durée", () => {
  test("de 3 à 8 semaines", async () => {
    await open(lasting(3));
    expect(step("Moins").attributes("disabled")).toBeDefined();
    expect(pane().text()).toContain("Fin le dimanche 20 décembre");
    for (let i = 0; i < 5; i++) await step("Plus").trigger("click");
    expect(draft().plan.weeks).toBe(8);
    expect(step("Plus").attributes("disabled")).toBeDefined();
    expect(step("Moins").attributes("disabled")).toBeUndefined();
  });

  test("une semaine retirée dit les tests partis avec elle, et s'annule", async () => {
    const tests = [
      { week: 5, day: "sam", repere: "gainage" },
      { week: 5, day: "dim", repere: "gainage" },
      { week: 6, day: "sam", repere: "gainage" },
    ];
    await open(lasting(6, tests));
    await step("Moins").trigger("click");
    expect(draft().plan.weeks).toBe(5);
    const said = JSON.stringify(useSeanceDrafts().$state);
    expect(said).toContain("5 semaines. 2 tests retirés");
    useProgrammeDrafts().undo("plan-a");
    expect(draft().plan.weeks).toBe(6);
    expect(draft().plan.tests).toHaveLength(3);
  });

  test("« C'est voulu » suit sa semaine, et « Annuler » le remet", async () => {
    await open(lasting(6));
    const drafts = useProgrammeDrafts();
    drafts.edit((d) => ({ ...d, voulu: ["hausse:a:s5", "hausse:a:s6"] }));
    await step("Moins").trigger("click");
    expect(draft().voulu).toEqual(["hausse:a:s5"]);
    drafts.undo("plan-a");
    expect(draft().voulu).toEqual(["hausse:a:s5", "hausse:a:s6"]);
    await step("Plus").trigger("click");
    expect(draft().voulu).toEqual(["hausse:a:s5", "hausse:a:s7"]);
  });

  test("sans test perdu, le message dit seulement la durée", async () => {
    await open(lasting(6));
    await step("Moins").trigger("click");
    expect(JSON.stringify(useSeanceDrafts().$state)).toContain('"5 semaines"');
  });
});

describe("objectifs", () => {
  test("coché, il s'ajoute sans séance ; ses séances se choisissent ; décoché, il part", async () => {
    await open();
    expect(button("Courir").attributes("aria-pressed")).toBe("false");
    await button("Courir").trigger("click");
    expect(draft().objectifs).toContainEqual({ id: "courir", cibles: [] });
    const own = () => pane().get('[data-targets="courir"]');
    const fold = () => own().element.closest("details")!.querySelector("summary")!.textContent;
    expect(fold()).toContain("aucune séance");
    expect(
      own()
        .findAll("button")
        .map((b) => b.text()),
    ).toEqual(["Renfo A", "Marche"]);
    await own().findAll("button")[1]!.trigger("click");
    expect(fold()).toContain("1 séance");
    expect(draft().objectifs).toContainEqual({ id: "courir", cibles: ["marche"] });
    await own().findAll("button")[1]!.trigger("click");
    expect(draft().objectifs).toContainEqual({ id: "courir", cibles: [] });
    await button("Courir").trigger("click");
    expect(draft().objectifs!.some((o) => o.id === "courir")).toBe(false);
  });

  test("coché ou à ajouter : un signe le dit, pas seulement la couleur", async () => {
    await open();
    const sign = (text: string) => button(text).get("svg").classes().join(" ");
    expect(sign("Courir")).toContain("plus");
    expect(sign("Tenir")).toContain("check");
  });

  test("sans objectif, la ligne reste : en cocher un ne fait pas descendre la grille", async () => {
    await open({ objectifs: [] });
    const row = view.get("[data-testid=plan-goals]");
    expect(row.text()).toContain("Aucun");
    await button("Courir").trigger("click");
    expect(row.text()).not.toContain("Aucun");
    expect(row.text()).toContain("Courir");
  });

  test("parti du profil : ignoré à l'écran, gardé dans la note", async () => {
    await open();
    expect(view.text()).not.toContain("nager");
    await button("Courir").trigger("click");
    expect(draft().objectifs).toContainEqual({ id: "nager", cibles: ["absente"] });
  });
});

test("« Tous les réglages » mène au bureau du programme", async () => {
  await open();
  const link = pane()
    .findAll("a")
    .find((a) => a.text() === "Tous les réglages ›")!;
  expect(link.attributes("href")).toBe("/studio/programmes/plan-a");
});
