// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import { bundleFixture } from "../../test/fixtures/bundle";
import App from "../App.vue";
import { makeDb, type SportDb } from "../db";
import { makeRouter } from "../router";
import { appDeps } from "../stores/app";
import { seedSession } from "../../test/session";

const SEC = 1000;
const FAKED: NonNullable<Parameters<typeof vi.useFakeTimers>[0]>["toFake"] = [
  "setTimeout",
  "clearTimeout",
  "setInterval",
  "clearInterval",
  "Date",
];

/** Un tenu (2 séries, repos) puis des répétitions avec avertissement. */
const bundle: Bundle = {
  ...bundleFixture,
  programme: null,
  exos: [
    ...bundleFixture.exos,
    {
      slug: "planche",
      name: "Planche",
      type: "renfo",
      zones: [],
      equipment: [],
      cues: ["Dos plat", "Regard au sol", "Respirer", "Quatrième"],
      postures: [],
    },
  ],
  seances: [
    {
      slug: "s",
      title: "Essai",
      phases: [
        {
          title: "Corps",
          steps: [
            {
              id: "gainage",
              slug: "planche",
              label: "Gainage",
              dose: { sets: 2, hold: 20, rest: 30 },
            },
            {
              id: "squats",
              label: "Squats",
              dose: { sets: 2, reps: [8, 12], rest: 60 },
              status: "caution",
            },
          ],
        },
      ],
    },
  ],
};

let db: SportDb;
let w: VueWrapper;

async function mountPlayer() {
  db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => "2026-11-23";
  await db.bundle.put({ id: "current", bundle, importedAt: "2026-11-01T08:00:00.000Z" });
  await seedSession(db, { bundle, seance: "s", day: "lun", date: "2026-11-23" });
  const router = makeRouter(createMemoryHistory());
  void router.push("/seance/s/go");
  await router.isReady();
  w = mount(App, { global: { plugins: [router, createPinia()] }, attachTo: document.body });
  await vi.waitFor(() => expect(w.find("[data-testid=where]").exists()).toBe(true));
  await flushPromises();
  return { router };
}

const primaries = () => w.findAll("[data-size=primary-action]");
const primary = () => w.get("[data-testid=primary]");
/** La boucle du lecteur tourne toutes les 250 ms : un pas de plus pour franchir la fin. */
async function advance(ms: number) {
  await vi.advanceTimersByTimeAsync(ms + 250);
  await flushPromises();
}

/** Invariants de l'écran, quel que soit le segment. */
function checkLayout() {
  expect(primaries()).toHaveLength(1);
  expect(w.text()).not.toContain("Terminer");
  expect(w.text()).not.toMatch(/continuer/i);
  expect(w.find("nav").exists()).toBe(false);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: FAKED, now: new Date("2026-11-23T10:00:00") });
});
afterEach(() => {
  w?.unmount();
  vi.useRealTimers();
});

