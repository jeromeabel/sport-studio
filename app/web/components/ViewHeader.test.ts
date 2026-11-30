// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { expect, test } from "vitest";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import { createTrackedHistory } from "../../test/memory-history";
import ViewHeader from "./ViewHeader.vue";

test("lien nommé, titre, sous-titre, contenu ; fallback sans historique", async () => {
  appDeps.db = makeDb(crypto.randomUUID());
  appDeps.today = () => "2026-11-30";
  setActivePinia(createPinia());
  await useAppStore().load();
  const router = makeRouter(createTrackedHistory());
  await router.push("/donnees");
  const w = mount(ViewHeader, {
    props: { title: "Données", sub: "Sous-titre", fallback: { name: "seances" } },
    slots: { default: "<i data-testid='slot'>x</i>" },
    global: { plugins: [router] },
  });
  await flushPromises();
  const back = w.get("[data-testid=back]");
  expect(back.text()).toBe("Séances");
  expect(back.classes()).toContain("min-h-12");
  expect(w.get("h1").text()).toBe("Données");
  expect(w.get("p").text()).toBe("Sous-titre");
  expect(w.find("[data-testid=slot]").exists()).toBe(true);
});
