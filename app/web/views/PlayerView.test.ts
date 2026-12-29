// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import type { JournalEntry } from "../../domain/journal";
import { departPlan } from "../../domain/depart";
import { buildPlan } from "../../domain/player";
import { bundleFixture } from "../../test/fixtures/bundle";
import App from "../App.vue";
import PainScale from "../components/PainScale.vue";
import { makeDb, type SportDb } from "../db";
import { previous } from "../composables/useBack";
import { makeRouter } from "../router";
import { useCelebrationStore } from "../stores/celebration";
import { appDeps, useAppStore } from "../stores/app";
import { seedSession } from "../../test/session";
import { createTrackedHistory } from "../../test/memory-history";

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
          steps: [
            { id: "pompes", slug: "pompe", label: "Pompes", dose: { sets: 3, reps: 10, rest: 60 } },
            { id: "squats", label: "Squats", dose: { reps: 12 } },
            {
              id: "garde",
              slug: "etirement",
              label: "Garde",
              dose: { reps: 5 },
              status: "caution",
            },
          ],
        },
      ],
    },
    {
      slug: "g",
      title: "Prudence",
      phases: [
        {
          title: "Corps",
          steps: [
            {
              id: "garde",
              slug: "etirement",
              label: "Garde",
              dose: { reps: 5 },
              status: "caution",
            },
          ],
        },
      ],
    },
    {
      slug: "leger",
      title: "Léger",
      light: true,
      phases: [
        {
          title: "Corps",
          steps: [
            { id: "cercles", label: "Cercles", dose: { reps: 5 } },
            { id: "souffle", label: "Souffle", dose: { reps: 3 } },
          ],
        },
      ],
    },
  ],
  conseils: [
    {
      id: "c1",
      source: "coach",
      date: "2026-11-02",
      anchor: { exercice: "pompe" },
      text: "Coude proche du corps",
    },
    {
      id: "c2",
      source: "moi",
      date: "2026-11-03",
      anchor: { exercice: "pompe" },
      text: "Souffler en montant",
    },
    {
      id: "c3",
      source: "soignant",
      date: "2026-11-20",
      anchor: { exercice: "pompe" },
      text: "Rester dans le confortable",
    },
    {
      id: "c4",
      source: "coach",
      date: "2026-11-02",
      anchor: { exercice: "etirement" },
      text: "Conseil du coach",
    },
    {
      id: "c5",
      source: "soignant",
      date: "2026-11-05",
      anchor: { exercice: "etirement" },
      text: "Avis daté",
    },
  ],
};

let db: SportDb;
let w: VueWrapper;
let router: ReturnType<typeof makeRouter>;

async function mountAt(
  path: string,
  ready: string,
  o: {
    session?: boolean;
    bundle?: Bundle;
    today?: string;
    journal?: JournalEntry[];
    replaces?: string;
    /** Session de la partie 2 du bilan de départ (plan = `departPlan`). */
    depart?: boolean;
    /** Pages ouvertes avant le lecteur (historique suivi, `state.back`). */
    before?: string[];
  } = {},
) {
  const b = o.bundle ?? bundle;
  db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.checkMs = 0;
  appDeps.today = () => o.today ?? "2026-11-23";
  await db.bundle.put({ id: "current", bundle: b, importedAt: "2026-11-01T08:00:00.000Z" });
  if (o.journal) await db.journal.bulkPut(o.journal);
  if (path.endsWith("/go") && o.session !== false) {
    await seedSession(db, {
      bundle: b,
      seance: path.split("/")[2]!,
      day: "lun",
      date: "2026-11-23",
      ...(o.replaces !== undefined && { replaces: o.replaces }),
      ...(o.depart && {
        depart: departPlan({ bundle: b, entries: o.journal ?? [], day: "lun" }),
      }),
    });
  }
  router = makeRouter(o.before ? createTrackedHistory() : createMemoryHistory());
  for (const p of o.before ?? []) await router.push(p);
  void router.push(path);
  await router.isReady();
  w = mount(App, { global: { plugins: [router, createPinia()] }, attachTo: document.body });
  await vi.waitFor(() => expect(w.find(ready).exists()).toBe(true));
  await flushPromises();
}

const byText = (t: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === t);
const click = async (el: Element | null | undefined) => {
  (el as HTMLElement).click();
  await flushPromises();
};

/** Position (« Phase · n / N ») et nom de l'exercice, lus à l'écran. */
const where = () =>
  `${w.get("[data-testid=where]").text()} · ${w.get("[data-testid=name]").text()}`;
const tap = async (sel: string) => {
  await w.get(sel).trigger("click");
  await flushPromises();
};
const skip = async () => {
  await w.get("[data-testid=action-skip]").trigger("click");
  await flushPromises();
};
/** Ouvre ☰ puis touche un choix. */
async function menu(choice: string) {
  await tap("[aria-label='Menu de la séance']");
  await vi.waitFor(() =>
    expect(document.querySelector("[data-testid=player-menu]")).not.toBeNull(),
  );
  await click(
    [...document.querySelectorAll("[data-testid=player-menu] button")].find((b) =>
      b.textContent?.trim().startsWith(choice),
    ),
  );
}
const seances = async () => (await db.journal.toArray()).filter((e) => e.kind === "seance");

