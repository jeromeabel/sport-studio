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
import { finishedEntry } from "../../domain/settle";
import { SKIP_END_GRACE_MS } from "../composables/useSessionPlayer";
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
      cues: ["Dos : plat", "Regard au sol", "Respirer", "Quatrième"],
      variants: ["Plus facile : sur les genoux"],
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

async function mountPlayer(b: Bundle = bundle, postures: string[] = []) {
  db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.checkMs = 0;
  appDeps.today = () => "2026-11-23";
  await db.bundle.put({ id: "current", bundle: b, importedAt: "2026-11-01T08:00:00.000Z" });
  for (const path of postures)
    await db.postures.put({ path, bytes: new Uint8Array([1]), mime: "image/png" });
  await seedSession(db, { bundle: b, seance: "s", day: "lun", date: "2026-11-23" });
  const router = makeRouter(createMemoryHistory());
  void router.push("/seance/s/go");
  await router.isReady();
  w = mount(App, { global: { plugins: [router, createPinia()] }, attachTo: document.body });
  await vi.waitFor(() => expect(w.find("[data-testid=where]").exists()).toBe(true));
  await flushPromises();
  return { router };
}

/** Le même lecteur, la planche avec une posture stockée (jsdom n'a pas d'URL d'objet : on en pose une). */
const withPosture: Bundle = {
  ...bundle,
  exos: bundle.exos.map((e) =>
    e.slug === "planche"
      ? { ...e, postures: [{ image: "postures/planche.png", label: "Tenue" }] }
      : e,
  ),
};
async function mountWithPosture() {
  vi.stubGlobal(
    "URL",
    Object.assign(URL, { createObjectURL: () => "blob:posture", revokeObjectURL: () => {} }),
  );
  await mountPlayer(withPosture, ["postures/planche.png"]);
  await vi.waitFor(() => expect(w.find("[data-testid=posture] img").exists()).toBe(true));
}

/** Position (« Phase · n / N ») et nom de l'exercice, lus à l'écran. */
const where = () =>
  `${w.get("[data-testid=where]").text()} · ${w.get("[data-testid=name]").text()}`;
const primaries = () => w.findAll("[data-size=primary-action]");
const primary = () => w.get("[data-testid=primary]");
const byLabel = (t: string) => w.findAll("button").find((b) => b.text() === t)!;
const info = () => w.get("[aria-label='Consignes et conseils']");
const menuButton = () => w.get("[aria-label='Menu de la séance']");
/** La fiche ⓘ est plein écran, hors de l'arbre du lecteur. */
const inGuide = (sel: string) => [
  ...document.querySelectorAll<HTMLElement>(`[data-testid=hints] ${sel}`),
];
const texts = (sel: string) => inGuide(sel).map((x) => x.textContent!.trim());
async function closeCues() {
  inGuide("[data-testid=hints-close]")[0]!.click();
  await flushPromises();
}
/** États des pilules, dans l'ordre. */
const pills = () =>
  w.findAll("[data-testid=set-track] [data-state]").map((x) => x.attributes("data-state"));
async function openCues() {
  await info().trigger("click");
  await flushPromises();
}
/** « Suiv. » passe l'exercice : un tap, sans raison. */
async function skipFirst() {
  await w.get("[data-testid=action-skip]").trigger("click");
  await flushPromises();
}
/** La boucle du lecteur tourne toutes les 250 ms : un pas de plus pour franchir la fin. */
async function advance(ms: number) {
  await vi.advanceTimersByTimeAsync(ms + 250);
  await flushPromises();
}

