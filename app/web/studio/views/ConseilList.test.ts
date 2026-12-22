// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import type { Conseil } from "../../../domain/conseil";
import type { StudioState } from "../api";
import { useStudioStore } from "../store";
import ConseilList from "./ConseilList.vue";

const saveNote = vi.hoisted(() => vi.fn());
vi.mock("../api", async (original) => ({ ...(await original<object>()), saveNote }));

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
    bundle: null,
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
    "Plus de deux consignes : seules deux s'affichent au téléphone.",
  );
  const w2 = await mountList([c("a"), c("b"), c("d", { active: false })]);
  expect(w2.find("[data-testid=overflow]").exists()).toBe(false);
});

test("séance : trois conseils actifs sans mise en garde, quatre avec (seuls trois)", async () => {
  const sc = (slug: string) => c(slug, { anchor: { seance: "renfo" } });
  const w = await mountList([sc("a"), sc("b"), sc("d")]);
  expect(w.find("[data-testid=overflow]").exists()).toBe(false);
  const w2 = await mountList([sc("a"), sc("b"), sc("d"), sc("e")]);
  expect(w2.find("[data-testid=overflow]").text()).toBe(
    "Plus de trois consignes : seules trois s'affichent au téléphone.",
  );
});

test("les warnings du state s'affichent en tête", async () => {
  const w = await mountList([c("a")], ["data/conseils/a.md : exercice « planche » en prudence"]);
  expect(w.find("[data-testid=warnings]").text()).toContain("en prudence");
  const html = w.html();
  expect(html.indexOf('data-testid="warnings"')).toBeLessThan(html.indexOf('data-testid="group"'));
});

test("mise en page commune : titre, résumé, « Nouvelle consigne » en tête", async () => {
  const w = await mountList([c("a")]);
  expect(w.get("main h1").text()).toBe("Mes consignes");
  expect(w.get("header a").attributes("href")).toBe("/studio/conseils/_nouveau");
  expect(w.get("header").text()).toContain("Nouvelle consigne");
});

test("la case coupe la consigne tout de suite, et ne bouge pas si l'écriture est refusée", async () => {
  const w = await mountList([c("a")]);
  saveNote.mockResolvedValue({ ok: false, status: 409, error: "note modifiée ailleurs" });
  await w.get("[data-active=a]").setValue(false);
  await flushPromises();
  expect(saveNote.mock.calls[0]![0]).toMatchObject({ slug: "a", data: { active: false } });
  expect((w.get("[data-active=a]").element as HTMLInputElement).checked).toBe(true);
  expect(w.get("[role=alert]").text()).toContain("modifiée ailleurs");
});