afterEach(() => {
  localStorage.clear();
  w?.unmount();
  document.body.innerHTML = "";
});

describe("lecteur sans séance en cours", () => {
  test("route directe sans séance : renvoi vers l'aperçu, aucune séance créée", async () => {
    await mountAt("/seance/s/go?date=2026-11-23", "h1", { session: false });
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("seance"));
    expect(router.currentRoute.value.query.date).toBe("2026-11-23");
    expect(await db.session.get("current")).toBeUndefined();
    expect(useAppStore().session).toBeNull();
  });

  test("fin puis retour arrière : le lecteur n'est pas dans l'historique, rien ne redémarre", async () => {
    db = makeDb(crypto.randomUUID());
    appDeps.db = db;
    appDeps.checkMs = 0;
    appDeps.today = () => "2026-11-23";
    await db.bundle.put({ id: "current", bundle, importedAt: "2026-11-01T08:00:00.000Z" });
    router = makeRouter(createMemoryHistory());
    void router.push("/seance/leger");
    await router.isReady();
    w = mount(App, { global: { plugins: [router, createPinia()] }, attachTo: document.body });
    await vi.waitFor(() => expect(byText("Commencer")).toBeDefined());
    await click(byText("Commencer"));
    await vi.waitFor(() => expect(w.find("[data-testid=where]").exists()).toBe(true));
    await flushPromises();
    await tap("[data-testid=primary]");
    await tap("[data-testid=primary]");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    router.back();
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("seance"));
    await flushPromises();
    expect(await db.session.get("current")).toBeUndefined();
    expect(await db.journal.count()).toBe(1);
  });
});

/** États des pilules, dans l'ordre. */
const pills = () =>
  w.findAll("[data-testid=set-track] [data-state]").map((x) => x.attributes("data-state"));

describe("écran du lecteur", () => {
  test("marque les zones stables d'une étape à répétitions", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    for (const z of ["nom", "info", "bouton", "actions"])
      expect(w.find(`[data-stable=${z}]`).exists(), z).toBe(true);
    expect(w.get("[data-stable=chiffre]").attributes("data-chiffre")).toBe("reps");
    expect(w.get("[data-stable=nom]").element.parentElement).toBe(
      w.get("[data-stable=info]").element,
    );
  });

  test("en-tête « Phase · n / N », nom de l'exercice en titre ; une pilule par série", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    expect(w.get("[data-testid=where]").text()).toBe("Corps · 1 / 3");
    expect(w.get("h1[data-testid=name]").text()).toBe("Pompes");
    expect(where()).toBe("Corps · 1 / 3 · Pompes");
    expect(pills()).toEqual(["now", "todo", "todo"]);
    await skip();
    expect(where()).toBe("Corps · 2 / 3 · Squats");
    expect(pills()).toEqual([]);
  });

  test("ni « Imprévu », ni écran de fin, ni « Terminer » ; ⓘ et ☰ nommés", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    expect(w.findAll("button").some((b) => b.text() === "Imprévu")).toBe(false);
    expect(w.find("[data-testid=end]").exists()).toBe(false);
    expect(w.text()).not.toContain("Terminer");
    expect(w.find("[aria-label='Consignes et conseils']").exists()).toBe(true);
    expect(w.find("[aria-label='Menu de la séance']").exists()).toBe(true);
  });

  test("« Précédent » : 3/3 → 2/3 ; plus d'« Exercice précédent » dans ☰", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await skip();
    await skip();
    expect(where()).toBe("Corps · 3 / 3 · Garde");
    await tap("[data-testid=action-back]");
    await vi.waitFor(() => expect(where()).toBe("Corps · 2 / 3 · Squats"));
    await tap("[aria-label='Menu de la séance']");
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid=player-menu]")).not.toBeNull(),
    );
    expect(document.querySelector("[data-testid=player-menu]")!.textContent).not.toContain(
      "Exercice précédent",
    );
  });

  test("☰ « Ajuster la dose » : absent par défaut, présent avec le réglage", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await tap("[aria-label='Menu de la séance']");
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid=player-menu]")).not.toBeNull(),
    );
    expect(document.querySelector("[data-testid=player-menu]")!.textContent).not.toContain(
      "Ajuster la dose",
    );
    expect(document.querySelector("[data-testid=player-menu]")!.textContent).toContain(
      "Arrêter la séance",
    );
    w.unmount();
    document.body.innerHTML = "";
    localStorage.setItem("ajuster-doses", "true");
    await mountAt("/seance/s/go", "[data-testid=where]");
    await tap("[aria-label='Menu de la séance']");
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid=player-menu]")!.textContent).toContain(
        "Ajuster la dose",
      ),
    );
  });

  test("☰ : ni Son ni Vibration, réglés dans Paramètres", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await tap("[aria-label='Menu de la séance']");
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid=player-menu]")).not.toBeNull(),
    );
    const text = document.querySelector("[data-testid=player-menu]")!.textContent;
    expect(text).not.toContain("Son");
    expect(text).not.toContain("Vibration");
  });
});

