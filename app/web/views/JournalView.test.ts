// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { JournalExport, type JournalEntry } from "../../domain/journal";
import { makeDb } from "../db";
import { appDeps, useAppStore } from "../stores/app";
import { createMemoryHistory } from "vue-router";
import { makeRouter } from "../router";
import DataView from "./DataView.vue";
import JournalView from "./JournalView.vue";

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

async function setup(component: typeof DataView | typeof JournalView, entries: JournalEntry[]) {
  appDeps.db = makeDb(crypto.randomUUID());
  appDeps.today = () => "2026-11-26";
  setActivePinia(createPinia());
  const store = useAppStore();
  await store.load();
  for (const e of entries) await store.addEntry(e);
  const router = makeRouter(createMemoryHistory());
  await router.push("/");
  await router.isReady();
  const w = mount(component, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

describe("Journal et export", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("sans entrée : message", async () => {
    const w = await setup(JournalView, []);
    expect(w.text()).toContain("Aucune séance enregistrée.");
  });

  test("lien « Accueil » en tête (Journal et Données)", async () => {
    for (const c of [JournalView, DataView]) {
      const w = await setup(c, []);
      const back = w.findAll("a")[0]!;
      expect(back.text()).toContain("Accueil");
      expect(back.attributes("href")).toBe("/");
      expect(back.classes()).toContain("min-h-12");
    }
  });

  test("regroupé par semaine, étapes dépliables", async () => {
    const w = await setup(JournalView, [seance("s1", "2026-11-24"), activity]);
    expect(w.text()).toContain("Semaine du 23/11");
    expect(w.text()).toContain("1 faite · 1 passée");
    expect(w.text()).toContain("passée : douleur 5/10");
    expect(w.findAll("details")).toHaveLength(1);
  });

  test("imprévu : titre, raison et issue", async () => {
    const w = await setup(JournalView, [
      {
        kind: "imprevu",
        id: "imprevu-2026-11-24-renfo",
        date: "2026-11-24",
        seance: "renfo",
        reason: "fatigue",
        choice: "moved",
        to: "2026-11-26",
      },
    ]);
    expect(w.get("[data-testid=entry]").text()).toContain(
      "24/11 · renfo — Imprévu · Fatigue · décalée à jeudi",
    );
  });

  test("Copier en lignes : une ligne par séance, pas les activités", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const w = await setup(JournalView, [seance("s1", "2026-11-24"), activity]);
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
    const w = await setup(DataView, [seance("s1", "2026-11-24")]);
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
    const w = await setup(DataView, [seance("s1", "2026-11-24")]);
    expect(w.get("[data-testid=export-fact]").text()).toContain("jamais exporté");
    await w.get("[data-testid=export]").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=export-fact]").text()).toContain("dernier export le 26/11");
  });

  test("un seul bouton principal : l'import", async () => {
    const w = await setup(DataView, []);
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
    const w = await setup(DataView, [seance("s1", "2026-11-24")]);
    await w.get("[data-testid=export]").trigger("click");
    await flushPromises();
    expect(name).toBe("journal-2026-11-26.json");
    expect(w.find("[role=alert]").exists()).toBe(false);
    expect(w.find("[data-testid=exported]").exists()).toBe(true);
    Reflect.deleteProperty(navigator, "canShare");
    Reflect.deleteProperty(navigator, "share");
  });
});
