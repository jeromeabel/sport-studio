import { createMemoryHistory } from "vue-router";
import { expect, test } from "vitest";
import { makeRouter } from "./router";

test("paramètres : un écran et la page Données ; réglages et impression y ramènent", async () => {
  const router = makeRouter(createMemoryHistory());
  const path = (n: string) => router.resolve({ name: n }).path;
  expect(path("settings")).toBe("/parametres");
  expect(path("data")).toBe("/parametres/donnees");
  for (const old of ["/parametres/reglages", "/parametres/impression"]) {
    await router.push(old);
    expect(router.currentRoute.value.path).toBe("/parametres");
  }
});

test("/donnees?shared=abc redirige vers /parametres/donnees?shared=abc", async () => {
  const router = makeRouter(createMemoryHistory());
  await router.push("/donnees?shared=abc");
  expect(router.currentRoute.value.fullPath).toBe("/parametres/donnees?shared=abc");
  expect(router.currentRoute.value.name).toBe("data");
});
