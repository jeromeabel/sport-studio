import { createMemoryHistory } from "vue-router";
import { expect, test } from "vitest";
import { makeRouter } from "./router";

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

test("le mois demandé suit /calendrier vers /suivi", async () => {
  const router = makeRouter(createMemoryHistory());
  await router.push("/calendrier?mois=2026-11");
  expect(router.currentRoute.value.name).toBe("suivi");
  expect(router.currentRoute.value.query.mois).toBe("2026-11");
});
