// @vitest-environment jsdom
import { describe, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { defineComponent, h, inject, ref, type Ref } from "vue";
import { appDeps } from "../stores/app";
import type { PhoneTarget } from "./phone";
import StudioLayout from "./StudioLayout.vue";

const bundleRow = ref<{ importedAt: string } | undefined>(undefined);
appDeps.db = { bundle: { get: async () => bundleRow.value } } as never;

async function mountAt(path: string, page: object = { template: "<div />" }) {
  setActivePinia(createPinia());
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:p(.*)*", component: page }],
  });
  await router.push(path);
  await router.isReady();
  const w = mount(StudioLayout, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

const loaded = vi.hoisted(() => ({ ok: false }));
vi.mock("./api", () => ({
  getState: vi.fn(async () =>
    loaded.ok
      ? {
          ok: true,
          data: { studio: { seances: [], programmes: [] }, propositions: [], versions: {} },
        }
      : { ok: false, status: 0, error: "hors ligne" },
  ),
}));

describe("StudioLayout", () => {
  test("la vue est remontée quand seule la query change (?suite=)", async () => {
    setActivePinia(createPinia());
    const mounted = vi.fn();
    const Page = { template: "<div />", mounted };
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/studio/p", component: Page }],
    });
    await router.push("/studio/p?suite=a");
    await router.isReady();
    mount(StudioLayout, { global: { plugins: [router] } });
    await flushPromises();
    expect(mounted).toHaveBeenCalledTimes(1);
    await router.push("/studio/p?suite=b");
    await flushPromises();
    expect(mounted).toHaveBeenCalledTimes(2);
  });

  test("la navigation : Exercices, Séances, Programme, séparateur, Conseils, Propositions", async () => {
    const w = await mountAt("/studio");
    const labels = w.findAll('nav[aria-label="Studio"] a').map((a) => a.text());
    expect(labels).toEqual(["Exercices", "Séances", "Programme", "Conseils", "Propositions"]);
    const nav = w.find('nav[aria-label="Studio"]');
    const kids = [...nav.element.children].map((e) => e.textContent?.trim() || "|");
    expect(kids.indexOf("|")).toBe(3);
    expect(nav.find('a[href="/studio/programme"]').exists()).toBe(true);
  });

  test("« Sport Studio » mène à /studio, plus de lien Accueil", async () => {
    const w = await mountAt("/studio/exercices");
    expect(w.find('header a[href="/studio"]').text()).toBe("Sport Studio");
    expect(w.findAll("a").some((a) => a.text() === "Accueil")).toBe(false);
  });

  test("« Ouvrir dans l'appli » : nouvel onglet, base + route de la cible ; aucun bundle chargé", async () => {
    const w = await mountAt("/studio");
    const a = w.find("a.ouvrir");
    expect(a.attributes("target")).toBe("_blank");
    expect(a.attributes("href")).toBe(`${import.meta.env.BASE_URL}#/`);
    expect(w.text()).toContain("aucun bundle chargé");
  });

  test("montre la date du bundle chargé", async () => {
    bundleRow.value = { importedAt: "2026-11-01T08:00:00.000Z" };
    const w = await mountAt("/studio");
    expect(w.text()).toContain("bundle chargé le 01/11/2026");
    bundleRow.value = undefined;
  });

  test("une vue pose sa cible : le lien suit", async () => {
    const Page = defineComponent({
      setup() {
        const target = inject<Ref<PhoneTarget>>("studioPhoneTarget")!;
        target.value = { kind: "seance", slug: "gainage" };
        return () => h("div");
      },
    });
    loaded.ok = true;
    const w = await mountAt("/studio/p", Page);
    loaded.ok = false;
    expect(w.find("a.ouvrir").attributes("href")).toBe(
      `${import.meta.env.BASE_URL}#/seance/gainage`,
    );
  });
});
