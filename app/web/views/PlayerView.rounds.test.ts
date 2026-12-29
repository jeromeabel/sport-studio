// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import { bundleFixture } from "../../test/fixtures/bundle";
import { seedSession } from "../../test/session";
import App from "../App.vue";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps } from "../stores/app";

const bundle: Bundle = {
  ...bundleFixture,
  programme: null,
  seances: [
    {
      slug: "s",
      title: "Essai",
      phases: [
        {
          title: "Corps",
          rounds: { count: 2, between: 15, rest: 60 },
          steps: [
            { id: "jab", label: "Jab", dose: { duration: 30 } },
            { id: "garde", label: "Garde", dose: { duration: 20 }, status: "caution" },
          ],
        },
      ],
    },
  ],
};

let w: VueWrapper;
async function mountPlayer() {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.checkMs = 0;
  appDeps.today = () => "2026-11-23";
  await db.bundle.put({ id: "current", bundle, importedAt: "2026-11-01T08:00:00.000Z" });
  await seedSession(db, { bundle, seance: "s", day: "lun", date: "2026-11-23" });
  const router = makeRouter(createMemoryHistory());
  void router.push("/seance/s/go");
  await router.isReady();
  w = mount(App, { global: { plugins: [router, createPinia()] }, attachTo: document.body });
  await vi.waitFor(() => expect(w.find("[data-testid=where]").exists()).toBe(true));
  await flushPromises();
}
const text = (id: string) => w.get(`[data-testid=${id}]`).text();
const states = () => w.findAll("[data-testid=round-item]").map((x) => x.attributes("data-state"));
async function tap(id: string) {
  await w.get(`[data-testid=${id}]`).trigger("click");
  await flushPromises();
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  w.unmount();
  document.body.innerHTML = "";
});

describe("séance en tours, liste", () => {
  test("le tour, ses exercices et le temps qui reste", async () => {
    await mountPlayer();
    expect(text("where")).toBe("Tour 1 sur 2");
    expect(text("rounds-left")).toMatch(/^reste \d+ min$/);
    expect(states()).toEqual(["now", "todo"]);
    expect(text("primary")).toBe("Démarrer");
    expect(w.find("[data-testid=caution]").exists()).toBe(false);
  });

  test("pause entre deux exercices : même écran, prudence visible ; « Suiv. » commence l'exercice", async () => {
    await mountPlayer();
    await tap("action-skip");
    expect(states()).toEqual(["done", "now"]);
    expect(text("label")).toBe("Repos");
    expect(text("primary")).toBe("Pause");
    expect(w.find("[data-testid=rest]").exists()).toBe(false);
    expect(w.find("[data-testid=caution]").exists()).toBe(true);
    await tap("action-skip");
    expect(text("label")).toBe("");
    expect(states()).toEqual(["done", "now"]);
    expect(w.find("[data-testid=round-ring]").exists()).toBe(true);
  });

  test("en pause pendant le repos, « Suiv. » repart sur l'exercice", async () => {
    await mountPlayer();
    await tap("action-skip");
    await tap("primary");
    expect(text("label")).toBe("En pause");
    await tap("action-skip");
    expect(text("primary")).toBe("Pause");
    expect(states()).toEqual(["done", "now"]);
  });

  test("menu : « Ajouter un tour » allonge la phase, le minuteur repart où il en était", async () => {
    await mountPlayer();
    await tap("action-skip");
    const before = text("timer");
    await w.get("[aria-label='Menu de la séance']").trigger("click");
    const row = () => document.querySelector<HTMLElement>("[data-testid=menu-round]");
    await vi.waitFor(() => expect(row()).not.toBeNull());
    row()!.click();
    await flushPromises();
    expect(text("where")).toBe("Tour 1 sur 3");
    expect(states()).toEqual(["done", "now"]);
    await vi.waitFor(() => expect(text("label")).toBe("Repos")); // relancé, pas en pause
    expect(text("timer")).toBe(before);
  });

  test("deuxième tour : la liste repart", async () => {
    await mountPlayer();
    await tap("action-skip");
    await tap("action-skip");
    await tap("action-skip");
    expect(text("where")).toBe("Tour 2 sur 2");
    expect(states()).toEqual(["now", "todo"]);
  });
});

describe("séance en tours, grande image", () => {
  beforeEach(() => localStorage.setItem("affichage-tours", "image"));

  test("l'exercice en grand, le tour en tête, la suite annoncée", async () => {
    await mountPlayer();
    expect(w.find("[data-testid=round-list]").exists()).toBe(false);
    expect(text("where")).toBe("Tour 1 sur 2 · 1 / 2");
    expect(text("next-in-round")).toContain("ensuite Garde");
    expect(w.findAll("[data-testid=track] li")).toHaveLength(2);
  });

  test("repos : l'écran de repos, avec l'exercice qui vient", async () => {
    await mountPlayer();
    await tap("action-skip");
    expect(w.find("[data-testid=rest]").exists()).toBe(true);
    expect(text("name")).toBe("Garde");
    expect(text("upcoming-dose")).not.toBe("");
    expect(w.find("[data-testid=caution]").exists()).toBe(true);
  });
});
