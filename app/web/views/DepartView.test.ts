// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import type { JournalEntry, ReleveEntry } from "../../domain/journal";
import { releveEntry, type Repere } from "../../domain/reperes";
import { bundleFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import DepartView from "./DepartView.vue";

const TODAY = "2026-12-02";
const base = { how: ["Une consigne."], every: 1, depart: true as const };
const version: Repere = {
  ...base,
  slug: "demo-version",
  kind: "palier",
  label: "Version",
  question: "Quelle version fais-tu ?",
  order: 1,
  part: "force",
  paliers: ["Facile", "Moyenne", "Dure"],
  images: ["a.png", "b.png", "c.png"],
  amount: "fois",
  debut: 2,
};
const sans: Repere = { ...version, slug: "demo-sans", label: "Sans", order: 2, debut: undefined };
const reps: Repere = {
  ...base,
  slug: "demo-reps",
  kind: "nombre",
  label: "Répétitions",
  order: 3,
  part: "geste",
  paliers: [5, 10],
};
const souple: Repere = {
  ...base,
  slug: "demo-souple",
  kind: "temps",
  label: "Souplesse",
  order: 4,
  part: "souplesse",
  paliers: [10, 20],
};

let w: VueWrapper;
async function open(reperes: Repere[], journal: JournalEntry[] = [], withSeance = true) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.checkMs = 0;
  appDeps.today = () => TODAY;
  const echauffe = {
    slug: "demo-echauffe",
    title: "Échauffement",
    depart: true as const,
    phases: [
      { title: "Échauffement", steps: [{ id: "cercles", label: "Cercles", dose: { reps: 5 } }] },
    ],
  };
  const bundle: Bundle = {
    ...bundleFixture,
    reperes,
    seances: withSeance ? [...bundleFixture.seances, echauffe] : bundleFixture.seances,
  };
  await db.bundle.put({ id: "current", bundle, importedAt: "2026-11-01T08:00:00.000Z" });
  if (journal.length) await db.journal.bulkPut(journal);
  const store = useAppStore();
  await store.load();
  const router = makeRouter(createMemoryHistory());
  await router.push("/suivi/depart");
  w = mount(DepartView, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return { store, router };
}
const releves = (store: ReturnType<typeof useAppStore>): ReleveEntry[] =>
  store.journal
    .filter((e): e is ReleveEntry => e.kind === "releve")
    .sort((a, b) => a.repere.localeCompare(b.repere));
const tap = async (testid: string) => {
  const before = w.html();
  await w.get(`[data-testid="${testid}"]`).trigger("click");
  // L'écriture passe par IndexedDB : attendre que l'écran change.
  await vi.waitFor(() => expect(w.html()).not.toBe(before));
};
const rows = () => w.findAll('[data-testid="ladder-row"]');
const done = (r: Repere, extra: Partial<ReleveEntry> = {}): JournalEntry => ({
  ...releveEntry({ repere: r, date: "2026-12-01", value: 1, now: "2026-12-01T08:00:00.000Z" }),
  ...extra,
});

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => w.unmount());

