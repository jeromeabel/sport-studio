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
import { SHARE_CACHE, SHARED_KEY, shareDeps } from "../share-target";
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

async function mountView(url = "/") {
  appDeps.db = makeDb(crypto.randomUUID());
  appDeps.today = () => "2026-11-10";
  setActivePinia(createPinia());
  const store = useAppStore();
  await store.load();
  const router = makeRouter(createMemoryHistory());
  await router.push(url);
  await router.isReady();
  const w = mount(DataView, { global: { plugins: [router] } });
  await flushPromises();
  return { w, store, router };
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

  describe("réception d'un partage", () => {
    function fakeCaches(blob?: Blob) {
      const store = new Map<string, Response>();
      if (blob) store.set(SHARED_KEY, { blob: async () => blob } as unknown as Response);
      shareDeps.caches = () =>
        ({
          open: async (name: string) => {
            expect(name).toBe(SHARE_CACHE);
            return {
              put: async (k: string, r: Response) => void store.set(k, r),
              match: async (k: string) => store.get(k),
              delete: async (k: string) => store.delete(k),
            };
          },
        }) as unknown as CacheStorage;
      return store;
    }

    test("shared=1 : fichier importé une fois, entrée supprimée, requête effacée", async () => {
      const store = fakeCaches(new Blob([validZip() as BlobPart]));
      const { w, router } = await mountView("/donnees?shared=1");
      await vi.waitFor(() => expect(w.find("[role=status]").exists()).toBe(true));
      expect(w.text()).toContain("Bundle importé.");
      expect(store.size).toBe(0);
      expect(router.currentRoute.value.query.shared).toBeUndefined();
    });

    test("shared=1 sans entrée en cache : Aucun fichier reçu.", async () => {
      fakeCaches();
      const { w } = await mountView("/donnees?shared=1");
      expect(w.get("[data-testid=notice]").text()).toBe("Aucun fichier reçu.");
    });

    test("shared=0 : Aucun fichier reçu.", async () => {
      fakeCaches(new Blob([validZip() as BlobPart]));
      const { w, router } = await mountView("/donnees?shared=0");
      expect(w.get("[data-testid=notice]").text()).toBe("Aucun fichier reçu.");
      expect(router.currentRoute.value.query.shared).toBeUndefined();
    });

    test("fichier partagé illisible : message en français", async () => {
      const store = fakeCaches();
      store.set(SHARED_KEY, { blob: () => Promise.reject(new Error("x")) } as unknown as Response);
      const { w } = await mountView("/donnees?shared=1");
      expect(w.get("[role=alert]").text()).toContain("Le fichier reçu n'a pas pu être lu.");
    });
  });
});
