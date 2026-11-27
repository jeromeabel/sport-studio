// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import type { Conseil } from "../../../domain/conseil";
import type { StudioState } from "../api";
import { useStudioStore } from "../store";
import ConseilList from "./ConseilList.vue";

enableAutoUnmount(afterEach);
beforeEach(() => setActivePinia(createPinia()));

const c = (slug: string, over: Partial<Conseil> = {}): Conseil => ({
  slug,
  text: `Texte ${slug}`,
  source: "moi",
  anchor: { exercice: "planche" },
  date: "2026-11-01",
  active: true,
  notes: "",
  ...over,
});

async function mountList(conseils: Conseil[], warnings: string[] = []) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/studio/conseils/_nouveau",
        name: "studio-conseil-new",
        component: { template: "<div />" },
      },
      { path: "/studio/conseils/:slug", component: { template: "<div />" } },
    ],
  });
  const store = useStudioStore();
  store.state = {
    studio: {
      exercises: [{ slug: "planche", name: "Planche" }],
      seances: [{ slug: "renfo", title: "Renfo de base" }],
      programmes: [],
      conseils,
    },
    errors: [],
    warnings,
    invalid: [],
    versions: {},
    comments: {},
    propositions: [],
    journal: [],
    root: "/r",
  } as unknown as StudioState;
  const w = mount(ConseilList, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

test("groupes par ancre, libellé = nom de l'exercice / titre de la séance", async () => {
  const w = await mountList([c("a"), c("b", { anchor: { seance: "renfo" } })]);
  const titles = w.findAll("[data-testid=group] h2").map((h) => h.text());
  expect(titles).toEqual(["Planche", "Renfo de base"]);
});

test("plus de deux conseils actifs : mise en garde ; deux, non ; inactifs non comptés", async () => {
  const w = await mountList([c("a"), c("b"), c("d")]);
  expect(w.find("[data-testid=overflow]").text()).toBe(
    "plus de deux conseils : seuls deux s'affichent au téléphone",
  );
  const w2 = await mountList([c("a"), c("b"), c("d", { active: false })]);
  expect(w2.find("[data-testid=overflow]").exists()).toBe(false);
});

test("les warnings du state s'affichent en tête", async () => {
  const w = await mountList([c("a")], ["data/conseils/a.md : exercice « planche » en prudence"]);
  expect(w.find("[data-testid=warnings]").text()).toContain("en prudence");
  const html = w.html();
  expect(html.indexOf('data-testid="warnings"')).toBeLessThan(html.indexOf('data-testid="group"'));
});
