// @vitest-environment jsdom
import { createPinia, setActivePinia } from "pinia";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { checkStudio } from "../../../domain/studio";
import { loadStudioFiles } from "../../../node/load";
import { studioClock } from "../programme";
import { useStudioStore } from "../store";
import StudioHome from "./StudioHome.vue";

const { studio } = checkStudio(await loadStudioFiles("app/demo/studio"));
const demo = studio.programmes.find((p) => p.slug === "demo")!;

const router = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:p(.*)*", component: { template: "<div />" } }],
  });

async function mountAt(today: string, propositions: unknown[] = []) {
  vi.spyOn(studioClock, "today").mockReturnValue(today);
  useStudioStore().state = {
    studio,
    errors: [],
    invalid: [],
    propositions,
  } as never;
  const w = mount(StudioHome, { global: { plugins: [router()] } });
  await flushPromises();
  return w;
}

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => vi.restoreAllMocks());

test("programme en cours : semaine N/M, lien, 7 jours, aujourd'hui marqué", async () => {
  const w = await mountAt(demo.start);
  expect(w.find('[data-testid="week-status"]').text()).toContain(`semaine 1/${demo.weeks}`);
  expect(w.find(`a[href="/studio/programmes/${demo.slug}"]`).exists()).toBe(true);
  const days = w.findAll('[data-testid="week-days"] li');
  expect(days).toHaveLength(7);
  expect(days[0]!.attributes("aria-current")).toBe("date");
});

test("avant le début : « commence le » ; aucun programme : lien de création", async () => {
  const w = await mountAt("2000-01-03");
  expect(w.find('[data-testid="week-status"]').text()).toContain("commence le");

  setActivePinia(createPinia());
  vi.spyOn(studioClock, "today").mockReturnValue("2000-01-03");
  useStudioStore().state = {
    studio: { ...studio, programmes: [] },
    errors: [],
    invalid: [],
    propositions: [],
  } as never;
  const empty = mount(StudioHome, { global: { plugins: [router()] } });
  await flushPromises();
  expect(empty.text()).toContain("Aucun programme.");
});

test("propositions ouvertes : nombre et lien ; aucune : phrase calme", async () => {
  const open = { proposition: { status: "open" }, blocking: [], errors: [] };
  const w = await mountAt(demo.start, [open, open]);
  expect(w.find('[data-testid="open-propositions"] a').text()).toContain("2 proposition(s)");
  const none = await mountAt(demo.start);
  expect(none.find('[data-testid="open-propositions"]').text()).toContain("Aucune proposition");
});
