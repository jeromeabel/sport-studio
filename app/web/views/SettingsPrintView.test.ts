// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { expect, test } from "vitest";
import { createMemoryHistory } from "vue-router";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import SettingsPrintView from "./SettingsPrintView.vue";

test("trois liens : Séances, Mois, Jours", async () => {
  appDeps.db = makeDb(crypto.randomUUID());
  setActivePinia(createPinia());
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push("/parametres/impression");
  await router.isReady();
  const w = mount(SettingsPrintView, { global: { plugins: [router] } });
  await flushPromises();
  const links = w.get("[data-testid=print-links]").findAll("a");
  expect(links.map((a) => a.find("p").text())).toEqual(["Séances", "Mois", "Jours"]);
  expect(links.map((a) => a.attributes("href"))).toEqual([
    "/imprimer/seances",
    "/imprimer/mois",
    "/imprimer/jour",
  ]);
});
