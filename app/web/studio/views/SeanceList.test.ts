// @vitest-environment jsdom
import { createPinia, setActivePinia } from "pinia";
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, expect, test } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { checkStudio } from "../../../domain/studio";
import { loadStudioFiles } from "../../../node/load";
import { useStudioStore } from "../store";
import SeanceList from "./SeanceList.vue";

const { studio } = checkStudio(await loadStudioFiles("app/demo/studio"));

beforeEach(() => setActivePinia(createPinia()));

test("bibliothèque : groupes légères / programme / hors programme, groupe vide absent", async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:p(.*)*", component: { template: "<div />" } }],
  });
  const used = studio.seances[0]!;
  const extra = [
    { ...used, slug: "legere", title: "Légère", light: true },
    { ...used, slug: "libre", title: "Libre" },
  ];
  useStudioStore().state = {
    studio: { ...studio, seances: [...studio.seances, ...extra] },
    errors: [],
    invalid: [],
  } as never;
  const w = mount(SeanceList, { global: { plugins: [router] } });
  await flushPromises();
  const group = (k: string) => w.find(`[data-group="${k}"]`);
  expect(group("light").text()).toContain("Légère");
  expect(group("used").text()).toContain(used.title);
  expect(group("other").text()).toContain("Libre");
  expect(group("light").text()).not.toContain("Libre");

  useStudioStore().state = {
    studio: { ...studio, seances: [used] },
    errors: [],
    invalid: [],
  } as never;
  await flushPromises();
  expect(group("light").exists()).toBe(false);
});