describe("fin sans écran", () => {
  test("dernière « Série faite » : entrée écrite sans douleur, signal, séance jetée, accueil", async () => {
    await mountAt("/seance/leger/go", "[data-testid=where]");
    const vibrate = vi.fn();
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
    await tap("[data-testid=primary]");
    await tap("[data-testid=primary]");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    const [e] = await seances();
    expect(e).toMatchObject({ kind: "seance", seance: "leger", date: "2026-11-23", note: "" });
    expect(e && "status" in e).toBe(false);
    expect(e && "pain" in e).toBe(false);
    expect(e!.kind === "seance" && e!.steps.map((x) => x.state)).toEqual(["done", "done"]);
    expect(await db.session.get("current")).toBeUndefined();
    expect(useAppStore().session).toBeNull();
    expect(vibrate).toHaveBeenCalled();
  });

  test("accueil → séance → lecteur → fin : accueil, le retour ne rouvre ni lecteur ni séance", async () => {
    await mountAt("/seance/leger/go", "[data-testid=where]", { before: ["/", "/seance/leger"] });
    await tap("[data-testid=primary]");
    await tap("[data-testid=primary]");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("home");
    expect(previous(router)).toBeNull();
  });

  test("écriture refusée : reste sur le lecteur, « Enregistrement impossible. », « Réessayer »", async () => {
    await mountAt("/seance/leger/go", "[data-testid=where]");
    const spy = vi.spyOn(db.journal, "put").mockRejectedValueOnce(new Error("quota"));
    await tap("[data-testid=primary]");
    await tap("[data-testid=primary]");
    await vi.waitFor(() => expect(w.find("[role=alert]").exists()).toBe(true));
    expect(w.get("[role=alert]").text()).toBe("Enregistrement impossible.");
    expect(router.currentRoute.value.name).toBe("player");
    expect(await db.session.get("current")).toBeDefined();
    spy.mockRestore();
    expect(w.findAll("[data-size=primary-action]")).toHaveLength(1);
    expect(w.get("[data-testid=retry]").text()).toBe("Réessayer");
    await tap("[data-testid=retry]");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    expect(await seances()).toHaveLength(1);
  });

  // La fin après le délai du bandeau : PlayerView.layout.test.ts (minuteurs simulés).
  test("passer la dernière étape : bandeau « Annuler » d'abord, rien d'écrit encore", async () => {
    await mountAt("/seance/leger/go", "[data-testid=where]");
    await tap("[data-testid=primary]");
    await skip();
    expect(w.get("[data-testid=skip-banner]").text()).toContain("Souffle");
    expect(router.currentRoute.value.name).toBe("player");
    expect(await seances()).toHaveLength(0);
  });
});

describe("arrêter", () => {
  test("☰ « Arrêter la séance » à 2/3 : entrée arrêtée, séance gardée en pause, accueil", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await skip();
    expect(where()).toBe("Corps · 2 / 3 · Squats");
    await menu("Arrêter la séance");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    const [e] = await seances();
    expect(e).toMatchObject({ kind: "seance", status: "stopped", plannedSteps: 3 });
    const row = await db.session.get("current");
    expect(row?.state.stepIndex).toBe(1);
  });

  test("jour → séance → lecteur → arrêter : accueil, le retour mène au jour", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]", {
      before: ["/", "/jour/2026-11-22", "/seance/s?date=2026-11-22"],
    });
    await skip();
    await menu("Arrêter la séance");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    await flushPromises();
    router.back();
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/jour/2026-11-22");
  });

  test("arrêter à 1/3 sans rien fait : aucune entrée, séance jetée", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await menu("Arrêter la séance");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    expect(await db.journal.count()).toBe(0);
    expect(await db.session.get("current")).toBeUndefined();
  });

  test("arrêter, rouvrir, finir : une seule entrée, sans status, avec updatedAt", async () => {
    await mountAt("/seance/leger/go", "[data-testid=where]");
    await tap("[data-testid=primary]");
    await menu("Arrêter la séance");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    expect(await seances()).toHaveLength(1);
    await router.push("/seance/leger/go");
    await vi.waitFor(() => expect(w.find("[data-testid=where]").exists()).toBe(true));
    await flushPromises();
    expect(where()).toBe("Corps · 2 / 2 · Souffle");
    // Arrêtée en pause (la coupure ne compte pas) : « Reprendre », puis la série.
    expect(w.get("[data-testid=primary]").text()).toBe("Reprendre");
    await tap("[data-testid=primary]");
    await tap("[data-testid=primary]");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    const all = await seances();
    expect(all).toHaveLength(1);
    expect("status" in all[0]!).toBe(false);
    expect(all[0]).toHaveProperty("updatedAt");
  });
});

