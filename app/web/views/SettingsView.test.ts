// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { expect, test } from "vitest";
import { createMemoryHistory } from "vue-router";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import SettingsView from "./SettingsView.vue";

async function mountView() {
  appDeps.db = makeDb(crypto.randomUUID());
  setActivePinia(createPinia());
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push("/parametres");
  await router.isReady();
  const w = mount(SettingsView, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

test("trois liens (Données, Réglages, Impression), version, pas de bouton plein", async () => {
  const w = await mountView();
  const links = w.findAll("a").filter((a) => a.attributes("data-testid") !== "back");
  const rows = links.filter((a) => a.attributes("href")?.startsWith("/parametres/"));
  expect(rows.map((a) => a.attributes("href"))).toEqual([
    "/parametres/donnees",
    "/parametres/reglages",
    "/parametres/impression",
  ]);
  expect(rows.map((a) => a.find("p").text())).toEqual(["Données", "Réglages", "Impression"]);
  expect(w.get("[data-testid=version]").text()).toMatch(/^Version \S+/);
  expect(w.find("[data-size=primary-action]").exists()).toBe(false);
});
