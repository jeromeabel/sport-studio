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
const reponse = (entry: string, note: string, text: string) => ({
  date: "2026-12-01",
  entry,
  note,
  text,
});
async function open(
  journal: JournalEntry[] = [],
  reponses: ReturnType<typeof reponse>[] = [],
  path = "/suivi/notes",
) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => TODAY;
  await db.bundle.put({
    id: "current",
    bundle: { ...bundleFixture, reponses },
    importedAt: "2026-11-01T08:00:00.000Z",
  });
  if (journal.length) await db.journal.bulkPut(journal);
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push(path);
  w = mount(NotesView, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return router;
}
/** Une ligne par jour : « date | aperçu » repliée, « date : notes » dépliée. */
const days = () =>
  w.findAll("[data-testid=note-day]").map((d) => {
    const title = d.get("h2 span span").text();
    const preview = d.find("[data-testid=note-preview]");
    if (preview.exists()) return `${title} | ${preview.text()}`;
    return `${title} : ${d
      .findAll("[data-testid=note-row]")
      .map((n) =>
        n
          .findAll("p")
          .map((x) => x.text())
          .join(" / "),
      )
      .join(" ; ")}`;
  });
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
    expect(w.get("h1").text()).toBe("Notes");
    expect(w.get("[data-testid=notes-empty]").text()).toBe("Aucune note pour l'instant.");
  });

  test("une carte par jour : la plus récente dépliée, les autres en aperçu", async () => {
    await open([
      activity("a", "2026-11-20", "Ancienne"),
      activity("b", "2026-11-25", "Récente"),
      activity("c", "2026-11-25", "Bis"),
    ]);
    expect(days()).toEqual([
      "Mercredi 25 nov. : Marche / Récente ; Marche / Bis",
      "Vendredi 20 nov. | Marche : Ancienne",
    ]);
    const toggles = w.findAll("[data-testid=note-day-toggle]");
    expect(toggles.map((t) => t.attributes("aria-expanded"))).toEqual(["true", "false"]);
    await toggles[0]!.trigger("click");
    await toggles[1]!.trigger("click");
    expect(days()[0]).toMatch(/\| Marche : Récente\s*\+ 1$/);
    expect(days()[1]).toBe("Vendredi 20 nov. : Marche / Ancienne");
  });

  test("« + » écrit la note du jour, la vider la retire", async () => {
    await open([activity("a", "2026-11-20", "Ancienne")]);
    expect(w.get("[data-testid=note-today]").attributes("aria-label")).toBe(
      "Noter pour aujourd'hui",
    );
    await w.get("[data-testid=note-today]").trigger("click");
    await flushPromises();
    await saveNote("Bien dormi");
    expect(days()).toEqual([
      "Mercredi 2 déc. : Bien dormi",
      "Vendredi 20 nov. | Marche : Ancienne",
    ]);
    await w.get("[data-testid=note-today]").trigger("click");
    await flushPromises();
    expect(q<HTMLTextAreaElement>("[data-testid=note-sheet] textarea").value).toBe("Bien dormi");
    await saveNote("");
    expect(days()).toEqual(["Vendredi 20 nov. : Marche / Ancienne"]);
  });

  test("« Voir ce jour » mène à la page du jour, aujourd'hui à l'accueil", async () => {
    await open([activity("a", "2026-11-20", "Ancienne"), activity("b", TODAY, "Là")]);
    await w.findAll("[data-testid=note-day-toggle]")[1]!.trigger("click");
    expect(w.findAll("[data-testid=note-open-day]").map((l) => l.attributes("href"))).toEqual([
      "/",
      "/jour/2026-11-20",
    ]);
  });

  describe("réponses du coach", () => {
    const journal = [
      activity("a", "2026-11-20", "Ancienne"),
      activity("b", "2026-11-25", "Milieu"),
      activity("c", "2026-11-28", "Récente"),
    ];

    test("aucune réponse : pas de filtre ni de pastille", async () => {
      await open(journal);
      expect(w.find("[role=group]").exists()).toBe(false);
      expect(w.find("[data-testid=coach-badge]").exists()).toBe(false);
    });

    test("pastille sur la carte repliée, bulle une fois dépliée", async () => {
      await open(journal, [reponse("a", "Avant", "Bravo.")]);
      const day = w.findAll("[data-testid=note-day]")[2]!;
      expect(day.get("[data-testid=note-day-toggle]").text()).toContain("Le coach a répondu");
      expect(day.find("[data-testid=coach-reponse]").exists()).toBe(false);
      await day.get("[data-testid=note-day-toggle]").trigger("click");
      const bubble = day.get("[data-testid=coach-reponse]").text();
      expect(bubble).toContain("Avant ta modification");
      expect(bubble).toContain("Bravo.");
    });

    test("« Réponses du coach » ne garde que les notes répondues", async () => {
      await open(journal, [reponse("a", "Ancienne", "Oui."), reponse("b", "Milieu", "Non.")]);
      await w.get("[data-testid=filter-coach]").trigger("click");
      expect(days()).toHaveLength(2);
      expect(days()[0]).toContain("Mercredi 25 nov. : Marche / Milieu");
      await w.get("[data-testid=filter-toutes]").trigger("click");
      expect(days()).toHaveLength(3);
    });

    test("?jour= : c'est ce jour qui est déplié", async () => {
      await open(journal, [reponse("a", "Ancienne", "Oui.")], "/suivi/notes?jour=2026-11-20");
      expect(
        w.findAll("[data-testid=note-day-toggle]").map((t) => t.attributes("aria-expanded")),
      ).toEqual(["false", "false", "true"]);
    });
  });
});
