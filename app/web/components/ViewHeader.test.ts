// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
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
  expect(back.text()).toBe("Exercices"); // lot 14a : la page des séances est l'onglet « Exercices »
  expect(back.classes()).toContain("size-12"); // lot 14d : bouton d'icône de 48 px, libellé en sr-only
  expect(back.get("span").classes()).toContain("sr-only");
  expect(back.classes()).not.toContain("underline");
  expect(w.get("h1").text()).toBe("Données");
  expect(w.get("p").text()).toBe("Sous-titre");
  expect(w.find("[data-testid=slot]").exists()).toBe(true);
});

test("ViewHeader : h1 au palier Headline (font-bold, 1.75rem, leading 1.2)", async () => {
  const router = makeRouter(createTrackedHistory());
  await router.push("/donnees");
  const w = mount(ViewHeader, { props: { title: "Données" }, global: { plugins: [router] } });
  await flushPromises();
  const cls = w.get("h1").classes();
  expect(cls).toContain("text-xl");
  expect(cls).toContain("font-bold");
  expect(cls).not.toContain("font-semibold");
  // `text-xl` est le jeton 1.75rem / 1.2 du thème.
  const css = readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), "../style.css"),
    "utf8",
  );
  expect(css).toMatch(/--text-xl:\s*1\.75rem/);
  expect(css).toMatch(/--text-xl--line-height:\s*1\.2/);
});

test("page de premier niveau (`root`) : pas de lien de retour", async () => {
  const router = makeRouter(createTrackedHistory());
  await router.push("/parametres");
  const w = mount(ViewHeader, {
    props: { title: "Paramètres", root: true },
    global: { plugins: [router] },
  });
  await flushPromises();
  expect(w.find("[data-testid=back]").exists()).toBe(false);
  expect(w.get("h1").text()).toBe("Paramètres");
});
