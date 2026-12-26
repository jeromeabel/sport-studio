// @vitest-environment jsdom
import { flushPromises, shallowMount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter, RouterLink } from "vue-router";
import { useProgrammeDrafts } from "./programme-drafts";
import { planState } from "./plan-fixture";
import { studioRoutes } from "./routes";
import { useStudioStore } from "./store";
import StudioShell from "./StudioShell.vue";

vi.mock("../stores/app", () => ({ appDeps: { db: { bundle: { get: vi.fn() } } } }));

/** Les mêmes adresses et `meta`, sans charger les écrans. */
const flat = studioRoutes[0]!
  .children!.filter((r) => r.name && !r.redirect)
  .map((r) => ({
    path: `/studio/${r.path}`,
    name: r.name!,
    meta: r.meta ?? {},
    component: { template: "<i/>" },
  }));
async function open(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: flat });
  await router.push(path);
  const w = shallowMount(StudioShell, {
    global: { plugins: [router], stubs: { RouterLink: false } },
  });
  await flushPromises();
  return w;
}

beforeEach(() => {
  setActivePinia(createPinia());
  useStudioStore().apply(planState());
});

describe("StudioShell", () => {
  test.each([
    ["/studio/moi", "Profil"],
    ["/studio/moi/contexte", "Profil"],
    ["/studio/tests", "Profil"],
    ["/studio/moi/objectifs", "Objectifs"],
    ["/studio/plan/plan-a", "Plan"],
    ["/studio/programmes/plan-a", "Plan"],
    ["/studio/seances/renfo-a", "Séances"],
    ["/studio/exercices/pompe-essai", "Séances"],
    ["/studio/propositions", "Idées"],
  ])("%s : seul « %s » est actif", async (path, label) => {
    const w = await open(path);
    const active = w.findAllComponents(RouterLink).filter((l) => l.attributes("aria-current"));
    expect(active.map((l) => l.text())).toEqual([label]);
  });

  test("la page Plan prend toute la largeur, les autres gardent les colonnes", async () => {
    const wide = await open("/studio/plan/plan-a");
    expect(wide.find("studio-columns-stub").exists()).toBe(false);
    expect((await open("/studio/seances/renfo-a")).find("studio-columns-stub").exists()).toBe(true);
  });

  test("Ctrl+Z annule sur la page Plan", async () => {
    await open("/studio/plan/plan-a");
    const drafts = useProgrammeDrafts();
    drafts.open("plan-a");
    drafts.edit((d) => ({ ...d, name: "Plan B" }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }));
    expect(drafts.entry!.draft.name).toBe("Plan A");
  });
});