describe("PlayerView : disposition", () => {
  test("une seule action principale à chaque segment, pas de Terminer hors menu, Ensuite pendant le repos", async () => {
    await mountPlayer();
    expect(w.text()).toContain("Corps · étape 1/2");
    expect(primary().text()).toBe("Démarrer");
    expect(w.findAll("[data-testid=cues] li")).toHaveLength(3);
    checkLayout();

    await primary().trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=label]").text()).toBe("PRÊT");
    expect(primary().text()).toBe("Pause");
    checkLayout();

    await advance(5 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("TENIR");
    expect(w.get("[data-testid=timer]").text()).toBe("20");
    expect(w.get("[data-testid=set]").text()).toBe("série 1/2");
    checkLayout();

    await advance(20 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("REPOS");
    expect(w.get("[data-testid=timer]").text()).toBe("30");
    expect(w.text()).toContain("Ensuite : série 2/2");
    expect(w.findAll("button").some((b) => b.text() === "Passer le repos")).toBe(true);
    checkLayout();

    await primary().trigger("click"); // Pause
    await flushPromises();
    expect(w.get("[data-testid=label]").text()).toBe("EN PAUSE");
    expect(w.get("[data-testid=timer]").classes()).toContain("opacity-40");
    expect(primary().text()).toBe("Reprendre");
    checkLayout();
  });

  test("répétitions : nombre géant, intervalle, avertissement permanent", async () => {
    await mountPlayer();
    await w
      .findAll("button")
      .find((b) => b.text() === "Passer")!
      .trigger("click");
    await flushPromises();
    const time = [...document.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Pas le temps",
    );
    time!.click();
    await flushPromises();
    expect(w.text()).toContain("Squats");
    expect(w.get("[data-testid=caution]").text()).toContain("Passer à la moindre douleur");
    expect(w.get("[data-testid=reps]").text()).toBe("8");
    expect(w.text()).toContain("RÉPÉTITIONS");
    expect(w.text()).toContain("8–12");
    expect(primary().text()).toBe("Série faite");
    checkLayout();

    await primary().trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=label]").text()).toBe("REPOS");
    expect(w.text()).toContain("Ensuite : série 2/2");
    // « Annuler » remplace la rangée secondaire pendant 5 s.
    expect(w.find("[data-testid=undo]").exists()).toBe(true);
    expect(w.findAll("button").some((b) => b.text() === "Passer")).toBe(false);
    expect(w.find("[data-testid=caution]").exists()).toBe(true);
    checkLayout();
    await advance(5 * 1000);
    expect(w.find("[data-testid=undo]").exists()).toBe(false);
    expect(w.findAll("button").some((b) => b.text() === "Passer")).toBe(true);
  });

  test("« Passer » porte la raison jusqu'au domaine", async () => {
    await mountPlayer();
    await w
      .findAll("button")
      .find((b) => b.text() === "Passer")!
      .trigger("click");
    await flushPromises();
    const pain = [...document.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "Douleur",
    );
    pain!.click();
    await flushPromises();
    (document.querySelector("[data-testid=pain-5]") as HTMLButtonElement).click();
    await flushPromises();
    await vi.waitFor(async () =>
      expect((await db.session.get("current"))?.state.skipped[0]).toEqual({
        reason: "pain",
        pain: 5,
      }),
    );
  });

  test("Terminer est dans le menu, avec confirmation", async () => {
    await mountPlayer();
    await w.get("[aria-label='Menu de la séance']").trigger("click");
    await flushPromises();
    const byText = (t: string) =>
      [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === t);
    byText("Terminer la séance")!.click();
    await flushPromises();
    expect(document.body.textContent).toContain("Les étapes restantes seront notées passées.");
    (document.querySelector("[data-testid=confirm-finish]") as HTMLButtonElement).click();
    await flushPromises();
    await vi.waitFor(async () =>
      expect((await db.session.get("current"))?.state.finished).toBe(true),
    );
    expect(w.text()).toContain("Séance terminée");
  });

  test("menu et « Passer » : pause à l'ouverture, relance à la fermeture seulement si ça tournait", async () => {
    await mountPlayer();
    const byText = (t: string) =>
      [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === t)!;
    const pausedAt = async () => (await db.session.get("current"))!.state.pausedAt;
    const openMenu = () => w.get("[aria-label='Menu de la séance']").trigger("click");
    const openSkip = () =>
      w
        .findAll("button")
        .find((b) => b.text() === "Passer")!
        .trigger("click");

    await primary().trigger("click"); // Démarrer
    await advance(5 * SEC); // tenu de 20 s en cours, « Annuler » expiré : « Passer » revient
    expect(w.get("[data-testid=label]").text()).toBe("TENIR");
    for (const [open, close] of [
      [openMenu, "Fermer"],
      [openSkip, "Annuler"],
    ] as const) {
      await open();
      await flushPromises();
      expect(await pausedAt()).not.toBeNull();
      byText(close).click();
      await vi.waitFor(async () => expect(await pausedAt()).toBeNull());
    }

    await primary().trigger("click"); // Pause
    await flushPromises();
    for (const [open, close] of [
      [openMenu, "Fermer"],
      [openSkip, "Annuler"],
    ] as const) {
      await open();
      await flushPromises();
      byText(close).click();
      await flushPromises();
      await advance(0);
      expect(await pausedAt()).not.toBeNull();
      expect(primary().text()).toBe("Reprendre");
    }
  });
});