/** Invariants de l'écran, quel que soit le segment. */
function checkLayout() {
  expect(primaries()).toHaveLength(1);
  expect(w.text()).not.toContain("Terminer");
  // Jamais « continuer », nulle part dans le lecteur (garde-fou : pas de « continuer malgré la douleur »).
  expect(w.text()).not.toMatch(/continuer/i);
  expect(w.text()).not.toMatch(/malgré/i);
  expect(w.find("nav").exists()).toBe(false);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: FAKED, now: new Date("2026-11-23T10:00:00") });
});
afterEach(() => {
  w?.unmount();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("PlayerView : disposition", () => {
  test("une seule action principale à chaque segment, pas de Terminer hors menu, « Ensuite » pendant le repos", async () => {
    await mountPlayer();
    expect(where()).toBe("Corps · 1 / 2 · Gainage");
    expect(primary().text()).toBe("Démarrer");
    await openCues();
    expect(inGuide("[data-testid=cue]")).toHaveLength(3); // sans mot : « Comment faire »
    expect(texts("dt")).toEqual(["Dos"]);
    expect(texts("[data-testid=variants] p")).toEqual(["Plus facile : sur les genoux"]);
    await closeCues();
    expect(inGuide("")).toHaveLength(0);
    checkLayout();

    await primary().trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=label]").text()).toBe("Prêt");
    expect(primary().text()).toBe("Pause");
    checkLayout();

    await advance(5 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("Tenir");
    expect(w.get("[data-testid=timer]").text()).toBe("20");
    expect(pills()).toEqual(["now", "todo"]);
    expect(w.get("[data-testid=passage]").text()).toBe(""); // les pilules le disent déjà
    checkLayout();

    await advance(20 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("Repos");
    expect(w.get("[data-testid=timer]").text()).toBe("20"); // 30 s, dont 10 pour se placer
    expect(w.get("[data-testid=upcoming]").text()).toContain("Ensuite");
    expect(w.get("[data-testid=upcoming]").text()).toContain("Gainage");
    expect(w.get("[data-testid=next-line]").text()).toBe("Ensuite : série 2 sur 2");
    expect(pills()).toEqual([]);
    expect(primary().text()).toBe("Passer");
    expect(primary().attributes("aria-label")).toBe("Passer le repos");
    // Même exercice : on sait déjà quoi faire, ni série ni dose (lot 20).
    expect(w.find("[data-testid=upcoming-dose]").exists()).toBe(false);
    // Plus de « Pause » en texte : le rond est la seule action principale (lot 19d).
    expect(w.find("[data-testid=action-pause]").exists()).toBe(false);
    checkLayout();
  });

  test("repos : « +15 s » ajoute 15 s, « −15 s » en retire, « Passer » finit le repos", async () => {
    await mountPlayer();
    await primary().trigger("click"); // Démarrer
    await advance(5 * SEC);
    await advance(20 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("Repos");
    expect(w.get("[data-testid=timer]").text()).toBe("20"); // 30 s, dont 10 pour se placer
    await byLabel("+15 s").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=timer]").text()).toBe("35");
    await advance(25 * SEC);
    expect(w.get("[data-testid=timer]").text()).toBe("10");
    await byLabel("+15 s").trigger("click");
    await byLabel("−15 s").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=timer]").text()).toBe("10");
    await primary().trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=label]").text()).toBe("Prêt");
    expect(w.get("[data-testid=timer]").text()).toBe("10"); // le temps de se replacer
    expect(primary().text()).toBe("Pause");
  });

  test("un seul minuteur : tenue, pause, repos", async () => {
    await mountPlayer();
    await primary().trigger("click"); // Démarrer
    await flushPromises();
    expect(w.findAll("[data-testid=timer]")).toHaveLength(1);
    await primary().trigger("click"); // Pause
    await flushPromises();
    expect(w.findAll("[data-testid=timer]")).toHaveLength(1);
    expect(w.findAll("[data-testid=label]")).toHaveLength(1);
    await primary().trigger("click"); // Reprendre
    await advance(25 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("Repos");
    expect(w.findAll("[data-testid=timer]")).toHaveLength(1);
  });

  test("repos : « Passer » plein passe à la série suivante", async () => {
    await mountPlayer();
    await primary().trigger("click");
    await advance(25 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("Repos");
    await primary().trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=label]").text()).not.toBe("Repos");
    expect(primary().text()).toBe("Pause");
  });

  test("répétitions : nombre géant, intervalle, avertissement permanent", async () => {
    await mountPlayer();
    await skipFirst();
    expect(where()).toBe("Corps · 2 / 2 · Squats");
    expect(w.get("[data-testid=caution]").text()).toContain("Passer à la moindre douleur");
    expect(w.get("[data-testid=reps]").text()).toBe("8");
    expect(w.text()).toContain("répétitions");
    expect(w.text()).toContain("8–12");
    expect(primary().text()).toBe("Série faite");
    checkLayout();

    await primary().trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=label]").text()).toBe("Repos");
    expect(w.find("[data-testid=undo]").exists()).toBe(false);
    expect(w.find("[data-testid=caution]").exists()).toBe(true);
    checkLayout();
  });

  test("cibles ≥ 48 px : ⓘ, ⋮, « Préc. », rond, « Suiv. »", async () => {
    await mountPlayer();
    expect(info().classes()).toContain("size-12");
    expect(menuButton().classes()).toContain("size-12");
    expect(w.get("[data-testid=action-skip]").classes()).toContain("min-h-12");
    expect(w.get("[data-testid=action-back]").classes()).toContain("min-h-12");
    expect(primary().classes()).toContain("size-[72px]");
  });

  test("rangée d'actions : « Préc. » · rond · « Suiv. », sans légende ; au repos « −15 s », « +15 s » et « Passer »", async () => {
    await mountPlayer();
    const labels = () => w.findAll("[data-testid=actions] button").map((b) => b.text());
    expect(labels()).toEqual(["Préc.", "Démarrer", "Suiv."]);
    expect(w.get("[data-testid=action-back]").attributes("disabled")).toBeDefined(); // 1er exercice
    await primary().trigger("click"); // Démarrer
    await flushPromises();
    expect(primary().text()).toBe("Pause");
    expect(w.find("[data-testid=action-pause]").exists()).toBe(false); // un seul « Pause »
    expect(w.find("[data-testid=action-redo]").exists()).toBe(false); // « Refaire » est au menu
    await advance(5 * SEC);
    await advance(20 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("Repos");
    expect(labels()).toEqual(["−15 s", "+15 s", "Passer"]);
    checkLayout();
    await primary().trigger("click"); // Fin du repos : série 2
    await primary().trigger("click"); // Pause
    await flushPromises();
    expect(primary().text()).toBe("Reprendre");
    checkLayout();
  });

  test("« Refaire » : l'exercice repart de sa première série, sans rien passer", async () => {
    await mountPlayer();
    await primary().trigger("click"); // Démarrer
    await advance(5 * SEC);
    await advance(20 * SEC); // série 1 tenue : repos
    await primary().trigger("click"); // Fin du repos : mise en place
    await advance(10 * SEC); // série 2
    expect(pills()).toEqual(["done", "now"]);
    await menuButton().trigger("click");
    await flushPromises();
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid=menu-redo]")).not.toBeNull(),
    );
    document.querySelector<HTMLElement>("[data-testid=menu-redo]")!.click();
    await flushPromises();
    expect(where()).toBe("Corps · 1 / 2 · Gainage");
    expect(primary().text()).toBe("Démarrer");
    expect(pills()).toEqual(["redo", "todo"]); // la série faite reste cochée
    expect(w.get("[data-testid=passage]").text()).toBe("Refait");
    expect((await db.session.get("current"))!.state.skipped.every((x) => x === null)).toBe(true);
  });

  test("« Précédent » : revient à l'exercice précédent", async () => {
    await mountPlayer();
    await skipFirst();
    expect(where()).toBe("Corps · 2 / 2 · Squats");
    await w.get("[data-testid=action-back]").trigger("click");
    await flushPromises();
    expect(where()).toBe("Corps · 1 / 2 · Gainage");
  });

  test("la dose n'est plus sous le nom : elle ouvre les infos ⓘ, en entier", async () => {
    await mountPlayer();
    expect(w.find("[data-testid=dose]").exists()).toBe(false);
    await openCues();
    expect(texts("[data-testid=dose] li")).toEqual(["2 séries", "20 s", "30 s de repos"]);
  });

  test("retour sur un exercice fait : « Refait », et « Suiv. » ne le dit pas passé", async () => {
    await mountPlayer();
    await primary().trigger("click"); // Démarrer
    await advance(5 * SEC);
    await advance(20 * SEC);
    await advance(30 * SEC);
    await advance(5 * SEC);
    await advance(20 * SEC); // deux séries tenues
    for (let i = 0; i < 4 && !where().includes("2 / 2"); i++) await advance(30 * SEC);
    expect(where()).toBe("Corps · 2 / 2 · Squats");
    await w.get("[data-testid=action-back]").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=passage]").text()).toBe("Refait");
    expect(pills()).toEqual(["redo", "done"]);
    await w.get("[data-testid=action-skip]").trigger("click");
    await flushPromises();
    expect(where()).toBe("Corps · 2 / 2 · Squats");
    expect(w.text()).not.toContain("Passé");
    expect((await db.session.get("current"))!.state.skipped[0]).toBeNull();
  });

  test("fin au minuteur : entrée écrite sans douleur, séance jetée, accueil", async () => {
    const step = bundle.seances[0]!.phases[0]!.steps[0]!;
    const { router } = await mountPlayer({
      ...bundle,
      seances: [
        {
          slug: "s",
          title: "Essai",
          phases: [{ title: "Corps", steps: [{ ...step, dose: { hold: 20 } }] }],
        },
      ],
    });
    await primary().trigger("click"); // Démarrer
    await advance(5 * SEC);
    await advance(20 * SEC);
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    const [e] = await db.journal.toArray();
    expect(e).toMatchObject({ kind: "seance", seance: "s", note: "" });
    expect(e && "status" in e).toBe(false);
    expect(e && "pain" in e).toBe(false);
    expect(await db.session.get("current")).toBeUndefined();
  });

  test("« Passer » le dernier exercice : bandeau « Annuler » avant la fin, annuler y revient", async () => {
    const { router } = await mountPlayer();
    await skipFirst();
    await skipFirst(); // dernier exercice
    expect(w.get("[data-testid=skip-banner]").text()).toContain("Squats");
    expect(router.currentRoute.value.name).toBe("player");
    expect(await db.journal.count()).toBe(0);
    await w.get("[data-testid=skip-undo]").trigger("click");
    await flushPromises();
    await advance(SKIP_END_GRACE_MS);
    expect(router.currentRoute.value.name).toBe("player");
    expect(where()).toBe("Corps · 2 / 2 · Squats");
    expect(await db.journal.count()).toBe(0);
  });

  test("répétitions : rond à cocher ; touché, il se coche un instant, puis la série compte une fois", async () => {
    await mountPlayer();
    await skipFirst(); // Squats
    expect(primary().text()).toBe("Série faite"); // pour le lecteur d'écran
    expect(primary().find("svg").exists()).toBe(true);
    expect(primary().attributes("data-checked")).toBeUndefined();
    appDeps.checkMs = 400;
    await primary().trigger("click");
    await primary().trigger("click"); // double tap : une seule série
    await skipFirst(); // pendant la coche, « Suiv. » ne passe rien
    expect(primary().attributes("data-checked")).toBe("true");
    expect(w.find("[data-testid=rest]").exists()).toBe(false);
    await vi.advanceTimersByTimeAsync(400);
    await flushPromises();
    expect(w.find("[data-testid=rest]").exists()).toBe(true);
    const state = (await db.session.get("current"))!.state;
    expect(state.setsDone[1]).toBe(1);
  });

  test("quitter pendant la coche : la série est gardée", async () => {
    const { router } = await mountPlayer();
    await skipFirst(); // Squats
    appDeps.checkMs = 400;
    await primary().trigger("click");
    await router.push({ name: "home" });
    await flushPromises();
    expect((await db.session.get("current"))!.state.setsDone[1]).toBe(1);
  });

  test("« Passer » le dernier exercice sans annuler : la séance finit après le bandeau", async () => {
    const { router } = await mountPlayer();
    await skipFirst();
    await skipFirst();
    await advance(SKIP_END_GRACE_MS);
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    const [e] = await db.journal.toArray();
    expect(e!.kind === "seance" && e!.steps.map((x) => x.state)).toEqual(["skipped", "skipped"]);
    expect(await db.session.get("current")).toBeUndefined();
    expect(document.querySelector("[data-testid=celebration]")).toBeNull();
  });

  test("fin de séance : la fête sur l'accueil, « Fermer » la range ; tout passé, pas de fête", async () => {
    const { router } = await mountPlayer();
    await skipFirst();
    for (let i = 0; i < 6 && router.currentRoute.value.name !== "home"; i++) {
      if (w.find("[data-testid=primary]").exists()) await primary().trigger("click");
      await flushPromises();
    }
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    const party = () => document.querySelector<HTMLElement>("[data-testid=celebration]");
    await vi.waitFor(() => expect(party()).not.toBeNull());
    expect(party()!.textContent).toContain("Essai");
    expect(party()!.textContent).toContain("Bravo");
    document.querySelector<HTMLElement>("[data-testid=celebration-close]")!.click();
    await vi.waitFor(() => expect(party()).toBeNull());
  });

  test("arrêter sur un segment manuel : le temps d'après l'arrêt ne compte pas", async () => {
    const { router } = await mountPlayer();
    await skipFirst(); // Squats, « Démarrer » : segment manuel
    await advance(10 * SEC);
    await menuButton().trigger("click");
    await flushPromises();
    [...document.querySelectorAll("[data-testid=player-menu] button")]
      .find((b) => b.textContent?.trim().startsWith("Arrêter la séance"))!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    const row = (await db.session.get("current"))!;
    const atStop = finishedEntry(row, Date.now()).durationSec;
    await advance(60 * SEC); // reprise avant la limite d'absence
    expect(finishedEntry(row, Date.now()).durationSec).toBe(atStop);
  });

  test("☰ : pause à l'ouverture, fermer relance seulement si ça tournait", async () => {
    await mountPlayer();
    const close = () => document.querySelector<HTMLButtonElement>("[data-testid=menu-close]");
    const pausedAt = async () => (await db.session.get("current"))!.state.pausedAt;

    await primary().trigger("click"); // Démarrer
    await advance(5 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("Tenir");
    await menuButton().trigger("click");
    await flushPromises();
    expect(await pausedAt()).not.toBeNull();
    await vi.waitFor(() => expect(close()).not.toBeNull());
    close()!.click();
    await vi.waitFor(async () => expect(await pausedAt()).toBeNull());

    await primary().trigger("click"); // Pause
    await flushPromises();
    await menuButton().trigger("click");
    await flushPromises();
    close()!.click();
    await flushPromises();
    await advance(0);
    expect(await pausedAt()).not.toBeNull();
    expect(primary().text()).toBe("Reprendre");
  });

  test("frise : un segment par étape, l'étape en cours marquée", async () => {
    await mountPlayer();
    const cells = w.findAll("[data-testid=track] [data-state]");
    expect(cells).toHaveLength(2);
    expect(cells.map((c) => c.attributes("data-state"))).toEqual(["now", "todo"]);
  });

  test("grands chiffres et fine barre sous les chiffres", async () => {
    await mountPlayer();
    expect(w.find("[data-testid=timer-bar]").exists()).toBe(false); // avant Démarrer
    await primary().trigger("click");
    await advance(5 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("Tenir");
    expect(w.get("[data-testid=timer]").classes()).toContain("player-timer");
    expect(w.find("[data-testid=timer-bar]").exists()).toBe(true);
    await advance(2 * SEC);
    await primary().trigger("click"); // Pause : barre figée, chiffres atténués
    await flushPromises();
    expect(w.get("[data-testid=timer-bar]").attributes("data-paused")).toBe("true");
    expect(w.get("[data-testid=timer]").classes()).toContain("opacity-40");
    const width = w.get("[data-testid=timer-bar-fill]").attributes("style");
    await advance(3 * SEC);
    expect(w.get("[data-testid=timer-bar-fill]").attributes("style")).toBe(width);
    await primary().trigger("click"); // Reprendre
    await advance(20 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("Repos");
    expect(w.find("[data-testid=timer-bar]").exists()).toBe(false); // repos : le chiffre seul

    w.unmount();
    await mountPlayer();
    await skipFirst();
    expect(w.find("[data-testid=timer-bar]").exists()).toBe(false); // répétitions : pas de barre
  });

  test("posture : à même le papier, toute la place libre", async () => {
    await mountWithPosture();
    const box = w.get("[data-testid=posture]");
    expect(box.classes()).toContain("player-stage-image");
    expect(box.classes().some((c) => c.startsWith("min-h-"))).toBe(false);
    expect(w.get(".player-surface").classes()).toContain("plate");
    expect(box.find("img").exists()).toBe(true);
    expect(w.get("[data-testid=name]").text()).toBe("Gainage");
    expect(w.find("[data-testid=cue]").exists()).toBe(false); // aucune consigne sous le nom : tout sous ⓘ
    expect(w.find("[data-testid=cues]").exists()).toBe(false);
  });

  test("sans posture : la plaque reste réservée, l'icône du type la remplit", async () => {
    await mountPlayer();
    const box = w.get("[data-testid=posture]");
    expect(box.classes()).toContain("player-stage-image");
    expect(box.find("img").exists()).toBe(false);
    expect(box.find("[data-testid=plate-icon]").exists()).toBe(true);
    expect(w.get("[data-testid=name]").text()).toBe("Gainage");
    expect(w.find("[data-testid=cue-lines]").exists()).toBe(false);
  });

  test("repos : écran orange, sans image, la suite en texte", async () => {
    await mountWithPosture();
    await primary().trigger("click"); // Démarrer
    await advance(5 * SEC);
    await advance(20 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("Repos");
    expect(w.get(".player-surface").classes()).toContain("player-rest");
    expect(w.find("[data-testid=posture]").exists()).toBe(false);
    expect(menuButton().classes()).toContain("size-12"); // arrêter reste possible
    expect(w.get("[data-testid=upcoming]").element.contains(w.get("h1").element)).toBe(true);
    expect(byLabel("+15 s").exists()).toBe(true);
  });

  test("••• « Toute la séance » : reprendre la note d'un exercice passé sans bouger le minuteur", async () => {
    await mountPlayer();
    await skipFirst();
    await primary().trigger("click"); // Squats, série 1 : repos
    await flushPromises();
    const inMenu = (sel: string) => document.querySelector<HTMLElement>(sel);
    await menuButton().trigger("click");
    await flushPromises();
    await vi.waitFor(() => expect(inMenu("[data-testid=menu-notes]")).not.toBeNull());
    inMenu("[data-testid=menu-notes]")!.click();
    await vi.waitFor(() => expect(inMenu("[data-testid=note-row]")).not.toBeNull());
    const rows = [...document.querySelectorAll<HTMLElement>("[data-testid=note-row]")];
    expect(rows.map((x) => x.textContent!.includes("Ajouter une note"))).toEqual([true, true]);
    rows[0]!.click();
    await flushPromises();
    const s = (await db.session.get("current"))!.state;
    expect(s.pausedAt).not.toBeNull(); // la pause tient d'une feuille à l'autre
    expect(s.stepIndex).toBe(1);
    const area = document.querySelector("textarea")!;
    area.value = "Dos creusé";
    area.dispatchEvent(new Event("input"));
    await flushPromises();
    [...document.querySelectorAll("button")]
      .find((b) => b.textContent?.trim() === "Enregistrer")!
      .click();
    await flushPromises();
    await advance(0);
    const after = (await db.session.get("current"))!.state;
    expect(after.notes?.[0]?.note).toBe("Dos creusé");
    expect(after.stepIndex).toBe(1);
    expect(after.pausedAt).toBeNull();
  });

  test("fiche ⓘ fermée au départ ; caution visible sans ouvrir", async () => {
    await mountPlayer();
    expect(inGuide("[data-testid=cue]")).toHaveLength(0);
    await openCues();
    expect(inGuide("[data-testid=cue]").length).toBeGreaterThan(0);
    await closeCues();

    await skipFirst();
    expect(w.text()).toContain("Squats");
    expect(w.find("[data-testid=caution]").exists()).toBe(true);
  });

  test("côté en toutes lettres, dès « Démarrer » et la préparation", async () => {
    await mountPlayer();
    // Gainage sans côté ; avant « Démarrer », la durée du tenu en chiffres atténués, nom en grand.
    expect(w.get("[data-testid=start-clock]").text()).toBe("20");
    expect(w.get("[data-testid=start-clock]").classes()).toContain("opacity-40");
    expect(w.find("[role=timer]").exists()).toBe(false);
    // Un nom long passe sur deux lignes, à une place toujours gardée : rien ne bouge.
    expect(w.get("[data-testid=name]").classes()).not.toContain("truncate");
    expect(w.get("[data-testid=name]").classes()).toEqual(
      expect.arrayContaining(["line-clamp-2", "h-15"]),
    );
    await primary().trigger("click");
    expect(w.find("[data-testid=start-clock]").exists()).toBe(false);
    await advance(5 * SEC);
    expect(w.get("[data-testid=passage]").text()).toBe(""); // gainage : pas de côté

    w.unmount();
    const step = bundle.seances[0]!.phases[0]!.steps[0]!;
    await mountPlayer({
      ...bundle,
      seances: [
        {
          slug: "s",
          title: "Essai",
          phases: [{ title: "Corps", steps: [{ ...step, dose: { hold: 20, side: true } }] }],
        },
      ],
    });
    const side = () => w.get("[data-testid=passage]").text().replace(/\s+/g, " ");
    expect(side()).toBe("Côté gauche"); // avant « Démarrer »
    await primary().trigger("click");
    expect(side()).toBe("Côté gauche"); // PRÊT
    await advance(5 * SEC);
    expect(side()).toBe("Côté gauche"); // TENIR
    await advance(20 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("Change de côté");
    expect(side()).toBe("Côté droit"); // celui qui vient
    await advance(5 * SEC);
    expect(side()).toBe("Côté droit");
  });
});

describe("PlayerView : fond aux états neutres", () => {
  test("pendant « Chargement… », la surface prend le fond normal", async () => {
    db = makeDb(crypto.randomUUID());
    appDeps.db = db;
    appDeps.checkMs = 0;
    appDeps.today = () => "2026-11-23";
    await db.bundle.put({ id: "current", bundle, importedAt: "2026-11-01T08:00:00.000Z" });
    await seedSession(db, { bundle, seance: "s", day: "lun", date: "2026-11-23" });
    // La reprise de séance par le lecteur (2e lecture, après celle du store) ne répond jamais :
    // l'écran reste sur « Chargement… ».
    const get = db.session.get.bind(db.session);
    let reads = 0;
    vi.spyOn(db.session, "get").mockImplementation(((key: "current") =>
      ++reads === 1 ? get(key) : new Promise(() => {})) as never);
    const router = makeRouter(createMemoryHistory());
    void router.push("/seance/s/go");
    await router.isReady();
    w = mount(App, { global: { plugins: [router, createPinia()] }, attachTo: document.body });
    await vi.waitFor(() => expect(w.find(".player-surface").exists()).toBe(true));
    const surface = w.get(".player-surface");
    expect(w.text()).toContain("Chargement…");
    expect(surface.classes()).toContain("bg-background");
  });

  test("à l'écran de fin, la surface prend le fond normal", async () => {
    await mountPlayer();
    expect(w.get(".player-surface").classes()).not.toContain("bg-background");
    vi.spyOn(db.journal, "put").mockRejectedValue(new Error("disque plein"));
    await skipFirst();
    await skipFirst();
    await advance(SKIP_END_GRACE_MS);
    await vi.waitFor(() => expect(w.find("[data-testid=saving]").exists()).toBe(true));
    expect(w.get(".player-surface").classes()).toContain("bg-background");
  });
});
