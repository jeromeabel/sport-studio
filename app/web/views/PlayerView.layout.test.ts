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

async function mountPlayer(b: Bundle = bundle) {
  db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => "2026-11-23";
  await db.bundle.put({ id: "current", bundle: b, importedAt: "2026-11-01T08:00:00.000Z" });
  await seedSession(db, { bundle: b, seance: "s", day: "lun", date: "2026-11-23" });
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
const byLabel = (t: string) => w.findAll("button").find((b) => b.text() === t)!;
const info = () => w.get("[aria-label='Consignes et conseils']");
const menuButton = () => w.get("[aria-label='Menu de la séance']");
async function openCues() {
  await info().trigger("click");
  await flushPromises();
}
/** « Passer » : un tap, sans raison. */
async function skipFirst() {
  await byLabel("Passer").trigger("click");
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
  test("une seule action principale à chaque segment, pas de Terminer hors menu, À suivre pendant le repos", async () => {
    await mountPlayer();
    expect(w.get("[data-testid=where]").text()).toBe("1/2 · Gainage");
    expect(primary().text()).toBe("Démarrer");
    await openCues();
    expect(w.findAll("[data-testid=cues] li")).toHaveLength(3);
    checkLayout();
    await openCues(); // refermées : l'image et son étiquette de série reviennent

    await primary().trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=label]").text()).toBe("PRÊT");
    expect(primary().text()).toBe("Pause");
    checkLayout();

    await advance(5 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("TENIR");
    expect(w.get("[data-testid=timer]").text()).toBe("20");
    expect(w.get("[data-testid=set-tag]").text()).toBe("1/2");
    checkLayout();

    await advance(20 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("REPOS");
    expect(w.get("[data-testid=timer]").text()).toBe("30");
    expect(w.text()).toContain("À suivre : série 2/2");
    expect(primary().text()).toBe("Passer le repos");
    expect(w.findAll("button").some((b) => b.text() === "Pause")).toBe(false);
    checkLayout();
  });

  test("repos : « +15 s » ajoute 15 s ; « −15 s » sous 15 s restantes finit le repos", async () => {
    await mountPlayer();
    await primary().trigger("click"); // Démarrer
    await advance(5 * SEC);
    await advance(20 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("REPOS");
    expect(w.get("[data-testid=timer]").text()).toBe("30");
    await byLabel("+15 s").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=timer]").text()).toBe("45");
    await advance(35 * SEC);
    expect(w.get("[data-testid=timer]").text()).toBe("10");
    await byLabel("−15 s").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=label]").text()).not.toBe("REPOS");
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
    expect(w.get("[data-testid=label]").text()).toBe("REPOS");
    expect(w.findAll("[data-testid=timer]")).toHaveLength(1);
  });

  test("repos : « Passer le repos » plein passe à la série suivante", async () => {
    await mountPlayer();
    await primary().trigger("click");
    await advance(25 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("REPOS");
    await primary().trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=label]").text()).not.toBe("REPOS");
    expect(primary().text()).toBe("Pause");
  });

  test("répétitions : nombre géant, intervalle, avertissement permanent", async () => {
    await mountPlayer();
    await skipFirst();
    expect(w.get("[data-testid=where]").text()).toBe("2/2 · Squats");
    expect(w.get("[data-testid=caution]").text()).toContain("Passer à la moindre douleur");
    expect(w.get("[data-testid=reps]").text()).toBe("8");
    expect(w.text()).toContain("RÉPÉTITIONS");
    expect(w.text()).toContain("8–12");
    expect(primary().text()).toBe("Série faite");
    checkLayout();

    await primary().trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=label]").text()).toBe("REPOS");
    expect(w.text()).toContain("série 2/2");
    expect(w.find("[data-testid=undo]").exists()).toBe(false);
    expect(w.findAll("button").some((b) => b.text() === "Passer")).toBe(true);
    expect(w.find("[data-testid=caution]").exists()).toBe(true);
    checkLayout();
  });

  test("cibles ≥ 48 px : ⓘ, ☰, « Passer »", async () => {
    await mountPlayer();
    expect(info().classes()).toContain("size-12");
    expect(menuButton().classes()).toContain("size-12");
    expect(byLabel("Passer").classes()).toContain("min-h-12");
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
    expect(w.get("[data-testid=where]").text()).toBe("2/2 · Squats");
    expect(await db.journal.count()).toBe(0);
  });

  test("« Passer » pendant le dernier repos de la séance : bandeau « Annuler », rien d'écrit", async () => {
    const step = bundle.seances[0]!.phases[0]!.steps[0]!;
    const { router } = await mountPlayer({
      ...bundle,
      seances: [
        {
          slug: "s",
          title: "Essai",
          phases: [{ title: "Corps", steps: [{ ...step, dose: { sets: 2, hold: 20, rest: 30 } }] }],
        },
      ],
    });
    await primary().trigger("click"); // Démarrer
    await advance(5 * SEC);
    await advance(20 * SEC); // première tenue finie : repos
    expect(w.text()).toContain("Passer le repos");
    await skipFirst();
    expect(w.find("[data-testid=skip-banner]").exists()).toBe(true);
    expect(w.find("[data-testid=skip-undo]").exists()).toBe(true);
    expect(router.currentRoute.value.name).toBe("player");
    expect(await db.journal.count()).toBe(0);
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

  test("☰ : pause à l'ouverture, « Reprendre » relance seulement si ça tournait", async () => {
    await mountPlayer();
    const byText = (t: string) =>
      [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === t)!;
    const pausedAt = async () => (await db.session.get("current"))!.state.pausedAt;

    await primary().trigger("click"); // Démarrer
    await advance(5 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("TENIR");
    await menuButton().trigger("click");
    await flushPromises();
    expect(await pausedAt()).not.toBeNull();
    await vi.waitFor(() => expect(byText("Reprendre")).toBeDefined());
    byText("Reprendre").click();
    await vi.waitFor(async () => expect(await pausedAt()).toBeNull());

    await primary().trigger("click"); // Pause
    await flushPromises();
    await menuButton().trigger("click");
    await flushPromises();
    [...document.querySelectorAll("[data-testid=player-menu] button")]
      .find((b) => b.textContent?.trim() === "Reprendre")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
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

  test("anneau pendant la tenue et le repos, pas sur les répétitions", async () => {
    await mountPlayer();
    expect(w.find("[data-testid=ring]").exists()).toBe(false); // avant Démarrer
    await primary().trigger("click");
    await advance(5 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("TENIR");
    expect(w.find("[data-testid=ring]").exists()).toBe(true);
    expect(w.get("[data-testid=ring]").element.contains(w.get("[data-testid=timer]").element)).toBe(
      true,
    );
    await advance(20 * SEC);
    expect(w.get("[data-testid=label]").text()).toBe("REPOS");
    expect(w.find("[data-testid=ring]").exists()).toBe(true);

    w.unmount();
    await mountPlayer();
    await skipFirst();
    expect(w.text()).toContain("Squats");
    expect(w.find("[data-testid=ring]").exists()).toBe(false);
    expect(w.find("[data-testid=reps]").exists()).toBe(true);
  });

  test("anneau figé et minuteur atténué en pause", async () => {
    await mountPlayer();
    await primary().trigger("click");
    await advance(5 * SEC);
    await advance(2 * SEC); // anneau entamé
    await primary().trigger("click"); // Pause
    await flushPromises();
    const ring = w.get("[data-testid=ring]");
    expect(ring.attributes("data-paused")).toBe("true");
    expect(w.get("[data-testid=timer]").classes()).toContain("opacity-40");
    const arc = ring.get("[data-testid=ring-arc]");
    expect(arc.classes()).not.toContain("transition-[stroke-dashoffset]");
    const offset = arc.attributes("stroke-dashoffset");
    expect(Number(offset)).toBeGreaterThan(0);
    await advance(3 * SEC);
    expect(w.get("[data-testid=ring] [data-testid=ring-arc]").attributes("stroke-dashoffset")).toBe(
      offset,
    );
  });

  test("posture : hauteur minimale garantie", async () => {
    await mountPlayer();
    expect(w.get("[data-testid=posture]").classes()).toContain("min-h-[22dvh]");
  });

  test("consignes repliées ; caution visible sans ouvrir", async () => {
    await mountPlayer();
    expect(w.find("[data-testid=cues]").exists()).toBe(false);
    expect(info().attributes("aria-expanded")).toBe("false");
    await openCues();
    expect(w.find("[data-testid=cues]").exists()).toBe(true);
    expect(info().attributes("aria-expanded")).toBe("true");

    await skipFirst();
    expect(w.text()).toContain("Squats");
    expect(w.find("[data-testid=caution]").exists()).toBe(true);
  });

  test("côté G/D en pastilles sur un segment avec côté", async () => {
    await mountPlayer();
    await primary().trigger("click");
    await advance(5 * SEC);
    expect(w.find("[data-testid=side]").exists()).toBe(false); // gainage : pas de côté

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
    await primary().trigger("click");
    await advance(5 * SEC);
    const pills = w.findAll("[data-testid=side] [data-side]");
    expect(pills.map((p) => p.text())).toEqual(["G", "D"]);
    expect(pills.map((p) => p.attributes("data-on"))).toEqual(["true", "false"]);
  });
});

describe("PlayerView : fond aux états neutres", () => {
  test("pendant « Chargement… », la surface prend le fond normal", async () => {
    db = makeDb(crypto.randomUUID());
    appDeps.db = db;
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
