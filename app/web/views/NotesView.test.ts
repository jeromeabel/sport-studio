// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { JournalEntry } from "../../domain/journal";
import { bundleFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import NotesView from "./NotesView.vue";

const TODAY = "2026-12-02";
const activity = (id: string, date: string, note: string): JournalEntry => ({
  kind: "activity",
  id,
  date,
  label: "Marche",
  note,
});

let w: VueWrapper;
async function open(journal: JournalEntry[] = []) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => TODAY;
  await db.bundle.put({
    id: "current",
    bundle: bundleFixture,
    importedAt: "2026-11-01T08:00:00.000Z",
  });
  if (journal.length) await db.journal.bulkPut(journal);
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push("/suivi/notes");
  w = mount(NotesView, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return router;
}
const rows = () =>
  w.findAll("[data-testid=note-row]").map((r) =>
    r
      .findAll("span")
      .map((x) => x.text())
      .join(" | "),
  );
const q = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
async function saveNote(text: string) {
  const t = q<HTMLTextAreaElement>("[data-testid=note-sheet] textarea");
  t.value = text;
  t.dispatchEvent(new Event("input"));
  await flushPromises();
  [...document.querySelectorAll<HTMLButtonElement>("[data-testid=note-sheet] button")]
    .find((b) => b.textContent?.trim() === "Enregistrer")!
    .click();
  for (let i = 0; i < 50; i++) await new Promise((r) => setTimeout(r, 5));
  await flushPromises();
}

beforeEach(() => {
  setActivePinia(createPinia());
  document.body.innerHTML = "";
});
afterEach(() => w.unmount());

describe("NotesView", () => {
  test("titre, phrase simple quand il n'y a aucune note", async () => {
    await open();
    expect(w.get("h1").text()).toBe("Mes notes");
    expect(w.get("[data-testid=notes-empty]").text()).toBe("Aucune note pour l'instant.");
  });

  test("cartes « date · sujet » puis texte, la plus récente en tête", async () => {
    await open([activity("a", "2026-11-20", "Ancienne"), activity("b", "2026-11-25", "Récente")]);
    expect(rows()).toEqual(["mer. 25 nov. · Marche | Récente", "ven. 20 nov. · Marche | Ancienne"]);
  });

  test("écrire la note du jour l'ajoute en tête, la vider la retire", async () => {
    await open([activity("a", "2026-11-20", "Ancienne")]);
    await w.get("[data-testid=note-today]").trigger("click");
    await flushPromises();
    await saveNote("Bien dormi");
    expect(rows()).toEqual([
      "mer. 2 déc. · Note du jour | Bien dormi",
      "ven. 20 nov. · Marche | Ancienne",
    ]);
    await w.get("[data-testid=note-today]").trigger("click");
    await flushPromises();
    expect(q<HTMLTextAreaElement>("[data-testid=note-sheet] textarea").value).toBe("Bien dormi");
    await saveNote("");
    expect(rows()).toEqual(["ven. 20 nov. · Marche | Ancienne"]);
  });

  test("toucher une carte ouvre la page du jour, aujourd'hui ramène à l'accueil", async () => {
    const router = await open([
      activity("a", "2026-11-20", "Ancienne"),
      activity("b", TODAY, "Là"),
    ]);
    await w.findAll("[data-testid=note-row]")[1]!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/jour/2026-11-20");
    await router.push("/suivi/notes");
    await w.findAll("[data-testid=note-row]")[0]!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("home");
  });
});
