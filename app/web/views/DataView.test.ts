// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { strToU8, zipSync } from "fflate";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import { bundleFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import DataView from "./DataView.vue";

const json = (v: unknown) => strToU8(JSON.stringify(v));
const b = bundleFixture;
const validZip = () =>
  zipSync({
    "manifest.json": json(b.manifest),
    "exos.json": json(b.exos),
    "seances.json": json(b.seances),
    "programme.json": json(b.programme),
    "conseils.json": json(b.conseils),
  });

const fileOf = (bytes: Uint8Array) => new File([bytes as BlobPart], "bundle.zip");

async function mountView() {
  appDeps.db = makeDb(crypto.randomUUID());
  appDeps.today = () => "2026-11-10";
  setActivePinia(createPinia());
  const store = useAppStore();
  await store.load();
  const router = makeRouter(createMemoryHistory());
  const w = mount(DataView, { global: { plugins: [router] } });
  return { w, store };
}

async function pick(w: Awaited<ReturnType<typeof mountView>>["w"], file: File, expected: string) {
  const input = w.get("[data-testid=file-input]");
  Object.defineProperty(input.element, "files", { value: [file], configurable: true });
  await input.trigger("change");
  await vi.waitFor(() => expect(w.find(expected).exists()).toBe(true));
  await flushPromises();
}

describe("DataView", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  test("premier lancement : trois étapes pour obtenir un bundle", async () => {
    const { w } = await mountView();
    expect(w.get("[data-testid=empty]").findAll("li")).toHaveLength(3);
    expect(w.text()).toContain("pnpm compile");
  });

  test("import valide : journal conservé, bundle affiché", async () => {
    const { w } = await mountView();
    await pick(w, fileOf(validZip()), "[role=status]");
    expect(w.get("[role=status]").text()).toContain("Journal conservé.");
    expect(w.get("[role=status]").text()).toContain("semaine 2/4");
    expect(w.get("[data-testid=current-bundle]").text()).toContain("Programme de base");
  });

  test("import invalide : titre d'échec et bundle précédent toujours affiché", async () => {
    const { w } = await mountView();
    await pick(w, fileOf(validZip()), "[role=status]");
    await pick(w, fileOf(strToU8("x")), "[role=alert]");
    const alert = w.get("[role=alert]");
    expect(alert.text()).toContain("Import refusé. Rien n'a été modifié.");
    expect(alert.text()).toContain("ce n'est pas un zip");
    expect(w.get("[data-testid=current-bundle]").text()).toContain("Programme de base");
  });

  test("chargement : message de lecture, pas d'écran vide", async () => {
    appDeps.db = makeDb(crypto.randomUUID());
    setActivePinia(createPinia());
    const w = mount(DataView, { global: { plugins: [makeRouter(createMemoryHistory())] } });
    expect(w.text()).toContain("Lecture des données");
    expect(w.find("[data-testid=empty]").exists()).toBe(false);
  });
});