describe("bilan de départ, partie déclarée", () => {
  test("ouvre sur le premier repère manquant, sans consigne ni chrono", async () => {
    await open([version, reps]);
    expect(w.get('[data-testid="name"]').text()).toBe("Quelle version fais-tu ?");
    expect(w.get('[data-testid="declare-hint"]').text()).toBe(
      "De la plus facile à la plus dure. Choisis la dernière que tu fais déjà, sans essayer maintenant.",
    );
    expect(w.get('[data-testid="detail-bar"] h1').text()).toBe("Bilan de départ · 1 / 2");
    expect(w.text()).not.toContain("Une consigne.");
    expect(w.find('[data-testid="chrono-start"]').exists()).toBe(false);
    expect(w.find('[data-testid="back"]').exists()).toBe(true);
  });

  test("`debut` présélectionne la rangée ; sans `debut`, « Valider » est inactif", async () => {
    await open([version]);
    expect(rows()[1]!.attributes("aria-pressed")).toBe("true");
    w.unmount();
    await open([sans]);
    expect(rows().some((r) => r.attributes("aria-pressed") === "true")).toBe(false);
    expect(w.get('[data-testid="primary"]').attributes("disabled")).toBeDefined();
  });

  test("« Valider » attend une version et un combien", async () => {
    await open([version]);
    expect(w.get('[data-testid="primary"]').attributes("disabled")).toBeDefined();
    await w.get('[aria-label="Augmenter : Combien ?"]').trigger("click");
    expect(w.get('[data-testid="primary"]').attributes("disabled")).toBeUndefined();
  });

  test("version et combien : relevé déclaré au jour de l'appareil, écran suivant", async () => {
    const { store } = await open([version, reps]);
    for (let i = 0; i < 15; i++)
      await w.get('[aria-label="Augmenter : Combien ?"]').trigger("click");
    await tap("primary");
    expect(releves(store)).toMatchObject([
      { repere: "demo-version", value: 2, amount: 15, mode: "declare", date: TODAY },
    ]);
    expect(w.get('[data-testid="name"]').text()).toBe("Répétitions");
  });

  test("« Passer » (jamais essayé) et « Je ne sais pas »", async () => {
    const { store } = await open([version, sans, reps]);
    await tap("never");
    await tap("unknown");
    expect(releves(store)).toMatchObject([
      { repere: "demo-sans", value: 0, mode: "inconnu" },
      { repere: "demo-version", value: 0, mode: "declare" },
    ]);
  });

  test("repère non palier : saisie, mode declare", async () => {
    const { store } = await open([reps]);
    expect(w.get('[data-testid="declare-hint"]').text()).toBe(
      "Ce que tu fais d'habitude, sans essayer maintenant.",
    );
    const input = w.get<HTMLInputElement>('[data-testid="releve-value"]');
    await input.setValue("12");
    await tap("primary");
    expect(releves(store)).toMatchObject([{ repere: "demo-reps", value: 12, mode: "declare" }]);
  });

  test("reprise : un repère déjà relevé n'est pas reproposé", async () => {
    await open([version, reps], [done(version, { mode: "declare", amount: 10 })]);
    expect(w.get('[data-testid="name"]').text()).toBe("Répétitions");
  });

  test("« Précédent » corrige le relevé du jour (même id, mode gardé)", async () => {
    const { store } = await open([version, reps]);
    for (let i = 0; i < 3; i++)
      await w.get('[aria-label="Augmenter : Combien ?"]').trigger("click");
    await tap("primary");
    await tap("action-back");
    expect(w.get('[data-testid="name"]').text()).toBe("Quelle version fais-tu ?");
    expect(w.find('[aria-label="Combien ? : 3 fois"]').exists()).toBe(true);
    await rows()[2]!.trigger("click");
    await tap("primary");
    const all = releves(store);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ value: 3, amount: 3, mode: "declare" });
  });

  test("tout déclaré : partie 2 si des essais restent", async () => {
    const { router } = await open([version, souple], [done(version, { mode: "declare" })]);
    expect(w.find('[data-testid="essai"]').exists()).toBe(true);
    await w.get('[data-testid="primary"]').trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("player"));
    expect(router.currentRoute.value.params.slug).toBe("demo-echauffe");
    const row = await appDeps.db.session.get("current");
    expect(row?.depart).toBe(true);
    expect(row?.plan.map((p) => p.step.id)).toEqual(["cercles", "depart-demo-souple"]);
  });

  test("sans séance de départ dans le bundle : pas de « Commencer », un message", async () => {
    await open([version, souple], [done(version, { mode: "declare" })], false);
    expect(w.find('[data-testid="essai"]').exists()).toBe(true);
    expect(w.find('[data-testid="primary"]').exists()).toBe(false);
    expect(w.get('[data-testid="essai-absent"]').text()).toContain("pas encore sur ce téléphone");
  });

  test("session de départ encore ouverte : reprise, pas de nouveau plan", async () => {
    const { router } = await open([version, souple], [done(version, { mode: "declare" })]);
    await w.get('[data-testid="primary"]').trigger("click");
    await flushPromises();
    await router.push("/suivi/depart");
    await w.get('[data-testid="primary"]').trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("player"));
    expect(await appDeps.db.session.count()).toBe(1);
  });

  test("tout relevé : fin, export, tests passés", async () => {
    await open(
      [version, souple],
      [done(version, { mode: "declare" }), done(souple, { value: 0, mode: "passe" })],
    );
    expect(w.text()).toContain("Bilan de départ noté");
    expect(w.text()).toContain("Exporter pour le coach");
    expect(w.get('[data-testid="export"]').element.tagName).toBe("BUTTON");
    expect(w.get('[data-testid="passed"]').text()).toBe("1 test passé, à revoir avec le coach");
  });

  test("fin sans test passé : rien de tel", async () => {
    await open([version], [done(version, { mode: "declare" })]);
    expect(w.text()).toContain("Bilan de départ noté");
    expect(w.find('[data-testid="passed"]').exists()).toBe(false);
  });
});
