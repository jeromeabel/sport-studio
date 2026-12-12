// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { Router } from "vue-router";
import { createTrackedHistory } from "../../test/memory-history";
import { defineComponent, h } from "vue";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import ViewHeader from "../components/ViewHeader.vue";
import { backLabel, leavePlayer, parentOf, returnTo } from "./useBack";

const TODAY = "2026-11-30";
let router: Router;
let wrapper: VueWrapper;

const Host = defineComponent({
  setup: () => () => h(ViewHeader, { title: "T" }),
});

beforeEach(async () => {
  appDeps.db = makeDb(crypto.randomUUID());
  appDeps.today = () => TODAY;
  setActivePinia(createPinia());
  await useAppStore().load();
  router = makeRouter(createTrackedHistory());
});

async function open(...paths: string[]) {
  for (const p of paths) await router.push(p);
  await router.isReady();
  wrapper = mount(Host, { global: { plugins: [router] } });
  await flushPromises();
}
const back = () => wrapper.get("[data-testid=back]");
const click = async () => {
  await back().trigger("click");
  await flushPromises();
};

describe("retour", () => {
  test("accueil → mardi → retour : accueil", async () => {
    await open("/", "/jour/2026-12-01");
    expect(back().text()).toContain("Accueil");
    await click();
    expect(router.currentRoute.value.name).toBe("home");
  });

  test("calendrier → mardi → retour : calendrier (avec ?vue gardé)", async () => {
    await open("/calendrier?vue=liste", "/jour/2026-12-01");
    expect(back().text()).toContain("Calendrier");
    await click();
    expect(router.currentRoute.value.name).toBe("calendar");
    expect(router.currentRoute.value.query.vue).toBe("liste");
  });

  test("mardi ouvert à froid : « ‹ Calendrier »", async () => {
    await open("/jour/2026-12-01");
    expect(back().text()).toContain("Calendrier");
    await click();
    expect(router.currentRoute.value.name).toBe("calendar");
  });

  test("entrée ouverte à froid : retour à son jour", async () => {
    await open("/jour/2026-12-01/entree/abc");
    expect(back().text()).toContain("Mardi 1");
    await click();
    expect(router.currentRoute.value.fullPath).toBe("/jour/2026-12-01");
  });

  test("autre?date=passé ouvert à froid : retour au jour", async () => {
    await open("/autre?date=2026-11-24");
    expect(back().text()).toContain("Mardi 24");
    await click();
    expect(router.currentRoute.value.name).toBe("day");
  });
});

test("parentOf et backLabel", () => {
  expect(parentOf(router.resolve("/autre"), TODAY)).toEqual({ name: "home" });
  expect(parentOf(router.resolve("/autre?date=2026-11-30"), TODAY)).toEqual({ name: "home" });
  expect(parentOf(router.resolve("/parametres/donnees"), TODAY)).toEqual({ name: "settings" });
  expect(parentOf(router.resolve("/parametres/impression"), TODAY)).toEqual({ name: "settings" });
  expect(backLabel(router, { name: "settings-print" })).toBe("Impression");
  expect(backLabel(router, { name: "settings" })).toBe("Paramètres");
  expect(backLabel(router, "/exercices")).toBe("Exercices"); // lot 14a : onglet « Exercices »
  expect(backLabel(router, { name: "day", params: { date: "2026-12-01" } })).toBe("Mardi 1");
});

