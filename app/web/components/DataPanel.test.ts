// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { strToU8, zipSync } from "fflate";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { defineComponent } from "vue";
import { createMemoryHistory } from "vue-router";
import { JournalExport, type JournalEntry } from "../../domain/journal";
import { bundleFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { SHARE_CACHE, SHARED_KEY, shareDeps } from "../share-target";
import { appDeps, useAppStore } from "../stores/app";
import { syncDeps, type SyncDir } from "../sync";
import { useSync } from "../composables/useSync";
import DataPanel from "./DataPanel.vue";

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
  const w = mount(DataPanel, { global: { plugins: [router] } });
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

describe("DataPanel", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  test("premier lancement : trois étapes pour obtenir des séances", async () => {
    const { w } = await mountView();
    expect(w.get("[data-testid=empty]").findAll("li")).toHaveLength(3);
    expect(w.text()).toContain("pnpm compile");
  });

  test("statuts : import valide = carte success, refusé = carte error", async () => {
    const { w } = await mountView();
    await pick(w, fileOf(validZip()), "[role=status]");
    expect(w.get("[data-kind=success]").text()).toContain("Séances importées.");
    await pick(w, fileOf(strToU8("x")), "[role=alert]");
    expect(w.get("[data-kind=error]").text()).toContain("Import refusé");
  });

  test("pastilles d'état : « Pas encore » sans séances, la date seule une fois importées", async () => {
    const { w } = await mountView();
    expect(w.get("[data-testid=pill-bundle]").text()).toBe("Pas encore");
    expect(w.find("[data-testid=pill-export]").exists()).toBe(false);
    await pick(w, fileOf(validZip()), "[role=status]");
    // Sans dossier, rien à comparer : la date d'import suffit.
    expect(w.find("[data-testid=pill-bundle]").exists()).toBe(false);
    expect(w.get("[data-testid=current-bundle]").text()).toContain("Importées le");
  });

  test("import valide : journal conservé, séances affichées", async () => {
    const { w } = await mountView();
    await pick(w, fileOf(validZip()), "[role=status]");
    expect(w.get("[role=status]").text()).toContain("Journal conservé.");
    expect(w.text()).not.toContain("Voir la semaine");
    expect(w.get("[data-testid=current-bundle]").text()).toContain("Programme de base");
  });

  test("import invalide : titre d'échec et fichier précédent toujours affiché", async () => {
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
    const w = mount(DataPanel, { global: { plugins: [makeRouter(createMemoryHistory())] } });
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
      const { w, router } = await mountView("/parametres/donnees?shared=1");
      await vi.waitFor(() => expect(w.find("[data-testid=received]").exists()).toBe(true));
      expect(w.get("[data-testid=received]").text()).toContain("Fichier reçu");
      expect(w.get("[data-testid=received]").text()).toContain("semaine 2/4");
      expect(store.size).toBe(0);
      expect(router.currentRoute.value.query.shared).toBeUndefined();
      expect(await appDeps.db.bundle.count()).toBe(0);
      expect(w.find("[data-testid=current-bundle]").exists()).toBe(false);

      await w.get("[data-testid=confirm-import]").trigger("click");
      await vi.waitFor(() => expect(w.text()).toContain("Séances importées."));
      expect(await appDeps.db.bundle.count()).toBe(1);
      expect(w.find("[data-testid=received]").exists()).toBe(false);
    });

    test("fichier reçu : en tête, une seule action pleine, « Confirmer »", async () => {
      fakeCaches(new Blob([validZip() as BlobPart]));
      const { w } = await mountView("/parametres/donnees?shared=1");
      await vi.waitFor(() => expect(w.find("[data-testid=received]").exists()).toBe(true));
      const primaries = w.findAll("[data-size=primary-action]");
      expect(primaries).toHaveLength(1);
      expect(primaries[0]!.attributes("data-testid")).toBe("confirm-import");
      expect(primaries[0]!.text()).toBe("Confirmer");
      expect(w.get("section > section").attributes("data-testid")).toBe("received");
      await w.get("[data-testid=cancel-import]").trigger("click");
      expect(w.get("[data-testid=import]").text()).toBe("Importer les séances");
    });

    test("shared=1 puis « Annuler » : rien d'écrit", async () => {
      fakeCaches(new Blob([validZip() as BlobPart]));
      const { w } = await mountView("/parametres/donnees?shared=1");
      await vi.waitFor(() => expect(w.find("[data-testid=received]").exists()).toBe(true));
      await w.get("[data-testid=cancel-import]").trigger("click");
      expect(w.get("[data-testid=notice]").text()).toBe("Import annulé.");
      expect(w.find("[data-testid=received]").exists()).toBe(false);
      expect(await appDeps.db.bundle.count()).toBe(0);
    });

    test("shared=1 invalide : erreurs affichées, pas de bouton Importer", async () => {
      fakeCaches(new Blob([strToU8("x") as BlobPart]));
      const { w } = await mountView("/parametres/donnees?shared=1");
      await vi.waitFor(() => expect(w.find("[role=alert]").exists()).toBe(true));
      expect(w.get("[role=alert]").text()).toContain("ce n'est pas un zip");
      expect(w.find("[data-testid=confirm-import]").exists()).toBe(false);
      expect(await appDeps.db.bundle.count()).toBe(0);
    });

    test("shared=1 sans entrée en cache : Aucun fichier reçu.", async () => {
      fakeCaches();
      const { w } = await mountView("/parametres/donnees?shared=1");
      expect(w.get("[data-testid=notice]").text()).toBe("Aucun fichier reçu.");
    });

    test("shared=0 : Aucun fichier reçu.", async () => {
      fakeCaches(new Blob([validZip() as BlobPart]));
      const { w, router } = await mountView("/parametres/donnees?shared=0");
      expect(w.get("[data-testid=notice]").text()).toBe("Aucun fichier reçu.");
      expect(router.currentRoute.value.query.shared).toBeUndefined();
    });

    test("fichier partagé illisible : message en français", async () => {
      const store = fakeCaches();
      store.set(SHARED_KEY, { blob: () => Promise.reject(new Error("x")) } as unknown as Response);
      const { w } = await mountView("/parametres/donnees?shared=1");
      expect(w.get("[role=alert]").text()).toContain("Le fichier reçu n'a pas pu être lu.");
    });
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
  const w = mount(DataPanel, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

describe("Données : synchroniser", () => {
  afterEach(() => {
    syncDeps.picker = () => undefined;
  });

  test("navigateur sans accès aux dossiers : pas de bouton", async () => {
    const { w } = await mountView();
    expect(w.find("[data-testid=sync]").exists()).toBe(false);
  });

  test("journal relu vide : le dire, ne pas compter l'export", async () => {
    syncDeps.picker = () => async () => ({
      name: "SportStudio",
      getFileHandle: async () => ({
        getFile: async () => new Blob([]),
        createWritable: async () => ({
          write: async () => undefined,
          close: async () => undefined,
        }),
      }),
    });
    const { w, store } = await mountView();
    await store.addEntry(activity);
    await w.get("[data-testid=sync]").trigger("click");
    await vi.waitFor(() => expect(w.text()).toContain("Journal non écrit, réessaie."));
    expect(w.get("[data-testid=sync]").text()).not.toBe("Synchronisé");
    expect(w.get("[data-testid=pill-export]").text()).not.toBe("À jour");
    await w.get("[data-testid=forget-folder]").trigger("click");
    await flushPromises();
  });

  test("à l'ouverture, journal relu vide : l'export du jour n'est plus « À jour »", async () => {
    let full = true;
    let text = "";
    const dir: SyncDir = {
      name: "SportStudio",
      queryPermission: async () => "granted",
      getFileHandle: async (name) => {
        if (name === "bundle.zip") throw new DOMException("absent", "NotFoundError");
        return {
          getFile: async () => new Blob([full ? text : ""]),
          createWritable: async () => ({
            write: async (data: string) => {
              text = data;
            },
            close: async () => undefined,
          }),
        };
      },
    };
    syncDeps.picker = () => async () => dir;
    const { w, store } = await mountView();
    await store.addEntry(activity);
    await w.get("[data-testid=sync]").trigger("click");
    await vi.waitFor(() => expect(w.get("[data-testid=pill-export]").text()).toBe("À jour"));

    full = false;
    // Un faux dossier ne se range pas dans IndexedDB : il est rendu comme s'il y était.
    vi.spyOn(appDeps.db.folder, "get").mockResolvedValue({ id: "current", handle: dir });
    const opening = mount(defineComponent({ setup: () => useSync(), render: () => null }));
    await opening.vm.auto();
    await flushPromises();
    expect(w.get("[data-testid=pill-export]").text()).not.toBe("À jour");
    expect(w.text()).toContain("Journal non écrit, réessaie.");
    await w.get("[data-testid=forget-folder]").trigger("click");
    await flushPromises();
  });

  test("premier appui : choisir le dossier, importer et écrire le journal", async () => {
    const written: string[] = [];
    let journal: Blob | null = null;
    const dir: SyncDir = {
      name: "SportStudio",
      getFileHandle: async (name) => ({
        getFile: async () => (name !== "bundle.zip" && journal ? journal : fileOf(validZip())),
        createWritable: async () => ({
          write: async (text) => {
            written.push(name);
            journal = new Blob([text]);
          },
          close: async () => undefined,
        }),
      }),
    };
    syncDeps.picker = () => async () => dir;
    const { w, store } = await mountView();
    await store.addEntry(activity);
    expect(w.get("[data-testid=sync-folder]").text()).toContain("Choisir une fois le dossier");
    await w.get("[data-testid=sync]").trigger("click");
    await vi.waitFor(() => expect(w.find("[data-testid=sync-message]").exists()).toBe(true));
    expect(w.get("[data-testid=sync-message]").text()).toContain("Nouvelles séances importées");
    expect(written).toEqual(["journal-2026-11-10.json"]);
    expect(w.get("[data-testid=sync-folder]").text()).toBe("Dossier SportStudio");
    expect(w.get("[data-testid=sync]").text()).toBe("Synchronisé");
    expect(w.get("[data-testid=pill-bundle]").text()).toBe("À jour");
    expect(w.get("[data-testid=export-fact]").text()).toContain("Envoyé le");
    expect(w.get("[data-testid=pill-export]").text()).toBe("À jour");
    expect(w.get("[data-testid=data-more]").find("[data-testid=import]").exists()).toBe(true);
    // Dossier connu : exporter y écrit aussi, sans téléchargement.
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click");
    await w.get("[data-testid=export]").trigger("click");
    await vi.waitFor(() => expect(w.find("[data-testid=exported]").exists()).toBe(true));
    expect(w.get("[data-testid=exported]").text()).toContain("dans le dossier SportStudio");
    expect(written).toHaveLength(2);
    expect(clicked).not.toHaveBeenCalled();
    clicked.mockRestore();
    await w.get("[data-testid=forget-folder]").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=sync-folder]").text()).toContain("Choisir une fois");
  });
});

describe("Données : journal", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("Copier pour le tableau copie les séances en lignes de vault", async () => {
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
    expect(name).toMatch(/^journal-2026-11-26-\d{6}\.json$/);
    const parsed = JournalExport.parse(JSON.parse(await blob!.text()));
    expect(parsed.entries).toHaveLength(1);
    expect(w.get("[data-testid=exported]").text()).toBe(
      "Journal exporté (1 entrée) dans Téléchargements.",
    );
  });

  test("dernier export affiché après un export réussi", async () => {
    URL.createObjectURL = () => "blob:x";
    URL.revokeObjectURL = () => undefined;
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const w = await setup([seance("s1", "2026-11-24")]);
    expect(w.get("[data-testid=export-fact]").text()).toBe("Jamais envoyé");
    expect(w.get("[data-testid=pill-export]").text()).toBe("1 à envoyer");
    await w.get("[data-testid=export]").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=export-fact]").text()).toMatch(/^Envoyé le \d\d\/\d\d à/);
    expect(w.get("[data-testid=pill-export]").text()).toBe("À jour");
  });

  test("un seul bouton plein dans chaque état (vide, fichier reçu, fichier présent → zéro)", async () => {
    const w = await setup([]);
    expect(w.findAll("[data-size=primary-action]")).toHaveLength(1);
    expect(w.get("[data-testid=import]").attributes("data-size")).toBe("primary-action");
    expect(w.get("[data-testid=export]").attributes("data-size")).not.toBe("primary-action");
    await pick(w, fileOf(validZip()), "[data-testid=current-bundle]");
    expect(w.findAll("[data-size=primary-action]")).toHaveLength(0);
    expect(w.get("[data-testid=import]").text()).toBe("Importer les séances");
  });

  test("import invalide : aucun « bundle » hors de bundle.zip", async () => {
    const w = await setup([]);
    const bad = zipSync({ "manifest.json": json({ format: 3 }) });
    await pick(w, fileOf(bad), "[role=alert]");
    const text = w.get("[role=alert]").text();
    expect(text).toContain("Import refusé");
    expect(text.replaceAll("bundle.zip", "")).not.toMatch(/bundle/i);
  });

  test("le mot bundle n'apparaît que dans bundle.zip", async () => {
    const w = await setup([]);
    expect(w.text().replaceAll("bundle.zip", "")).not.toMatch(/bundle/i);
    await pick(w, fileOf(validZip()), "[data-testid=current-bundle]");
    expect(w.text().replaceAll("bundle.zip", "")).not.toMatch(/bundle/i);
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
    expect(name).toMatch(/^journal-2026-11-26-\d{6}\.json$/);
    expect(w.find("[role=alert]").exists()).toBe(false);
    expect(w.find("[data-testid=exported]").exists()).toBe(true);
    Reflect.deleteProperty(navigator, "canShare");
    Reflect.deleteProperty(navigator, "share");
  });
});
