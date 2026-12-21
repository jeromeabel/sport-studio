import "fake-indexeddb/auto";
import { createMemoryHistory } from "vue-router";
import { expect, test } from "vitest";
import { makeRouter } from "./router";
import { setActivePinia, createPinia } from "pinia";
import { useAppStore } from "./stores/app";

test("paramètres : un seul écran ; données, réglages et impression y ramènent", async () => {
  const router = makeRouter(createMemoryHistory());
  const path = (n: string) => router.resolve({ name: n }).path;
  expect(path("settings")).toBe("/parametres");
  for (const old of ["/parametres/reglages", "/parametres/impression", "/parametres/donnees"]) {
    await router.push(old);
    expect(router.currentRoute.value.path).toBe("/parametres");
  }
});

test("/donnees?shared=abc redirige vers /parametres?shared=abc", async () => {
  const router = makeRouter(createMemoryHistory());
  await router.push("/donnees?shared=abc");
  expect(router.currentRoute.value.fullPath).toBe("/parametres?shared=abc");
  expect(router.currentRoute.value.name).toBe("settings");
});

test("/calendrier est une page ; /programme y mène", async () => {
  const router = makeRouter(createMemoryHistory());
  await router.push("/calendrier");
  expect(router.currentRoute.value.name).toBe("calendrier");
  await router.push("/programme");
  expect(router.currentRoute.value.name).toBe("calendrier");
});

test("/suivi?mois=2026-11 → /calendrier?mois=2026-11 ; /suivi sans mois reste", async () => {
  const router = makeRouter(createMemoryHistory());
  await router.push("/suivi?mois=2026-11");
  expect(router.currentRoute.value.fullPath).toBe("/calendrier?mois=2026-11");
  await router.push("/suivi");
  expect(router.currentRoute.value.name).toBe("suivi");
});

test("aujourd'hui n'a pas de page de jour (donc jamais de ‹) : /jour/<aujourd'hui> → accueil", async () => {
  setActivePinia(createPinia());
  const router = makeRouter(createMemoryHistory());
  const today = useAppStore().today;
  await router.push(`/jour/${today}`);
  expect(router.currentRoute.value.name).toBe("home");
});

test("/suivi/tests → /suivi ; /suivi/tests/x reste la fiche ; plus de route « tests »", async () => {
  const router = makeRouter(createMemoryHistory());
  await router.push("/suivi/tests");
  expect(router.currentRoute.value.fullPath).toBe("/suivi");
  await router.push("/suivi/tests/x");
  expect(router.currentRoute.value.name).toBe("test");
  expect(router.hasRoute("tests")).toBe(false);
  await router.push("/reperes");
  expect(router.currentRoute.value.fullPath).toBe("/suivi");
});
