// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { strToU8, zipSync } from "fflate";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import { JournalExport, type JournalEntry } from "../../domain/journal";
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

  test("affiche la version du build, pour vérifier la mise à jour du téléphone", async () => {
    const { w } = await mountView();
    expect(w.text()).toMatch(/Version \S+ · \d{4}-\d{2}-\d{2}/);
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

  test("liens Imprimer : présents avec un bundle, absents sans", async () => {
    const { w } = await mountView();
    expect(w.find("[data-testid=print-links]").exists()).toBe(false);
    await pick(w, fileOf(validZip()), "[role=status]");
    expect(w.get("[data-testid=print-links]").findAll("a")).toHaveLength(3);
    const jours = w.get("[data-testid=print-links]").findAll("a")[2]!;
    expect(jours.text()).toBe("Jours");
    expect(jours.attributes("href")).toBe("/imprimer/jour");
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

  test("fichier choisi illisible (arrayBuffer rejeté) : message clair, rien d'écrasé", async () => {
    const { w } = await mountView();
    await pick(w, fileOf(validZip()), "[role=status]");
    const bad = fileOf(validZip());
    bad.arrayBuffer = () => Promise.reject(new Error("NotReadableError"));
    await pick(w, bad, "[role=alert]");
    expect(w.get("[role=alert]").text()).toContain("Import refusé. Rien n'a été modifié.");
    expect(w.get("[role=alert]").text()).toContain("Le fichier n'a pas pu être lu.");
    expect(await appDeps.db.bundle.count()).toBe(1);
    expect(w.get("[data-testid=current-bundle]").text()).toContain("Programme de base");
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

    test("shared=1 valide : rien d'écrit avant « Importer », puis importé", async () => {
      const store = fakeCaches(new Blob([validZip() as BlobPart]));
      const { w, router } = await mountView("/donnees?shared=1");
      await vi.waitFor(() => expect(w.find("[data-testid=received]").exists()).toBe(true));
      expect(w.get("[data-testid=received]").text()).toContain("Fichier reçu");
      expect(w.get("[data-testid=received]").text()).toContain("semaine 2/4");
      expect(store.size).toBe(0);
      expect(router.currentRoute.value.query.shared).toBeUndefined();
      expect(await appDeps.db.bundle.count()).toBe(0);
      expect(w.find("[data-testid=current-bundle]").exists()).toBe(false);

      await w.get("[data-testid=confirm-import]").trigger("click");
      await vi.waitFor(() => expect(w.text()).toContain("Bundle importé."));
      expect(await appDeps.db.bundle.count()).toBe(1);
      expect(w.find("[data-testid=received]").exists()).toBe(false);
    });

    test("fichier reçu : carte en tête, une seule action principale, celle d'Importer", async () => {
      fakeCaches(new Blob([validZip() as BlobPart]));
      const { w } = await mountView("/donnees?shared=1");
      await vi.waitFor(() => expect(w.find("[data-testid=received]").exists()).toBe(true));
      const primaries = w.findAll("[data-size=primary-action]");
      expect(primaries).toHaveLength(1);
      expect(primaries[0]!.attributes("data-testid")).toBe("confirm-import");
      const importBtn = () => w.findAll("button").filter((b) => b.text() === "Importer un bundle");
      expect(importBtn()).toHaveLength(0);
      const cards = w.findAll("section > div");
      expect(cards[0]!.attributes("data-testid")).toBe("received");
      await w.get("[data-testid=cancel-import]").trigger("click");
      expect(importBtn()).toHaveLength(1);
    });

    test("shared=1 puis « Annuler » : rien d'écrit", async () => {
      fakeCaches(new Blob([validZip() as BlobPart]));
      const { w } = await mountView("/donnees?shared=1");
      await vi.waitFor(() => expect(w.find("[data-testid=received]").exists()).toBe(true));
      await w.get("[data-testid=cancel-import]").trigger("click");
      expect(w.get("[data-testid=notice]").text()).toBe("Import annulé.");
      expect(w.find("[data-testid=received]").exists()).toBe(false);
      expect(await appDeps.db.bundle.count()).toBe(0);
    });

    test("shared=1 invalide : erreurs affichées, pas de bouton Importer", async () => {
      fakeCaches(new Blob([strToU8("x") as BlobPart]));
      const { w } = await mountView("/donnees?shared=1");
      await vi.waitFor(() => expect(w.find("[role=alert]").exists()).toBe(true));
      expect(w.get("[role=alert]").text()).toContain("ce n'est pas un zip");
      expect(w.find("[data-testid=confirm-import]").exists()).toBe(false);
      expect(await appDeps.db.bundle.count()).toBe(0);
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

  test("réglages des conseils : quatre cases, sources grisées quand Conseils est décoché", async () => {
    localStorage.clear();
    const { w } = await mountView();
    const box = (id: string) => w.get(`[data-testid=conseil-${id}]`);
    expect(
      ["all", "moi", "soignant", "coach"].map((id) =>
        w.find(`[data-testid=conseil-${id}]`).exists(),
      ),
    ).toEqual([true, true, true, true]);
    expect(box("moi").attributes("disabled")).toBeUndefined();
    await box("all").setValue(false);
    for (const id of ["moi", "soignant", "coach"]) {
      expect(box(id).attributes("disabled")).toBeDefined();
    }
    expect(JSON.parse(localStorage.getItem("conseils")!).all).toBe(false);
    localStorage.clear();
  });
  test("Réglages : un seul thème, choisir Sombre écrit localStorage.theme", async () => {
    localStorage.clear();
    const { w } = await mountView();
    expect(w.find("[role=radiogroup][aria-label=Thème]").exists()).toBe(false);
    expect(w.find("[role=radiogroup][aria-label=Affichage]").exists()).toBe(true);
    await w.get("[data-testid=mode-dark]").trigger("click");
    await flushPromises();
    expect(JSON.parse(localStorage.getItem("theme")!)).toEqual({ mode: "dark" });
    expect(w.get("[data-testid=mode-dark]").attributes("aria-checked")).toBe("true");
    expect(w.get("[data-testid=mode-system]").attributes("aria-checked")).toBe("false");
    localStorage.clear();
  });
});

const seance = (id: string, date: string, extra: Partial<JournalEntry> = {}): JournalEntry =>
  ({
    kind: "seance",
    id,
    date,
    startedAt: `${date}T08:00:00.000Z`,
    seance: "renfo",
    durationSec: 1200,
    pain: 2,
    note: "RAS | ok",
    steps: [
      { id: "pompes", label: "Pompes", state: "done", done: { sets: 3, reps: 10 } },
      { id: "gainage", label: "Gainage", state: "skipped", reason: "pain", pain: 5 },
    ],
    ...extra,
  }) as JournalEntry;

const activity: JournalEntry = {
  kind: "activity",
  id: "a1",
  date: "2026-11-25",
  activity: "marche",
  label: "Marche",
};

async function setup(entries: JournalEntry[]) {
  appDeps.db = makeDb(crypto.randomUUID());
  appDeps.today = () => "2026-11-26";
  setActivePinia(createPinia());
  const store = useAppStore();
  await store.load();
  for (const e of entries) await store.addEntry(e);
  const router = makeRouter(createMemoryHistory());
  await router.push("/");
  await router.isReady();
  const w = mount(DataView, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

describe("Données : journal", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("Copier en lignes copie les séances en lignes de vault", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const w = await setup([seance("s1", "2026-11-24"), activity]);
    await w.get("[data-testid=copy]").trigger("click");
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith("| 2026-11-24 | renfo | 2 | RAS \\| ok |");
    expect(w.text()).toContain("Copié");
  });

  test("export : fichier journal-2026-11-26.json valide", async () => {
    let blob: Blob | undefined;
    let name = "";
    URL.createObjectURL = (b: Blob | MediaSource) => {
      blob = b as Blob;
      return "blob:x";
    };
    URL.revokeObjectURL = () => undefined;
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      name = this.download;
    });
    const w = await setup([seance("s1", "2026-11-24")]);
    await w.get("[data-testid=export]").trigger("click");
    await flushPromises();
    expect(name).toBe("journal-2026-11-26.json");
    const parsed = JournalExport.parse(JSON.parse(await blob!.text()));
    expect(parsed.entries).toHaveLength(1);
    expect(w.get("[data-testid=exported]").text()).toBe("Journal exporté (1 entrée).");
  });

  test("dernier export affiché après un export réussi", async () => {
    URL.createObjectURL = () => "blob:x";
    URL.revokeObjectURL = () => undefined;
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const w = await setup([seance("s1", "2026-11-24")]);
    expect(w.get("[data-testid=export-fact]").text()).toContain("jamais exporté");
    await w.get("[data-testid=export]").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=export-fact]").text()).toContain("dernier export le 26/11");
  });

  test("un seul bouton principal : l'import", async () => {
    const w = await setup([]);
    expect(w.findAll("button.min-h-16")).toHaveLength(1);
    expect(w.get("[data-testid=export]").classes()).not.toContain("min-h-16");
  });

  test("partage en échec (hors annulation) : repli téléchargement", async () => {
    URL.createObjectURL = () => "blob:x";
    URL.revokeObjectURL = () => undefined;
    let name = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      name = this.download;
    });
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    Object.defineProperty(navigator, "share", {
      value: vi.fn().mockRejectedValue(new Error("boom")),
      configurable: true,
    });
    const w = await setup([seance("s1", "2026-11-24")]);
    await w.get("[data-testid=export]").trigger("click");
    await flushPromises();
    expect(name).toBe("journal-2026-11-26.json");
    expect(w.find("[role=alert]").exists()).toBe(false);
    expect(w.find("[data-testid=exported]").exists()).toBe(true);
    Reflect.deleteProperty(navigator, "canShare");
    Reflect.deleteProperty(navigator, "share");
  });
});
