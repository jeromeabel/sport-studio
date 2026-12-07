import { createMemoryHistory } from "vue-router";
import { expect, test } from "vitest";
import { makeRouter } from "./router";

test("les quatre routes des paramètres existent", () => {
  const router = makeRouter(createMemoryHistory());
  const path = (n: string) => router.resolve({ name: n }).path;
  expect(path("settings")).toBe("/parametres");
  expect(path("data")).toBe("/parametres/donnees");
  expect(path("settings-prefs")).toBe("/parametres/reglages");
  expect(path("settings-print")).toBe("/parametres/impression");
});

test("/donnees?shared=abc redirige vers /parametres/donnees?shared=abc", async () => {
  const router = makeRouter(createMemoryHistory());
  await router.push("/donnees?shared=abc");
  expect(router.currentRoute.value.fullPath).toBe("/parametres/donnees?shared=abc");
  expect(router.currentRoute.value.name).toBe("data");
});