describe("passer, note, ajuster", () => {
  const banner = () => w.find("[data-testid=skip-banner]");
  const sheet = () => document.querySelector("[data-testid=player-note]");
  async function writeNote(text: string) {
    await vi.waitFor(() => expect(sheet()).not.toBeNull());
    const area = sheet()!.querySelector("textarea")!;
    area.value = text;
    area.dispatchEvent(new Event("input"));
  }

  test("séance réglée par le store (jour passé) : retour à l'accueil, rien de réécrit", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await useAppStore().discard();
    await vi.waitFor(() => expect(w.vm.$route.name).toBe("home"));
    await flushPromises();
    expect(await db.session.get("current")).toBeUndefined();
  });

  test("« Passer » : bandeau « Passé : Pompes » sans Annuler, « Précédent » revient ; une action le retire", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await skip();
    expect(where()).toBe("Corps · 2 / 3 · Squats");
    expect(banner().text()).toContain("Passé : Pompes");
    expect(w.find("[data-testid=skip-undo]").exists()).toBe(false);
    await tap("[data-testid=action-back]");
    expect(where()).toBe("Corps · 1 / 3 · Pompes");
    expect(banner().exists()).toBe(false);
    const row = await db.session.get("current");
    expect(row!.state.skipped.every((x) => x === null)).toBe(true);
    await skip();
    expect(banner().exists()).toBe(true);
    await tap("[data-testid=primary]"); // Série faite sur Squats
    expect(banner().exists()).toBe(false);
  });

  test("bandeau « Note » : note portée par l'étape passée", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await skip();
    await tap("[data-testid=skip-note]");
    await writeNote("Trop dur");
    await click(byText("Enregistrer"));
    await tap("[data-testid=primary]"); // Squats
    await tap("[data-testid=primary]"); // Garde : fin
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    const [e] = await seances();
    expect(e!.kind === "seance" && e!.steps[0]).toMatchObject({
      id: "pompes",
      state: "skipped",
      note: "Trop dur",
    });
  });

  test("••• « Écrire une note » : plein écran, texte et douleur ensemble", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await menu("Écrire une note");
    await writeNote("Coude");
    expect(document.querySelector("[data-testid=note-skip]")).toBeNull();
    await click(document.querySelector("[data-testid=pain-3]"));
    expect(document.querySelector("[data-testid=note-skip]")).toBeNull();
    expect(sheet()!.querySelector("textarea")!.value).toBe("Coude"); // le texte reste
    await click(byText("Enregistrer"));
    await vi.waitFor(async () =>
      expect((await db.session.get("current"))!.state.notes?.[0]).toEqual({
        note: "Coude",
        pain: 3,
      }),
    );
    expect(where()).toBe("Corps · 1 / 3 · Pompes");
  });

  test("douleur au-delà de 3 : « Passer cet exercice » garde la note et passe", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await menu("Écrire une note");
    await writeNote("Coude");
    await click(document.querySelector("[data-testid=pain-5]"));
    await click(document.querySelector("[data-testid=note-skip]"));
    await vi.waitFor(() => expect(where()).toBe("Corps · 2 / 3 · Squats"));
    await vi.waitFor(async () => {
      const s = (await db.session.get("current"))!.state;
      expect(s.notes?.[0]).toEqual({ note: "Coude", pain: 5 });
      expect(s.skipped[0]).not.toBeNull();
    });
  });

  test("☰ « Ajuster la dose », « Cette fois » : 2 séries maintenant, rien en base", async () => {
    localStorage.setItem("ajuster-doses", "true");
    await mountAt("/seance/s/go", "[data-testid=where]");
    await menu("Ajuster la dose");
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid=adjust-sheet]")).not.toBeNull(),
    );
    const once = document.querySelector<HTMLInputElement>("input[value=once]")!;
    expect(once.checked).toBe(true);
    await click(document.querySelector("[aria-label='Diminuer : Séries']"));
    await click(document.querySelector("[data-testid=adjust-validate]"));
    await vi.waitFor(() => expect(pills()).toEqual(["now", "todo"]));
    expect((await db.session.get("current"))!.plan[0]!.dose).toMatchObject({ sets: 2 });
    expect(await db.adjustments.count()).toBe(0);
  });

  test("☰ « Ajuster la dose », « Les prochaines fois aussi » : ajustement durable en base", async () => {
    localStorage.setItem("ajuster-doses", "true");
    await mountAt("/seance/s/go", "[data-testid=where]");
    await menu("Ajuster la dose");
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid=adjust-sheet]")).not.toBeNull(),
    );
    await click(document.querySelector("input[value=always]"));
    await click(document.querySelector("[aria-label='Diminuer : Séries']"));
    await click(document.querySelector("[data-testid=adjust-validate]"));
    await vi.waitFor(async () => expect(await db.adjustments.count()).toBe(1));
    expect(await db.adjustments.toArray()).toMatchObject([
      { seance: "s", step: "pompes", basedOn: { sets: 3, reps: 10, rest: 60 }, dose: { sets: 2 } },
    ]);
    expect(pills()).toEqual(["now", "todo"]);
  });

  test("☰ « Les prochaines fois aussi » efface le « Cette fois » du jour (comme l'aperçu)", async () => {
    localStorage.setItem("ajuster-doses", "true");
    await mountAt("/seance/s/go", "[data-testid=where]");
    const store = useAppStore();
    await store.setAdjustment({
      seance: "s",
      step: "pompes",
      basedOn: { sets: 3, reps: 10, rest: 60 },
      dose: { sets: 4, reps: 10, rest: 60 },
      date: "2026-11-23",
    });
    await menu("Ajuster la dose");
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid=adjust-sheet]")).not.toBeNull(),
    );
    await click(document.querySelector("input[value=always]"));
    await click(document.querySelector("[aria-label='Diminuer : Séries']"));
    await click(document.querySelector("[data-testid=adjust-validate]"));
    await vi.waitFor(async () =>
      expect(await db.adjustments.toArray()).toMatchObject([{ dose: { sets: 2 } }]),
    );
    expect((await db.adjustments.toArray())[0]).not.toHaveProperty("date");
    expect(store.adjustments).toHaveLength(1);
  });

  test("☰ « Les prochaines fois aussi » à la dose prévue : rien de durable en base", async () => {
    localStorage.setItem("ajuster-doses", "true");
    await mountAt("/seance/s/go", "[data-testid=where]");
    const store = useAppStore();
    await store.setAdjustment({
      seance: "s",
      step: "pompes",
      basedOn: { sets: 3, reps: 10, rest: 60 },
      dose: { sets: 2, reps: 10, rest: 60 },
    });
    await menu("Ajuster la dose");
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid=adjust-sheet]")).not.toBeNull(),
    );
    await click(document.querySelector("input[value=always]"));
    await click(document.querySelector("[data-testid=adjust-validate]"));
    await vi.waitFor(async () => expect(await db.adjustments.count()).toBe(0));
  });
});

