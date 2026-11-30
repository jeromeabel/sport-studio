// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { JournalEntry } from "../../domain/journal";
import { bundleFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import EntryView from "./EntryView.vue";

const TODAY = "2026-12-02";
const DATE = "2026-11-30";

const entry: JournalEntry = {
  kind: "seance",
  id: "s-1",
  date: DATE,
  startedAt: `${DATE}T10:00:00.000Z`,
  seance: "renfo",
  durationSec: 2400,
  pain: 2,
  note: "",
  steps: [
    {
      id: "pompes",
      label: "Pompes",
      state: "done",
      planned: { sets: 3, reps: 10 },
      done: { sets: 3, reps: 10 },
    },
    { id: "planche", label: "Planche", state: "skipped", planned: { hold: 40 } },
    {
      id: "fentes",
      label: "Fentes",
      state: "done",
      planned: { reps: 8 },
      done: { reps: 8 },
      pain: 3,
      note: "lent",
    },
  ],
} as JournalEntry;

async function mountEntry(id: string, journal: JournalEntry[] = [entry]) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => TODAY;
  await db.bundle.put({
    id: "current",
    bundle: bundleFixture,
    importedAt: "2026-11-01T08:00:00.000Z",
  });
  if (journal.length) await db.journal.bulkPut(journal);
  setActivePinia(createPinia());
  const store = useAppStore();
  await store.load();
  const router = makeRouter(createMemoryHistory());
  await router.push({ name: "entry", params: { date: DATE, id } });
  await router.isReady();
  const w = mount(EntryView, { global: { plugins: [router] } });
  await flushPromises();
  return { w, store, router };
}

const link = (w: VueWrapper, label: string) =>
  w.findAll("a, button").find((b) => b.text().replace(/\s+/g, " ").trim() === label);

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("EntryView", () => {
  test("montre durée, douleur, comptes, note et les étapes", async () => {
    const { w } = await mountEntry("s-1");
    expect(w.get("h1").text()).not.toBe("");
    const summary = w.get("[data-testid=summary]").text().replace(/\s+/g, " ");
    expect(summary).toContain("40 min");
    expect(summary).toContain("douleur 2/10");
    expect(summary).toContain("2 faites");
    expect(summary).toContain("1 passée");
    const steps = w.findAll("[data-testid=step]").map((s) => s.text());
    expect(steps).toHaveLength(3);
    expect(steps[0]).toContain("Pompes");
  });

  test("étape passée sans raison : « passée », pas « autre »", async () => {
    const { w } = await mountEntry("s-1");
    const planche = w.findAll("[data-testid=step]")[1]!.text();
    expect(planche).toContain("passée");
    expect(planche).not.toContain("autre");
  });

  test("note et douleur d'étape sous la ligne, en texte discret", async () => {
    const { w } = await mountEntry("s-1");
    const steps = w.findAll("[data-testid=step]");
    const detail = steps[2]!.get("[data-testid=step-detail]");
    expect(detail.text()).toBe("douleur 3/10 · lent");
    expect(detail.classes()).toContain("text-muted-foreground");
    expect(steps[0]!.find("[data-testid=step-detail]").exists()).toBe(false);
  });

  test("Ajouter une note met à jour l'entrée", async () => {
    const { w, store } = await mountEntry("s-1");
    await link(w, "Ajouter une note")!.trigger("click");
    await flushPromises();
    const area = document.body.querySelector("textarea") as HTMLTextAreaElement;
    area.value = "Bien";
    area.dispatchEvent(new Event("input"));
    await flushPromises();
    const save = [...document.body.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Enregistrer",
    );
    save!.click();
    await vi.waitFor(() => {
      const e = store.journal.find((x) => x.id === "s-1");
      expect(e?.kind === "seance" && e.note).toBe("Bien");
    });
    expect(store.journal.find((x) => x.id === "s-1")).toMatchObject({ pain: 2 });
  });

  test("entrée introuvable : message, ‹ Retour vers le jour et lien Calendrier", async () => {
    const { w } = await mountEntry("nope");
    expect(w.text()).toContain("Entrée introuvable.");
    expect(w.get("[data-testid=back]").attributes("href")).toBe(`/jour/${DATE}`);
    expect(link(w, "Calendrier")!.attributes("href")).toBe("/calendrier");
  });

  test("entrée sans étape : pas de « 0 faite »", async () => {
    const empty = { ...entry, id: "s-0", steps: [] } as JournalEntry;
    const { w } = await mountEntry("s-0", [empty]);
    const summary = w.get("[data-testid=summary]").text().replace(/\s+/g, " ").trim();
    expect(summary).not.toContain("faite");
    expect(summary).toBe("40 min · douleur 2/10");
  });

  test("‹ retour vers /jour/:date", async () => {
    const { w } = await mountEntry("s-1");
    expect(w.get("[data-testid=back]").attributes("href")).toBe(`/jour/${DATE}`);
  });
});
