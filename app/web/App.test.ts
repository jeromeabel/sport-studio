// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, test, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { bundleFixture } from "../test/fixtures/bundle";
import App from "./App.vue";
import { makeDb } from "./db";
import { makeRouter } from "./router";
import { appDeps } from "./stores/app";
import { THEME_COLOR } from "./lib/theme";
import { seedSession } from "../test/session";

async function mountAt(path: string) {
  appDeps.db = makeDb(crypto.randomUUID());
  const router = makeRouter(createMemoryHistory());
  router.push(path);
  await router.isReady();
  const w = mount(App, { global: { plugins: [router, createPinia()] } });
  await vi.waitFor(() => expect(w.text()).not.toContain("Chargement"));
  return w;
}

describe("App", () => {
  test("pas de texte Sport Studio à l'accueil", async () => {
    const w = await mountAt("/");
    expect(w.text()).not.toContain("Sport Studio");
    expect(w.find("header").exists()).toBe(false);
  });

  // La navigation du bas : les quatre pages de premier niveau seulement (lots 14a, 17a).
  test("navigation du bas : accueil, séances, suivi et paramètres", async () => {
    for (const path of ["/", "/exercices", "/suivi", "/parametres"]) {
      const w = await mountAt(path);
      const nav = w.get('nav[aria-label="Navigation principale"]');
      expect(nav.findAll("a").map((a) => a.text())).toEqual([
        "Accueil",
        "Séances",
        "Progrès",
        "Paramètres",
      ]);
      expect(nav.classes()).toEqual(
        expect.arrayContaining(["sticky", "bottom-0", "bg-background"]),
      );
      expect(nav.findAll('[aria-current="page"]')).toHaveLength(1);
      w.unmount();
    }
  });

  test("pas de navigation du bas sur une page de détail", async () => {
    for (const path of ["/suivi/tests", "/programme", "/autre"]) {
      const w = await mountAt(path);
      expect(w.find('nav[aria-label="Navigation principale"]').exists()).toBe(false);
      w.unmount();
    }
  });

  test("/seances redirige vers /exercices", async () => {
    const router = makeRouter(createMemoryHistory());
    await router.push("/seances");
    expect(router.currentRoute.value.path).toBe("/exercices");
    expect(router.currentRoute.value.name).toBe("seances");
  });

  test("studio : pas d'en-tête de la PWA au-dessus de la navigation du studio", async () => {
    appDeps.db = makeDb(crypto.randomUUID());
    const stub = { template: "<div>vue</div>" };
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/", component: stub },
        { path: "/studio/:p(.*)*", component: stub },
      ],
    });
    router.push("/studio/seances");
    await router.isReady();
    const w = mount(App, { global: { plugins: [router, createPinia()] } });
    await vi.waitFor(() => expect(w.text()).toContain("vue"));
    expect(w.find("header").exists()).toBe(false);
    w.unmount();
  });

  test("le lecteur est immersif : ni en-tête ni navigation basse", async () => {
    const db = makeDb(crypto.randomUUID());
    await db.bundle.put({
      id: "current",
      bundle: bundleFixture,
      importedAt: "2026-11-01T08:00:00.000Z",
    });
    await seedSession(db, {
      bundle: bundleFixture,
      seance: "renfo",
      day: "lun",
      date: "2026-11-23",
    });
    appDeps.db = db;
    appDeps.checkMs = 0;
    appDeps.today = () => "2026-11-23"; // séance du jour : pas réglée au chargement
    const router = makeRouter(createMemoryHistory());
    router.push("/seance/renfo/go");
    await router.isReady();
    const w = mount(App, { global: { plugins: [router, createPinia()] } });
    await vi.waitFor(() => expect(w.find("[data-testid=primary]").exists()).toBe(true));
    expect(router.currentRoute.value.name).toBe("player");
    expect(w.find("nav").exists()).toBe(false);
    expect(w.find("header").exists()).toBe(false);
    w.unmount();
  });
});

describe("App : routes retirées", () => {
  test("/journal et /calendrier redirigent vers /suivi, /reperes vers /suivi/tests", async () => {
    const router = makeRouter(createMemoryHistory());
    await router.push("/journal");
    expect(router.currentRoute.value.fullPath).toBe("/suivi");
    await router.push("/calendrier?mois=2026-11");
    expect(router.currentRoute.value.fullPath).toBe("/suivi?mois=2026-11");
    await router.push("/reperes");
    expect(router.currentRoute.value.fullPath).toBe("/suivi/tests");
    expect(router.currentRoute.value.name).toBe("tests");
  });
});

describe("App : aujourd'hui relu", () => {
  test("retour au premier plan ou focus : store.today suit la date injectée", async () => {
    appDeps.today = () => "2026-11-24";
    const w = await mountAt("/donnees");
    const { useAppStore } = await import("./stores/app");
    const store = useAppStore();
    expect(store.today).toBe("2026-11-24");
    appDeps.today = () => "2026-11-25";
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => expect(store.today).toBe("2026-11-25"));
    appDeps.today = () => "2026-11-26";
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => expect(store.today).toBe("2026-11-26"));
    w.unmount();
  });
});

describe("App : lecture d'IndexedDB", () => {
  test("rien d'autre que « Chargement… » avant la fin de la lecture", async () => {
    appDeps.db = makeDb(crypto.randomUUID());
    const router = makeRouter(createMemoryHistory());
    router.push("/donnees");
    await router.isReady();
    const w = mount(App, { global: { plugins: [router, createPinia()] } });
    expect(w.text()).toContain("Chargement");
    expect(w.text()).not.toContain("Aucune séance pour l'instant.");
    await vi.waitFor(() => expect(w.text()).toContain("Aucune séance pour l'instant."));
  });
});

describe("App : base locale inaccessible", () => {
  test("message d'erreur en français avec la raison, plus de « Chargement… »", async () => {
    const db = makeDb(crypto.randomUUID());
    db.bundle.get = (() =>
      Promise.reject(new Error("stockage bloqué"))) as unknown as typeof db.bundle.get;
    appDeps.db = db;
    appDeps.checkMs = 0;
    const router = makeRouter(createMemoryHistory());
    router.push("/");
    await router.isReady();
    const w = mount(App, { global: { plugins: [router, createPinia()] } });
    await vi.waitFor(() => expect(w.find("[role=alert]").exists()).toBe(true));
    expect(w.get("[role=alert]").text()).toBe("Données locales inaccessibles : stockage bloqué");
    expect(w.text()).not.toContain("Chargement");
    expect(w.text()).not.toContain("!");
  });
  test("theme-color suit un changement de schéma du système à chaud", async () => {
    // Meta sans `media` : en mode Système, sa couleur vient du schéma réel du système.
    document.head.innerHTML = '<meta name="theme-color" content="#000">';
    const listeners: Array<(e: { matches: boolean }) => void> = [];
    let dark = true;
    vi.stubGlobal("matchMedia", () => ({
      get matches() {
        return dark;
      },
      addEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.push(l),
      removeEventListener: () => {},
    }));
    const w = await mountAt("/");
    const meta = () => document.querySelector('meta[name="theme-color"]')!.getAttribute("content");
    expect(meta()).toBe(THEME_COLOR.dark);
    dark = false;
    listeners.forEach((l) => l({ matches: dark }));
    await vi.waitFor(() => expect(meta()).toBe(THEME_COLOR.light));
    w.unmount();
    vi.unstubAllGlobals();
  });
});