describe("PainScale", () => {
  test("rien de présélectionné, radiogroup, 11 choix, un seul sélectionné, le mot avec le chiffre", async () => {
    const p = mount(PainScale, { props: { modelValue: null } });
    expect(p.find("[role=radiogroup]").exists()).toBe(true);
    const radios = p.findAll("[role=radio]");
    expect(radios).toHaveLength(11);
    expect(radios.every((r) => r.attributes("aria-checked") === "false")).toBe(true);
    expect(p.get("[role=radiogroup]").classes()).toContain("h-14");
    expect(p.get("[data-testid=pain-word]").text()).toBe("Douleur");
    for (const x of ["Aucune", "Faible", "Modérée", "Intense", "Insupportable"])
      expect(p.text()).toContain(x);
    await radios[7]!.trigger("click");
    expect(p.emitted("update:modelValue")).toEqual([[7]]);
    await p.setProps({ modelValue: 7 });
    expect(p.findAll("[aria-checked=true]")).toHaveLength(1);
    expect(p.get("[data-testid=pain-word]").text().replace(/\s+/g, " ")).toBe("Douleur intense 7");
    await p.get("[data-testid=pain-clear]").trigger("click");
    expect(p.emitted("update:modelValue")!.at(-1)).toEqual([null]);
  });

  test("clavier : flèches, sans sortir de 0 à 10", async () => {
    const p = mount(PainScale, { props: { modelValue: 9 } });
    const press = (key: string) => p.get("[role=radiogroup]").trigger("keydown", { key });
    await press("ArrowRight");
    await p.setProps({ modelValue: 10 });
    await press("ArrowRight");
    await press("ArrowLeft");
    expect(p.emitted("update:modelValue")).toEqual([[10], [9]]);
  });
});

describe("ajustement par étape", () => {
  test("la dose effective pilote le plan et est marquée adjusted ; l'entrée le garde", () => {
    const planned = buildPlan({ bundle, seance: "s", day: "lun", week: null, adjustments: [] });
    expect(planned[0]!.segments.filter((g) => g.kind === "work")).toHaveLength(3);
    const adj = buildPlan({
      bundle,
      seance: "s",
      day: "lun",
      week: null,
      adjustments: [
        {
          seance: "s",
          step: "pompes",
          basedOn: { sets: 3, reps: 10, rest: 60 },
          dose: { sets: 2, reps: 10, rest: 60 },
        },
      ],
    });
    expect(adj[0]!.segments.filter((g) => g.kind === "work")).toHaveLength(2);
    expect(adj[0]!.adjusted).toBe(true);
    expect(adj[1]!.adjusted).toBe(false);
  });

  test("Ajuster : feuille, aperçu, Enregistrer écrit ; « ajusté » affiché ; Rétablir efface ; pas sur caution", async () => {
    // Lot 14b : « Ajuster » de la fiche ne paraît qu'avec le réglage (coupé par défaut).
    localStorage.setItem("ajuster-doses", "true");
    await mountAt("/seance/s", "[data-testid=step]");
    localStorage.removeItem("ajuster-doses");
    const buttons = () => w.findAll("[data-testid=adjust]");
    expect(buttons()).toHaveLength(2); // pompes, squats ; pas « garde » (caution)
    await buttons()[0]!.trigger("click");
    await flushPromises();
    expect(document.body.textContent).toContain("Pour cette séance, ou aussi les prochaines fois.");
    expect(document.body.textContent).not.toMatch(/continuer/i);
    await click(document.querySelector("input[value=always]"));
    await click(document.querySelector("[aria-label='Diminuer : Séries']"));
    expect(document.querySelector("[data-testid=adjust-preview]")!.textContent!.trim()).toBe(
      "Prévu : 3 × 10 rép. · repos 60 s → Ajusté : 2 × 10 rép. · repos 60 s",
    );
    await click(document.querySelector("[data-testid=adjust-validate]"));
    await vi.waitFor(async () => expect(await db.adjustments.count()).toBe(1));
    expect(await db.adjustments.toArray()).toMatchObject([
      {
        seance: "s",
        step: "pompes",
        basedOn: { sets: 3, reps: 10, rest: 60 },
        dose: { sets: 2, reps: 10, rest: 60 },
      },
    ]);
    await flushPromises();
    expect(w.findAll("[data-testid=step]")[0]!.text()).toContain(
      "2 × 10 rép. · repos 60 s · ajusté",
    );

    await buttons()[0]!.trigger("click");
    await flushPromises();
    await click(byText("Rétablir la dose prévue"));
    await vi.waitFor(async () => expect(await db.adjustments.count()).toBe(0));
    await flushPromises();
    expect(w.findAll("[data-testid=step]")[0]!.text()).not.toContain("ajusté");
  });
});

