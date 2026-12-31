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
import { publishedDeps, usePublished } from "../composables/usePublished";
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

type Panel = Awaited<ReturnType<typeof mountView>>["w"];
const reply = (w: Panel, row: "import" | "export") => w.get(`[data-testid=${row}-reply]`);
const filled = (w: Panel) => w.findAll("[data-slot=button][data-variant=default]");

describe("DataPanel", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  test("premier lancement : jamais importées, « Importer » est le seul bouton plein", async () => {
    const { w } = await mountView();
    expect(w.get("[data-testid=import-date]").text()).toBe("Jamais importées");
    expect(w.get("[data-testid=export-date]").text()).toBe("Jamais exporté");
    expect(filled(w).map((x) => x.text())).toEqual(["Importer"]);
  });

  test("import valide : statut réussite, date des données, plus de bouton plein", async () => {
    const { w } = await mountView();
    await pick(w, fileOf(validZip()), "[data-kind=success]");
    expect(reply(w, "import").text()).toBe("À jour");
    expect(w.get("[data-testid=import-date]").text()).toMatch(/^Version du 01\/11, \d\d:\d\d$/);
    expect(filled(w)).toHaveLength(0);
  });

  test("import refusé : statut erreur, la date reste, le détail est sous la carte", async () => {
    const { w } = await mountView();
    await pick(w, fileOf(validZip()), "[data-kind=success]");
    const date = w.get("[data-testid=import-date]").text();
    await pick(w, fileOf(strToU8("x")), "[role=alert]");
    expect(reply(w, "import").text()).toBe("Refusé, rien changé");
    expect(reply(w, "import").find("[data-kind=error]").exists()).toBe(true);
    expect(w.get("[data-testid=import-date]").text()).toBe(date);
    expect(w.get("[role=alert]").text()).toContain("ce n'est pas un zip");
    expect(await appDeps.db.bundle.count()).toBe(1);
  });

  test("chargement : message de lecture, pas d'écran vide", async () => {
    appDeps.db = makeDb(crypto.randomUUID());
    setActivePinia(createPinia());
    const w = mount(DataPanel, { global: { plugins: [makeRouter(createMemoryHistory())] } });
    expect(w.text()).toContain("Lecture des données");
    expect(w.find("[data-testid=import]").exists()).toBe(false);
  });

  test("fichier choisi illisible (arrayBuffer rejeté) : message clair, rien d'écrasé", async () => {
    const { w } = await mountView();
    await pick(w, fileOf(validZip()), "[data-kind=success]");
    const bad = fileOf(validZip());
    bad.arrayBuffer = () => Promise.reject(new Error("NotReadableError"));
    await pick(w, bad, "[role=alert]");
    expect(w.get("[role=alert]").text()).toContain("Le fichier n'a pas pu être lu.");
    expect(await appDeps.db.bundle.count()).toBe(1);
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
      expect(w.get("[data-testid=import-date]").text()).toBe("Jamais importées");

      await w.get("[data-testid=confirm-import]").trigger("click");
      await vi.waitFor(() => expect(reply(w, "import").text()).toBe("À jour"));
      expect(await appDeps.db.bundle.count()).toBe(1);
      expect(w.find("[data-testid=received]").exists()).toBe(false);
    });

    test("fichier reçu : en tête, une seule action pleine, « Confirmer »", async () => {
      fakeCaches(new Blob([validZip() as BlobPart]));
      const { w } = await mountView("/parametres/donnees?shared=1");
      await vi.waitFor(() => expect(w.find("[data-testid=received]").exists()).toBe(true));
      expect(filled(w).map((x) => x.text())).toEqual(["Confirmer"]);
      expect(w.get("section > section").attributes("data-testid")).toBe("received");
      await w.get("[data-testid=cancel-import]").trigger("click");
      expect(w.get("[data-testid=import]").text()).toBe("Importer");
    });

    test("shared=1 puis « Annuler » : rien d'écrit", async () => {
      fakeCaches(new Blob([validZip() as BlobPart]));
      const { w } = await mountView("/parametres/donnees?shared=1");
      await vi.waitFor(() => expect(w.find("[data-testid=received]").exists()).toBe(true));
      await w.get("[data-testid=cancel-import]").trigger("click");
      expect(reply(w, "import").text()).toBe("Import annulé");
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
      expect(reply(w, "import").text()).toBe("Aucun fichier reçu");
    });

    test("shared=0 : Aucun fichier reçu.", async () => {
      fakeCaches(new Blob([validZip() as BlobPart]));
      const { w, router } = await mountView("/parametres/donnees?shared=0");
      expect(reply(w, "import").text()).toBe("Aucun fichier reçu");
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

/** Dossier du téléphone : `zip` absent = pas de bundle.zip ; `keep` faux = journal relu vide. */
function phoneFolder(o: { zip?: () => Blob; permission?: PermissionState } = {}) {
  const state = { keep: true, written: [] as string[] };
  let journal = "";
  const permission = o.permission ?? "granted";
  const dir: SyncDir = {
    name: "SportStudio",
    queryPermission: async () => permission,
    requestPermission: async () => permission,
    getFileHandle: async (name) => {
      if (name === "bundle.zip" && !o.zip) throw new DOMException("absent", "NotFoundError");
      return {
        getFile: async () =>
          name === "bundle.zip" ? o.zip!() : new Blob([state.keep ? journal : ""]),
        createWritable: async () => ({
          write: async (data: string) => {
            state.written.push(name);
            journal = data;
          },
          close: async () => undefined,
        }),
      };
    },
  };
  syncDeps.picker = () => async () => dir;
  return { dir, state };
}

/** Ouverture de l'appli avec un dossier déjà choisi (un faux dossier ne va pas dans IndexedDB). */
async function openWith(dir: SyncDir) {
  const spy = vi.spyOn(appDeps.db.folder, "get").mockResolvedValue({ id: "current", handle: dir });
  const opening = mount(defineComponent({ setup: () => useSync(), render: () => null }));
  await opening.vm.auto();
  await flushPromises();
  spy.mockRestore();
}

describe("Données : dossier du téléphone", () => {
  // État partagé du dossier : chaque test part sans dossier ni réponse.
  const reset = () =>
    mount(defineComponent({ setup: () => useSync(), render: () => null })).vm.forget();
  beforeEach(async () => {
    localStorage.clear();
    await reset();
  });
  afterEach(async () => {
    await reset();
    syncDeps.picker = () => undefined;
  });

  const importer = async (w: Panel, expected: string) => {
    await w.get("[data-testid=import]").trigger("click");
    await vi.waitFor(() => expect(reply(w, "import").text()).toBe(expected));
  };

  test("navigateur sans accès aux dossiers : « Importer » ouvre le choix de fichier", async () => {
    const { w } = await mountView();
    const clicked = vi.spyOn(
      w.get("[data-testid=file-input]").element as HTMLInputElement,
      "click",
    );
    await w.get("[data-testid=import]").trigger("click");
    expect(clicked).toHaveBeenCalledOnce();
    expect(w.find("[data-testid=import-other]").exists()).toBe(false);
    expect(reply(w, "import").text()).toBe("");
  });

  test("premier appui : choisir le dossier et importer, sans écrire le journal", async () => {
    const { state } = phoneFolder({ zip: () => fileOf(validZip()) });
    const { w, store } = await mountView();
    await store.addEntry(activity);
    expect(reply(w, "import").text()).toBe("Dossier à choisir");
    await importer(w, "À jour");
    expect(state.written).toEqual([]);
    expect(w.get("[data-testid=forget-folder]").text()).toBe("Oublier le dossier SportStudio");
    // Même fichier : la réponse change, la date reste.
    const date = w.get("[data-testid=import-date]").text();
    await importer(w, "Rien de nouveau");
    expect(w.get("[data-testid=import-date]").text()).toBe(date);
  });

  test("dossier connu : exporter y écrit, sans téléchargement", async () => {
    const { state } = phoneFolder({ zip: () => fileOf(validZip()) });
    const { w, store } = await mountView();
    await store.addEntry(activity);
    await importer(w, "À jour");
    expect(filled(w).map((x) => x.text())).toEqual(["Exporter"]);
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click");
    await w.get("[data-testid=export]").trigger("click");
    await vi.waitFor(() => expect(reply(w, "export").text()).toBe("1 entrée exportée"));
    expect(state.written).toEqual(["journal-2026-11-10.json"]);
    expect(clicked).not.toHaveBeenCalled();
    clicked.mockRestore();
    expect(filled(w)).toHaveLength(0);
  });

  test("dossier sans bundle.zip, accès refusé : dits en statut", async () => {
    phoneFolder();
    const { w } = await mountView();
    await importer(w, "Aucun fichier trouvé");
    expect(reply(w, "import").find("[data-kind=error]").exists()).toBe(true);
    await w.get("[data-testid=forget-folder]").trigger("click");
    phoneFolder({ permission: "denied" });
    await importer(w, "Accès refusé");
  });

  test("à l'ouverture sans accès : rien n'a été comparé, et on le dit", async () => {
    const { dir } = phoneFolder({ permission: "prompt" });
    const { w } = await mountView();
    await openWith(dir);
    expect(reply(w, "import").text()).toBe("Pas encore vérifié");
    expect(reply(w, "import").find("[data-kind=info]").exists()).toBe(true);
    expect(reply(w, "export").text()).toBe("Rien à exporter");
  });

  test("à jour : le statut reste quand on quitte l'écran et qu'on y revient", async () => {
    phoneFolder({ zip: () => fileOf(validZip()) });
    const { w, router } = await mountView();
    await importer(w, "À jour");
    w.unmount();
    const again = mount(DataPanel, { global: { plugins: [router] } });
    await flushPromises();
    expect(reply(again, "import").text()).toBe("À jour");
    expect(filled(again)).toHaveLength(0);
  });

  test("nouveau fichier pendant une séance : à importer, sans l'importer seul", async () => {
    let zip = validZip();
    const { dir } = phoneFolder({ zip: () => fileOf(zip) });
    const { w, store } = await mountView();
    await importer(w, "À jour");
    zip = zipSync({
      "manifest.json": json({ ...b.manifest, compiledAt: "2026-11-10T06:00:00.000Z" }),
      "exos.json": json(b.exos),
      "seances.json": json(b.seances),
      "programme.json": json(b.programme),
      "conseils.json": json(b.conseils),
    });
    const before = store.bundle!.manifest.compiledAt;
    expect(before < "2026-11-10T06:00:00.000Z").toBe(true);
    store.session = {} as never;
    await store.addEntry(activity);
    w.unmount();
    const again = mount(DataPanel, { global: { plugins: [makeRouter(createMemoryHistory())] } });
    await openWith(dir);
    expect(reply(again, "import").text()).toBe("Nouvelles données");
    expect(reply(again, "import").find("[data-kind=warning]").exists()).toBe(true);
    // Un seul bouton plein, même avec un journal en attente.
    expect(filled(again).map((x) => x.text())).toEqual(["Importer"]);
    expect(store.bundle!.manifest.compiledAt).toBe(before);
    store.session = null;
    await importer(again, "À jour");
    expect(filled(again).map((x) => x.text())).toEqual(["Exporter"]);
  });

  test("retour au premier plan : le journal en attente part, les données sont relues", async () => {
    const { state } = phoneFolder({ zip: () => fileOf(validZip()) });
    const { w, store } = await mountView();
    await importer(w, "À jour");
    await store.addEntry(activity);
    expect(reply(w, "export").text()).toBe("1 entrée à exporter");
    const app = mount(defineComponent({ setup: () => useSync(), render: () => null }));
    await app.vm.auto();
    expect(state.written).toHaveLength(1);
    expect(reply(w, "export").text()).toBe("Journal à jour");
    // Rien de neuf : pas de nouvelle écriture.
    await app.vm.auto();
    expect(state.written).toHaveLength(1);
    // Une entrée déjà envoyée puis effacée est à envoyer.
    await new Promise((r) => setTimeout(r, 5));
    await store.removeEntry(activity.id);
    await flushPromises();
    expect(reply(w, "export").text()).toBe("1 entrée à exporter");
    await app.vm.auto();
    expect(state.written).toHaveLength(2);
    expect(reply(w, "export").text()).toBe("Journal à jour");
  });

  test("à l'ouverture avec accès : journal écrit, données lues, rien à signaler", async () => {
    const { dir, state } = phoneFolder();
    const { w, store } = await mountView();
    await store.addEntry(activity);
    expect(reply(w, "export").text()).toBe("1 entrée à exporter");
    await openWith(dir);
    expect(state.written).toHaveLength(1);
    expect(reply(w, "import").text()).toBe("Aucun fichier trouvé");
    expect(reply(w, "export").text()).toBe("Journal à jour");
    expect(w.get("[data-testid=export-date]").text()).toMatch(/^Exporté le/);
  });

  test("à l'ouverture, journal relu vide : le dire sur sa ligne, l'export ne compte plus", async () => {
    const { dir, state } = phoneFolder();
    state.keep = false;
    const { w, store } = await mountView();
    await store.addEntry(activity);
    await openWith(dir);
    expect(reply(w, "export").text()).toBe("Journal non écrit");
    expect(w.get("[data-testid=export-date]").text()).toBe("Jamais exporté");
    expect(filled(w).map((x) => x.text())).toContain("Importer");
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
    expect(reply(w, "export").text()).toBe("Dans Téléchargements");
  });

  test("dernier export affiché après un export réussi", async () => {
    URL.createObjectURL = () => "blob:x";
    URL.revokeObjectURL = () => undefined;
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const w = await setup([seance("s1", "2026-11-24")]);
    expect(w.get("[data-testid=export-date]").text()).toBe("Jamais exporté");
    expect(reply(w, "export").text()).toBe("1 entrée à exporter");
    expect(reply(w, "export").find("[data-kind=warning]").exists()).toBe(true);
    await w.get("[data-testid=export]").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=export-date]").text()).toMatch(/^Exporté le \d\d\/\d\d, /);
    expect(reply(w, "export").find("[data-kind=success]").exists()).toBe(true);
  });

  test("aucune entrée à exporter et données présentes : zéro bouton plein", async () => {
    const w = await setup([]);
    expect(filled(w).map((x) => x.text())).toEqual(["Importer"]);
    await pick(w, fileOf(validZip()), "[data-kind=success]");
    expect(filled(w)).toHaveLength(0);
  });

  test("import invalide : aucun « bundle » hors de bundle.zip", async () => {
    const w = await setup([]);
    const bad = zipSync({ "manifest.json": json({ format: 3 }) });
    await pick(w, fileOf(bad), "[role=alert]");
    const text = w.get("[role=alert]").text();
    expect(text).toContain("import est refusé");
    expect(text.replaceAll("bundle.zip", "")).not.toMatch(/bundle/i);
  });

  test("le mot bundle n'apparaît que dans bundle.zip", async () => {
    const w = await setup([]);
    expect(w.text().replaceAll("bundle.zip", "")).not.toMatch(/bundle/i);
    await pick(w, fileOf(validZip()), "[data-kind=success]");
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
    expect(reply(w, "export").text()).toBe("Dans Téléchargements");
    Reflect.deleteProperty(navigator, "canShare");
    Reflect.deleteProperty(navigator, "share");
  });
});

describe("Données : date en ligne", () => {
  const LATER = "2026-11-09T07:30:00.000Z";
  const offline = () => Promise.reject(new TypeError("Failed to fetch"));
  const real = publishedDeps.read;
  const reset = async () => {
    await mount(defineComponent({ setup: () => useSync(), render: () => null })).vm.forget();
    usePublished().reset();
  };
  beforeEach(async () => {
    localStorage.clear();
    setActivePinia(createPinia());
    await reset();
  });
  afterEach(async () => {
    publishedDeps.read = real;
    syncDeps.picker = () => undefined;
    await reset();
  });

  /** Données déjà sur le téléphone (compilées le 01/11), puis l'écran rouvert. */
  async function reopened(read: () => Promise<string | null>) {
    const { w, router } = await mountView();
    await pick(w, fileOf(validZip()), "[data-kind=success]");
    w.unmount();
    publishedDeps.read = read;
    const again = mount(DataPanel, { global: { plugins: [router] } });
    await flushPromises();
    return again;
  }

  test("plus récente : « Nouvelles données », « Importer » plein, sans accès au dossier", async () => {
    const w = await reopened(async () => LATER);
    expect(reply(w, "import").text()).toBe("Nouvelles données");
    expect(reply(w, "import").find("[data-kind=warning]").exists()).toBe(true);
    expect(filled(w).map((x) => x.text())).toEqual(["Importer"]);
  });

  test("la même : « À jour », aucun bouton plein", async () => {
    const w = await reopened(async () => b.manifest.compiledAt);
    expect(reply(w, "import").text()).toBe("À jour");
    expect(filled(w)).toHaveLength(0);
  });

  test("sans réseau : on le dit ; des données déjà annoncées restent à importer", async () => {
    const w = await reopened(offline);
    expect(reply(w, "import").text()).toBe("Pas de réseau");
    w.unmount();
    await usePublishedOnce(async () => LATER);
    publishedDeps.read = offline;
    const again = mount(DataPanel, { global: { plugins: [makeRouter(createMemoryHistory())] } });
    await flushPromises();
    expect(reply(again, "import").text()).toBe("Nouvelles données");
  });

  test("rien de publié : aucune affirmation", async () => {
    const w = await reopened(async () => null);
    expect(reply(w, "import").text()).toBe("");
  });

  test("jamais importées : la date en ligne ne dit rien de plus", async () => {
    publishedDeps.read = async () => LATER;
    const { w } = await mountView();
    expect(reply(w, "import").text()).toBe("");
  });

  test("dossier sans le nouveau fichier : « Fichier pas reçu »", async () => {
    phoneFolder({ zip: () => fileOf(validZip()) });
    const w = await reopened(async () => LATER);
    await w.get("[data-testid=import]").trigger("click");
    await vi.waitFor(() => expect(reply(w, "import").text()).toBe("Fichier pas reçu"));
    expect(reply(w, "import").find("[data-kind=warning]").exists()).toBe(true);
  });

  const usePublishedOnce = async (read: () => Promise<string | null>) => {
    publishedDeps.read = read;
    await usePublished().check();
  };
});
