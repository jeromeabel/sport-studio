// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import type { JournalEntry } from "../../domain/journal";
import { releveEntry, type Repere } from "../../domain/reperes";
import { bundleFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import { useCelebrationStore } from "../stores/celebration";
import CelebrationOverlay from "@/components/CelebrationOverlay.vue";
import HomeView from "./HomeView.vue";
import ReperesView from "./ReperesView.vue";

const TODAY = "2026-12-02";
const pompes: Repere = {
  slug: "pompes",
  kind: "nombre",
  label: "Pompes",
  how: ["Après un échauffement."],
  paliers: [5, 10, 15],
  decides: "En hausse : variante plus dure.",
  every: 1,
  order: 1,
};
const lacets: Repere = {
  slug: "lacets",
  kind: "palier",
  label: "Lacets",
  how: [],
  paliers: ["Assis", "Debout"],
  every: 1,
  order: 2,
};
const enPause: Repere = { ...pompes, slug: "saut", label: "Saut", order: 3, status: "paused" };
const bundle: Bundle = { ...bundleFixture, reperes: [pompes, lacets, enPause] };
const releve = (repere: Repere, date: string, value: number): JournalEntry =>
  releveEntry({ repere, date, value, now: `${date}T08:00:00.000Z` });

let w: VueWrapper;
async function open(
  component: typeof ReperesView | typeof HomeView | typeof CelebrationOverlay,
  journal: JournalEntry[] = [],
) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => TODAY;
  await db.bundle.put({ id: "current", bundle, importedAt: "2026-11-01T08:00:00.000Z" });
  if (journal.length) await db.journal.bulkPut(journal);
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push("/reperes");
  w = mount(component, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
}
const q = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const click = async (text: string, inside = "body") => {
  const b = [...document.querySelectorAll<HTMLButtonElement>(`${inside} button`)].find(
    (x) => x.textContent?.trim() === text,
  )!;
  b.click();
  await flushPromises();
};
/** L'écriture en base passe par IndexedDB : on attend l'entrée. */
const written = async () => {
  for (let i = 0; i < 50 && useAppStore().journal.length === 0; i++)
    await new Promise((r) => setTimeout(r, 5));
  await flushPromises();
};

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => w.unmount());

describe("Mes repères", () => {
  test("un test cette semaine, les autres, puis ceux en pause sans « Noter »", async () => {
    await open(ReperesView);
    const group = (k: string) => w.get(`[data-testid="reperes-${k}"]`).text();
    expect(group("week")).toContain("Pompes");
    expect(group("all")).toContain("Lacets");
    expect(group("paused")).toContain("Saut");
    expect(group("paused")).not.toContain("Noter");
  });

  test("noter : relevé écrit, palier franchi → fête", async () => {
    await open(ReperesView);
    await click("Noter", '[data-testid="repere-pompes"]');
    const input = q<HTMLInputElement>('[data-testid="releve-value"]');
    input.value = "11";
    input.dispatchEvent(new Event("input"));
    await flushPromises();
    await click("Noter", '[data-testid="releve-sheet"]');
    await written();
    expect(useAppStore().journal).toMatchObject([
      { kind: "releve", repere: "pompes", date: TODAY, value: 11, text: "11 fois" },
    ]);
    expect(useCelebrationStore().entryId).toBe(`releve-${TODAY}-pompes`);
    expect(w.get('[data-testid="repere-pompes"]').text()).toContain("Prochain palier : 15 fois");
    expect(w.get('[data-testid="repere-decides"]').text()).toBe(
      "Ce que ça change : En hausse : variante plus dure.",
    );
  });

  test("moins que la dernière fois : palier gardé, pas de fête, rien de signalé", async () => {
    await open(ReperesView, [releve(pompes, "2026-11-25", 12), releve(pompes, TODAY, 6)]);
    const card = w.get('[data-testid="repere-pompes"]');
    expect(card.get('[role="img"]').attributes("aria-label")).toBe("2 paliers atteints sur 3");
    expect(card.text()).toContain("Corriger");
    expect(useCelebrationStore().entryId).toBeNull();
  });

  test("ce que le test décide : seulement le jour du relevé", async () => {
    await open(ReperesView, [releve(pompes, "2026-11-25", 12)]);
    expect(w.find('[data-testid="repere-decides"]').exists()).toBe(false);
  });

  test("paliers en lettres : un choix", async () => {
    await open(ReperesView);
    await click("Noter", '[data-testid="repere-lacets"]');
    const radios = document.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(radios).toHaveLength(3);
    radios[0]!.click();
    await flushPromises();
    await click("Noter", '[data-testid="releve-sheet"]');
    await written();
    expect(useAppStore().journal).toMatchObject([{ value: 0, text: "Pas encore" }]);
    expect(useCelebrationStore().entryId).toBeNull();
  });
});

describe("accueil", () => {
  test("une seule rangée, qui s'efface une fois le test fait", async () => {
    await open(HomeView);
    expect(w.get('[data-testid="weekly-test"]').text()).toContain("Pompes");
    w.unmount();
    setActivePinia(createPinia());
    await open(HomeView, [releve(pompes, TODAY, 6)]);
    expect(w.find('[data-testid="weekly-test"]').exists()).toBe(false);
  });

  test("les autres repères restent à un tap, test de la semaine fait ou non", async () => {
    await open(HomeView);
    const link = w.get('[data-testid="other-repere"]');
    expect(link.text()).toBe("Noter un autre repère");
    expect(link.attributes("href")).toContain("/reperes");
    w.unmount();
    setActivePinia(createPinia());
    await open(HomeView, [releve(pompes, TODAY, 6)]);
    expect(w.get('[data-testid="other-repere"]').text()).toBe("Noter un repère");
  });
});

describe("fête", () => {
  test("« Ajouter une note » : la feuille est montée après la fête, donc au-dessus", async () => {
    const e = releve(pompes, TODAY, 12);
    await open(CelebrationOverlay, [e]);
    useCelebrationStore().show(e.id);
    await flushPromises();
    await click("Ajouter une note", '[data-testid="celebration"]');
    const order = q('[data-testid="celebration"]').compareDocumentPosition(
      q('[data-testid="note-sheet"]'),
    );
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