describe("conseils au lecteur", () => {
  const lines = () =>
    [...document.querySelectorAll("[data-testid=conseil]")].map((l) =>
      l.textContent!.trim().replace(/\s+/g, " "),
    );
  const cuesToggle = () => w.find("[aria-label='Consignes et conseils']");
  /** Consignes et conseils sont repliés : on ouvre s'il y a de quoi. */
  async function openCues() {
    if (cuesToggle().exists()) await cuesToggle().trigger("click");
    await flushPromises();
  }

  test("sous les cues, deux lignes au plus, soignant daté d'abord", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await openCues();
    expect(lines()).toEqual([
      "Soignant · 20/11 Rester dans le confortable",
      "Moi Souffler en montant",
    ]);
  });

  test("absentes pendant l'aperçu de l'étape suivante", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await openCues();
    await w.get("[data-testid=primary]").trigger("click"); // série faite : repos
    await flushPromises();
    expect(w.find("[data-testid=upcoming]").exists()).toBe(true);
    expect(!!document.querySelector("[data-testid=hints]")).toBe(false);
    expect(lines()).toEqual([]);
  });

  test("réglage « Conseils » coupé : aucune ligne", async () => {
    localStorage.setItem(
      "conseils",
      JSON.stringify({ all: false, moi: true, soignant: true, coach: true }),
    );
    await mountAt("/seance/s/go", "[data-testid=where]");
    await openCues();
    expect(lines()).toEqual([]);
  });

  test("étape caution : pas de coach, soignant gardé, avertissement présent", async () => {
    await mountAt("/seance/g/go", "[data-testid=where]");
    await openCues();
    expect(w.find("[data-testid=caution]").exists()).toBe(true);
    expect(lines()).toEqual(["Soignant · 05/11 Avis daté"]);
  });

  test("tout coupé : l'avertissement caution reste", async () => {
    localStorage.setItem(
      "conseils",
      JSON.stringify({ all: false, moi: true, soignant: true, coach: true }),
    );
    await mountAt("/seance/g/go", "[data-testid=where]");
    await openCues();
    expect(lines()).toEqual([]);
    expect(w.find("[data-testid=caution]").exists()).toBe(true);
  });

  test("structure : dans la fiche plein écran, hors du panneau", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await openCues();
    const hints = document.querySelector("[data-testid=hints]")!;
    expect(hints.className).toContain("overflow-y-auto");
    const all = [...document.querySelectorAll("[data-testid=conseil]")];
    expect(all.length).toBeGreaterThan(0);
    for (const l of all) expect(hints.contains(l)).toBe(true);
    const timer = w.get("[data-testid=timer], [data-testid=reps]");
    expect(w.get("[data-testid=panel]").element.contains(timer.element)).toBe(true);
  });
});

