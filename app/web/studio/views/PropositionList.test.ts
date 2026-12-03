// @vitest-environment jsdom
import { createPinia, setActivePinia } from "pinia";
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, expect, test } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import type { PropositionNote } from "../../../domain/proposition";
import { useStudioStore } from "../store";
import PropositionList from "./PropositionList.vue";

const note = (slug: string, errors: string[], blocking: string[]): PropositionNote => ({
  path: `data/propositions/${slug}.md`,
  slug,
  text: "",
  body: "",
  errors,
  blocking,
  proposition: {
    kind: "point",
    date: "2026-11-10",
    status: "open",
    summary: `Point ${slug}`,
    programme: "demo",
    since: "2026-11-03",
    items: [],
  } as PropositionNote["proposition"],
});

beforeEach(() => setActivePinia(createPinia()));

test("lien pour une note à erreur d'item (erreur affichée), bloc d'erreur pour une erreur de note", async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/studio/propositions/:slug", component: { template: "<div />" } }],
  });
  const store = useStudioStore();
  store.state = {
    propositions: [
      note("a-item", ["item i1 : étape introuvable"], []),
      note("b-note", ["programme « x » introuvable"], ["programme « x » introuvable"]),
    ],
  } as never;
  const w = mount(PropositionList, { global: { plugins: [router] } });
  await flushPromises();
  const links = w.findAll("a").map((a) => a.attributes("href"));
  expect(links).toEqual(["/studio/propositions/a-item"]);
  expect(w.find("[data-testid=item-error]").text()).toContain("item i1");
  expect(w.findAll("[data-testid=proposition-error]")).toHaveLength(1);
  expect(w.text()).toContain("1 ouverte(s)");
});

test("libellé de la sorte : conseil", async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/studio/propositions/:slug", component: { template: "<div />" } }],
  });
  const n = note("c", [], []);
  (n.proposition as { kind: string }).kind = "conseil";
  useStudioStore().state = { propositions: [n] } as never;
  const w = mount(PropositionList, { global: { plugins: [router] } });
  await flushPromises();
  expect(w.text()).toContain("10/11 · conseil");
});

test("traitées repliées sous « Traitées (n) », ouvertes d'abord", async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/studio/propositions/:slug", component: { template: "<div />" } }],
  });
  const done = note("old", [], []);
  (done.proposition as { status: string }).status = "accepted";
  useStudioStore().state = { propositions: [done, note("new", [], [])] } as never;
  const w = mount(PropositionList, { global: { plugins: [router] } });
  await flushPromises();
  expect(w.find("[data-testid=propositions]").text()).toContain("Point new");
  expect(w.find("[data-testid=propositions]").text()).not.toContain("Point old");
  const details = w.find("[data-testid=propositions-done]");
  expect(details.find("summary").text()).toBe("Traitées (1)");
  expect(details.text()).toContain("Point old");
});

test("mise en page commune : titre et résumé du nombre de propositions ouvertes", async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/studio/propositions/:slug", component: { template: "<div />" } }],
  });
  useStudioStore().state = { propositions: [note("new", [], [])] } as never;
  const w = mount(PropositionList, { global: { plugins: [router] } });
  await flushPromises();
  expect(w.get("main header h1").text()).toBe("Propositions");
  expect(w.get("main header p").text()).toBe("1 ouverte(s).");
});