describe("returnTo", () => {
  test("cible = entrée précédente → back, sinon replace", async () => {
    await router.push("/");
    await router.push("/jour/2026-11-24");
    await router.push("/autre?date=2026-11-24");
    await returnTo(router, { name: "day", params: { date: "2026-11-24" } });
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/jour/2026-11-24");
    // l'entrée précédente est maintenant « / » : la cible est autre → replace
    await returnTo(router, { name: "seances" });
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("seances");
    router.back();
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("home");
  });

  test("cible = jour précédent : back (pas d'empilement)", async () => {
    await router.push("/");
    await router.push("/jour/2026-11-24");
    await router.push("/autre?date=2026-11-24");
    await returnTo(router, "/jour/2026-11-24");
    await flushPromises();
    router.back();
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("home");
  });

  test("jour → Autre chose → séance → geste : retombe sur le jour, sans « ‹ Autre chose »", async () => {
    {
      const target = { name: "day", params: { date: "2026-11-24" } };
      router = makeRouter(createTrackedHistory());
      await router.push("/");
      await router.push("/jour/2026-11-24");
      await router.push("/autre?date=2026-11-24");
      await router.push("/seance/x?date=2026-11-24&autre=1");
      await returnTo(router, target);
      await flushPromises();
      expect(router.currentRoute.value.fullPath).toBe("/jour/2026-11-24");
      const prev = router.options.history.state.back;
      expect(prev).toBe("/");
      expect(backLabel(router, String(prev))).toBe("Accueil");
    }
  });

  test("calendrier → jour → Autre chose → séance → geste : « ‹ Calendrier »", async () => {
    await router.push("/calendrier");
    await router.push("/jour/2026-11-24");
    await router.push("/autre?date=2026-11-24");
    await router.push("/seance/x?date=2026-11-24");
    await returnTo(router, "/jour/2026-11-24");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("day");
    expect(backLabel(router, String(router.options.history.state.back))).toBe("Calendrier");
  });

  test("libellé d'une entrée : « Entrée »", () => {
    expect(backLabel(router, "/jour/2026-11-24/entree/abc")).toBe("Entrée");
  });
});

describe("leavePlayer", () => {
  test("accueil → séance → lecteur → fin : accueil, rien derrière", async () => {
    await router.push("/");
    await router.push("/seance/x");
    await router.push("/seance/x/go");
    await leavePlayer(router);
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("home");
    expect(router.options.history.state.back).toBeNull();
  });

  test("accueil → jour → séance → lecteur → fin : accueil, le retour mène au jour", async () => {
    await router.push("/");
    await router.push("/jour/2026-11-24");
    await router.push("/seance/x?date=2026-11-24");
    await router.push("/seance/x/go");
    await leavePlayer(router);
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("home");
    router.back();
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/jour/2026-11-24");
  });

  test("accueil → lecteur (Commencer) → fin : accueil, rien derrière", async () => {
    await router.push("/");
    await router.push("/seance/x/go");
    await leavePlayer(router);
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("home");
    expect(router.options.history.state.back).toBeNull();
  });

  test("lecteur ouvert à froid : replace vers l'accueil", async () => {
    await router.push("/seance/x/go");
    await leavePlayer(router);
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("home");
    expect(router.options.history.state.back).toBeNull();
  });

  test("le retour arrière ne navigue pas : l'accueil quand même, sans rester bloqué", async () => {
    vi.useFakeTimers();
    try {
      await router.push("/");
      await router.push("/seance/x");
      await router.push("/seance/x/go");
      const back = vi.spyOn(router, "back").mockImplementation(() => {});
      const left = leavePlayer(router);
      await vi.advanceTimersByTimeAsync(2000);
      await left;
      back.mockRestore();
      expect(router.currentRoute.value.name).toBe("home");
    } finally {
      vi.useRealTimers();
    }
  });

  test("navigation en échec : repli sur l'accueil par replace", async () => {
    await router.push("/seance/x/go");
    const replace = router.replace.bind(router);
    const spy = vi
      .spyOn(router, "replace")
      .mockRejectedValueOnce(new Error("navigation"))
      .mockImplementation(replace);
    await leavePlayer(router);
    await flushPromises();
    spy.mockRestore();
    expect(router.currentRoute.value.name).toBe("home");
  });

  test("retour arrière lent (> délai) : attendu jusqu'au bout, la fiche séance ne reste pas derrière", async () => {
    await router.push("/");
    await router.push("/seance/x");
    await router.push("/seance/x/go");
    const off = router.beforeEach(() => new Promise<void>((r) => setTimeout(r, 1500)));
    await leavePlayer(router);
    off();
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("home");
    expect(router.options.history.state.back).toBeNull();
  }, 5000);
});