describe("bilan : étapes de test", () => {
  const marches = {
    slug: "marches",
    kind: "palier" as const,
    label: "Marches",
    question: "Quelle marche ?",
    how: ["Une seule fois."],
    every: 1,
    order: 1,
    part: "force" as const,
    paliers: ["Basse", "Haute"],
  };
  const sauts = {
    slug: "sauts",
    kind: "nombre" as const,
    label: "Sauts",
    how: [],
    every: 1,
    order: 2,
    paliers: [5, 10],
  };
  const bilan: Bundle = {
    ...bundle,
    reperes: [marches, sauts],
    seances: [
      {
        slug: "b",
        title: "Bilan",
        phases: [
          {
            title: "Échauffement",
            steps: [{ id: "cercles", label: "Cercles", dose: { reps: 5 } }],
          },
          {
            title: "Tests",
            steps: [
              { id: "t-marches", label: "", repere: "marches" },
              { id: "t-sauts", label: "", repere: "sauts", status: "caution" },
              { id: "t-absent", label: "Absent", repere: "inconnu" },
            ],
          },
          {
            title: "Retour au calme",
            steps: [{ id: "souffle", label: "Souffle", dose: { reps: 3 } }],
          },
        ],
      },
    ],
  };
  const releves = async () =>
    (await db.journal.toArray()).filter((e) => e.kind === "releve" && !e.removed);

  test("échauffement → test → étape ordinaire : en-tête du bilan, relevé écrit", async () => {
    await mountAt("/seance/b/go", "[data-testid=where]", { bundle: bilan });
    expect(where()).toBe("Échauffement · 1 / 5 · Cercles");
    await tap("[data-testid=primary]");
    expect(w.get("[data-testid=where]").text()).toBe("Bilan · Force");
    expect(w.get("[data-testid=test-position]").text()).toBe("1 / 2");
    expect(w.findAll("[data-testid=track] li")).toHaveLength(2);
    expect(w.get("[data-testid=name]").text()).toBe("Quelle marche ?");
    expect(w.get<HTMLButtonElement>("[data-testid=primary]").element.disabled).toBe(true);
    await w.findAll("input[type=radio]")[2]!.setValue();
    await tap("[data-testid=primary]");
    await vi.waitFor(async () =>
      expect(await releves()).toMatchObject([{ repere: "marches", value: 2 }]),
    );
    expect(w.get("[data-testid=test-position]").text()).toBe("2 / 2");
    // Test chiffré : « Passer », puis le test absent du bundle se joue comme une étape « Fait ».
    await tap("[data-testid=action-skip]");
    expect(w.find("[data-testid=test-position]").exists()).toBe(false);
    expect(where()).toBe("Tests · 4 / 5 · Absent");
    expect(w.get("[data-testid=primary]").text()).toBe("Fait");
    await tap("[data-testid=primary]");
    expect(where()).toBe("Retour au calme · 5 / 5 · Souffle");
  });

  test("échelle des versions : la version de la dernière fois est marquée et choisie", async () => {
    const echelle = {
      ...marches,
      paliers: ["A", "B", "C", "D"],
      images: ["a.png", "b.png", "c.png", "d.png"],
    };
    const b: Bundle = { ...bilan, reperes: [echelle, sauts] };
    await mountAt("/seance/b/go", "[data-testid=where]", {
      bundle: b,
      journal: [
        {
          kind: "releve",
          id: "releve-2026-11-16-marches",
          date: "2026-11-16",
          repere: "marches",
          label: "Marches",
          value: 3,
          text: "C",
          unit: "palier",
        },
      ],
    });
    await tap("[data-testid=primary]");
    expect(w.get("[data-testid=ladder]").text()).toContain("La dernière fois");
    expect(w.get<HTMLButtonElement>("[data-testid=primary]").element.disabled).toBe(false);
  });

  test("passer l'étape d'avant un test : pas de bandeau « Annuler » sur l'écran du test", async () => {
    await mountAt("/seance/b/go", "[data-testid=where]", { bundle: bilan });
    await tap("[data-testid=action-skip]");
    expect(w.get("[data-testid=where]").text()).toBe("Bilan · Force");
    expect(w.find("[data-testid=skip-banner]").exists()).toBe(false);
    await tap("[data-testid=action-skip]");
    expect(w.find("[data-testid=skip-banner]").exists()).toBe(false);
  });

  /** Joue le bilan jusqu'à l'écran de fin : test 1 validé (haute), test 2 passé. */
  async function playBilan() {
    await mountAt("/seance/b/go", "[data-testid=where]", {
      bundle: bilan,
      journal: [
        {
          kind: "releve",
          id: "releve-2026-11-16-marches",
          date: "2026-11-16",
          repere: "marches",
          label: "Marches",
          value: 1,
          text: "Basse",
          unit: "palier",
        },
      ],
    });
    await tap("[data-testid=primary]");
    await w.findAll("input[type=radio]")[2]!.setValue();
    await tap("[data-testid=primary]");
    await tap("[data-testid=action-skip]");
    await tap("[data-testid=primary]");
    await tap("[data-testid=primary]");
    await vi.waitFor(() => expect(w.find("[data-testid=bilan-end]").exists()).toBe(true));
  }

  test("fin : ce qui a changé et passés, entrée écrite avant « Terminer », pas de fête", async () => {
    await playBilan();
    expect(w.get("[data-testid=bilan-changed]").text()).toContain("Basse → Haute");
    expect(w.get("[data-testid=bilan-skipped]").text()).toContain("Sauts");
    expect(w.find("[data-testid=bilan-first]").exists()).toBe(false);
    expect(w.find("[data-testid=bilan-same]").exists()).toBe(false);
    expect(await seances()).toHaveLength(1);
    expect(await db.session.get("current")).toBeDefined();
    await tap("[data-testid=bilan-done]");
    await vi.waitFor(async () => expect(await db.session.get("current")).toBeUndefined());
    expect(await seances()).toHaveLength(1);
    expect(useCelebrationStore().entryId).toBeNull();
  });

  test("note ajoutée sur l'écran de fin : gardée après « Terminer »", async () => {
    await playBilan();
    await tap("[data-testid=bilan-note]");
    await vi.waitFor(() => expect(document.querySelector("textarea")).not.toBeNull());
    const area = document.querySelector("textarea")!;
    area.value = "Fatigué ce matin";
    area.dispatchEvent(new Event("input"));
    await click(byText("Enregistrer"));
    await vi.waitFor(async () =>
      expect((await seances())[0]).toMatchObject({ note: "Fatigué ce matin" }),
    );
    await tap("[data-testid=bilan-done]");
    await vi.waitFor(async () => expect(await db.session.get("current")).toBeUndefined());
    expect((await seances())[0]).toMatchObject({ note: "Fatigué ce matin" });
    expect(await seances()).toHaveLength(1);
  });

  test("« Précédent » puis correction : le choix validé est remis, le relevé remplacé", async () => {
    await mountAt("/seance/b/go", "[data-testid=where]", { bundle: bilan });
    await tap("[data-testid=primary]");
    await w.findAll("input[type=radio]")[1]!.setValue();
    await tap("[data-testid=primary]");
    await tap("[data-testid=action-back]");
    expect(w.get("[data-testid=test-position]").text()).toBe("1 / 2");
    const radios = w.findAll<HTMLInputElement>("input[type=radio]");
    expect(radios[1]!.element.checked).toBe(true);
    await radios[2]!.setValue();
    await tap("[data-testid=primary]");
    await vi.waitFor(async () =>
      expect(await releves()).toMatchObject([{ repere: "marches", value: 2 }]),
    );
  });

  test("`caution` sur un test : l'avertissement dans le pied ; menu sans « Ajuster la dose »", async () => {
    localStorage.setItem("ajuster-doses", "true");
    await mountAt("/seance/b/go", "[data-testid=where]", { bundle: bilan });
    await tap("[data-testid=primary]");
    await tap("[data-testid=action-skip]");
    expect(w.get("footer [data-testid=caution]").text()).toContain("Passer à la moindre douleur");
    await tap("[aria-label='Menu de la séance']");
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid=player-menu]")).not.toBeNull(),
    );
    expect(byText("Ajuster la dose")).toBeUndefined();
  });
});

describe("bilan de départ : partie 2", () => {
  const base = { how: [], every: 1, depart: true as const, part: "souplesse" as const };
  const bundleDepart: Bundle = {
    ...bundle,
    reperes: [
      {
        ...base,
        slug: "demo-genou",
        kind: "palier",
        label: "Genou",
        order: 1,
        paliers: ["A", "B"],
      },
      { ...base, slug: "demo-dos", kind: "nombre", label: "Dos", order: 2, paliers: [5, 10] },
    ],
    seances: [
      ...bundle.seances,
      {
        slug: "echauffe",
        title: "Échauffement",
        depart: true,
        phases: [
          {
            title: "Échauffement",
            steps: [{ id: "cercles", label: "Cercles", dose: { reps: 5 } }],
          },
        ],
      },
    ],
  };
  const play = () =>
    mountAt("/seance/echauffe/go", "[data-testid=where]", {
      bundle: bundleDepart,
      depart: true,
    });

  test("échauffement, un test fait, un test passé : relevés écrits, retour au bilan, sans fin de bilan", async () => {
    await play();
    expect(where()).toBe("Échauffement · 1 / 3 · Cercles");
    await tap("[data-testid=primary]");
    expect(w.get("[data-testid=where]").text()).toBe("Bilan · Souplesse");
    await w.findAll("input[type=radio]")[1]!.setValue();
    await tap("[data-testid=primary]");
    // « Passer » : aucun bandeau « Annuler », mais un relevé « passé ».
    await tap("[data-testid=action-skip]");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("depart"));
    expect(w.find("[data-testid=bilan-end]").exists()).toBe(false);
    const written = (await db.journal.toArray()).filter((e) => e.kind === "releve" && !e.removed);
    expect(written).toHaveLength(2);
    expect(written).toContainEqual(expect.objectContaining({ repere: "demo-genou", value: 1 }));
    expect(written).toContainEqual(
      expect.objectContaining({ repere: "demo-dos", value: 0, mode: "passe" }),
    );
    expect(await db.session.count()).toBe(0);
  });

  test("fin lancée depuis le bilan : retour arrière, l'historique n'est pas doublé", async () => {
    await mountAt("/seance/echauffe/go", "[data-testid=where]", {
      bundle: bundleDepart,
      depart: true,
      before: ["/suivi/depart"],
    });
    const back = vi.spyOn(router, "back");
    const replace = vi.spyOn(router, "replace");
    await tap("[data-testid=primary]");
    await w.findAll("input[type=radio]")[1]!.setValue();
    await tap("[data-testid=primary]");
    await tap("[data-testid=action-skip]");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("depart"));
    expect(back).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();
  });

  test("« Passer » : pas de bandeau « Annuler »", async () => {
    await play();
    await tap("[data-testid=primary]");
    await tap("[data-testid=action-skip]");
    expect(w.find("[data-testid=skip-banner]").exists()).toBe(false);
  });
});

describe("voix (lot 24)", () => {
  const speak = vi.fn();
  const cancel = vi.fn();
  const said = () => speak.mock.calls.map(([u]) => (u as { text: string }).text);
  beforeEach(() => {
    speak.mockReset();
    cancel.mockReset();
    vi.stubGlobal("speechSynthesis", {
      getVoices: () => [{ lang: "fr_FR", localService: true }],
      speak,
      cancel,
    });
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        constructor(public text: string) {}
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  test("coupée : rien n'est dit", async () => {
    await mountAt("/seance/leger/go", "[data-testid=where]");
    await tap("[data-testid=primary]");
    expect(speak).not.toHaveBeenCalled();
  });

  test("allumée : l'exercice se dit une fois ; le menu fait taire, sans répéter après", async () => {
    localStorage.setItem("voix", "true");
    await mountAt("/seance/leger/go", "[data-testid=where]");
    expect(said()).toHaveLength(1);
    expect(said()[0]).toContain(w.get("[data-testid=name]").text());
    cancel.mockReset();
    await tap("[aria-label='Menu de la séance']");
    expect(cancel).toHaveBeenCalled();
    expect(said()).toHaveLength(1);
  });

  test("synthèse qui jette : la séance avance et s'enregistre", async () => {
    localStorage.setItem("voix", "true");
    speak.mockImplementation(() => {
      throw new Error("refus");
    });
    await mountAt("/seance/leger/go", "[data-testid=where]");
    await tap("[data-testid=primary]");
    await tap("[data-testid=primary]");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    expect(await seances()).toHaveLength(1);
  });
});
