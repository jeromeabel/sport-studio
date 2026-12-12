// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory, type RouterHistory } from "vue-router";
import { createTrackedHistory } from "../../test/memory-history";
import type { Bundle } from "../../domain/bundle";
import { imprevuId, type JournalEntry } from "../../domain/journal";
import { bundleFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import OtherView from "./OtherView.vue";

const bundle: Bundle = {
  ...bundleFixture,
  seances: bundleFixture.seances.map((s) =>
    s.slug === "renfo"
      ? { ...s, minutes: 30 }
      : s.slug === "mixte"
        ? { ...s, variantOf: "renfo", minutes: 15 }
        : s,
  ),
};

async function mountView(
  today = "2026-11-23",
  b: Bundle = bundle,
  db = makeDb(crypto.randomUUID()),
  url = "/autre",
  history: RouterHistory = createMemoryHistory(),
  before: string[] = [],
) {
  appDeps.db = db;
  appDeps.today = () => today;
  await db.bundle.put({ id: "current", bundle: b, importedAt: "2026-11-01T08:00:00.000Z" });
  setActivePinia(createPinia());
  const store = useAppStore();
  await store.load();
  const router = makeRouter(history);
  for (const p of before) await router.push(p);
  await router.push(url);
  await router.isReady();
  const w = mount(OtherView, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return { w, store, router };
}

/** Renfo prévue lundi, déjà remplacée par Mixte. */
const replacedByMixte: JournalEntry = {
  kind: "imprevu",
  id: imprevuId("2026-11-23", "renfo"),
  date: "2026-11-23",
  seance: "renfo",
  choice: "replaced",
  replacement: "mixte",
};

const choice = (w: Awaited<ReturnType<typeof mountView>>["w"], text: string) =>
  w.findAll("[data-testid=choice]").find((c) => c.text().includes(text))!;

describe("OtherView", () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = "";
  });

  test("titre, contexte, sections et bouton", async () => {
    const { w } = await mountView();
    expect(w.get("h1").text()).toBe("Faire autre chose");
    expect(w.get("[data-testid=sub]").text()).toBe("Aujourd'hui, à la place de Renfo (30 min)");
    const heads = w.findAll("h2").map((h) => h.text());
    // Lot 14d : une section vide ne garde pas son titre (« Récents et favoris » sans rien dessous).
    expect(heads).toEqual(["Plus court", "Tout"]);
    expect(w.text()).toContain("Ajouter une activité");
  });

  test("lien de retour : « Accueil » aujourd'hui, le jour vers la page d'un autre jour", async () => {
    const today = (await mountView()).w.get("[data-testid=back]");
    expect(today.text()).toContain("Accueil");
    expect(today.attributes("href")).toBe("/");
    const { w } = await mountView("2026-11-23", bundle, undefined, "/autre?date=2026-11-20");
    const back = w.get("[data-testid=back]");
    expect(back.text()).toContain("Vendredi 20");
    expect(back.attributes("href")).toBe("/jour/2026-11-20");
  });

  test("sans variante : pas de « Plus court »", async () => {
    const { w } = await mountView("2026-11-23", {
      ...bundle,
      seances: bundle.seances.map((s) => ({ ...s, variantOf: undefined })),
    });
    expect(w.findAll("h2").map((h) => h.text())).not.toContain("Plus court");
  });

  test("sans séance prévue : pas de contexte, pas de replaces", async () => {
    const { w, store, router } = await mountView("2026-11-24"); // mardi
    expect(w.find("[data-testid=sub]").exists()).toBe(false);
    await choice(w, "Marche").trigger("click");
    await flushPromises();
    document.body.querySelectorAll("button").forEach((b) => {
      if (b.textContent?.includes("C'est fait")) b.click();
    });
    await flushPromises();
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    expect("replaces" in store.journal[0]!).toBe(false);
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
  });

  test("séance → route seance avec replaces", async () => {
    const { w, router } = await mountView();
    await choice(w, "Mixte").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("seance");
    expect(router.currentRoute.value.params.slug).toBe("mixte");
    expect(router.currentRoute.value.query.replaces).toBe("renfo");
  });

  test("activité : feuille, « C'est fait » écrit l'entrée avec replaces puis accueil", async () => {
    const { w, store, router } = await mountView();
    await choice(w, "Marche").trigger("click");
    await flushPromises();
    expect(document.body.querySelector("[data-testid=activity-sheet]")).not.toBeNull();
    [...document.body.querySelectorAll("button")]
      .find((b) => b.textContent?.includes("C'est fait"))!
      .click();
    await flushPromises();
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    const e = store.journal[0]!;
    expect(e).toMatchObject({
      kind: "activity",
      label: "Marche",
      activity: "marche",
      replaces: "renfo",
    });
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
  });

  test("séance déjà remplacée (imprévu replaced) : replaces = slug de la séance prévue, pas son titre", async () => {
    const db = makeDb(crypto.randomUUID());
    await db.journal.put(replacedByMixte);
    const { w, store, router } = await mountView("2026-11-23", bundle, db);
    expect(w.get("[data-testid=sub]").text()).toBe("Aujourd'hui, à la place de Renfo (30 min)");
    await choice(w, "Marche").trigger("click");
    await flushPromises();
    [...document.body.querySelectorAll("button")]
      .find((b) => b.textContent?.includes("C'est fait"))!
      .click();
    await flushPromises();
    await vi.waitFor(() => expect(store.journal.some((e) => e.kind === "activity")).toBe(true));
    expect(store.journal.find((e) => e.kind === "activity")).toMatchObject({ replaces: "renfo" });
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
  });

  test("séance retirée (« Pas aujourd'hui ») : le choix prend encore sa place", async () => {
    const db = makeDb(crypto.randomUUID());
    const dropped: JournalEntry = {
      kind: "imprevu",
      id: imprevuId("2026-11-23", "renfo"),
      date: "2026-11-23",
      seance: "renfo",
      choice: "dropped",
    };
    await db.journal.put(dropped);
    const { w } = await mountView("2026-11-23", bundle, db);
    expect(w.get("[data-testid=sub]").text()).toBe("Aujourd'hui, à la place de Renfo (30 min)");
  });

  test("durée de la séance remplacée absente du bundle : la dernière durée du journal", async () => {
    const past: JournalEntry = {
      kind: "seance",
      id: "s-old",
      date: "2026-11-16",
      startedAt: "2026-11-16T10:00:00.000Z",
      seance: "renfo",
      durationSec: 1500,
      note: "",
      steps: [],
    } as JournalEntry;
    for (const extra of [[], [replacedByMixte]]) {
      const db = makeDb(crypto.randomUUID());
      await db.journal.bulkPut([past, ...extra]);
      const { w } = await mountView("2026-11-23", bundleFixture, db);
      expect(w.get("[data-testid=sub]").text()).toBe("Aujourd'hui, à la place de Renfo (25 min)");
      w.unmount();
    }
  });

  test("séance déjà remplacée : choisir une séance part avec ?replaces=<slug>", async () => {
    const db = makeDb(crypto.randomUUID());
    await db.journal.put(replacedByMixte);
    const { w, router } = await mountView("2026-11-23", bundle, db);
    await choice(w, "Tout en pause").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("seance");
    expect(router.currentRoute.value.query.replaces).toBe("renfo");
  });

  test("activité libre : libellé puis même feuille", async () => {
    const { w, store } = await mountView();
    await w
      .findAll("button")
      .find((b) => b.text().includes("Ajouter une activité"))!
      .trigger("click");
    await w.get("input[type=text]").setValue("Yoga");
    await w.get("form").trigger("submit");
    await flushPromises();
    [...document.body.querySelectorAll("button")]
      .find((b) => b.textContent?.includes("C'est fait"))!
      .click();
    await flushPromises();
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    expect(store.journal[0]).toMatchObject({ label: "Yoga", replaces: "renfo" });
  });

  test("activité libre au nom connu : garde l'activité", async () => {
    const { w, store } = await mountView();
    await w
      .findAll("button")
      .find((b) => b.text().includes("Ajouter une activité"))!
      .trigger("click");
    await w.get("input[type=text]").setValue("Vélo");
    await w.get("form").trigger("submit");
    await flushPromises();
    [...document.body.querySelectorAll("button")]
      .find((b) => b.textContent?.includes("C'est fait"))!
      .click();
    await flushPromises();
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    expect(store.journal[0]).toMatchObject({ label: "Vélo", activity: "velo" });
  });

  test("activité libre sans nom : message, pas de feuille ; le message part une fois nommée", async () => {
    const { w } = await mountView();
    await w
      .findAll("button")
      .find((b) => b.text().includes("Ajouter une activité"))!
      .trigger("click");
    await w.get("input[type=text]").setValue("   ");
    await w.get("form").trigger("submit");
    await flushPromises();
    const msg = w.get("[data-testid=free-error]");
    expect(msg.text()).toBe("Donne un nom à l'activité.");
    expect(msg.attributes("role")).toBe("alert");
    expect(document.body.querySelector("[data-testid=activity-sheet]")).toBeNull();
    await w.get("input[type=text]").setValue("Yoga");
    expect(w.find("[data-testid=free-error]").exists()).toBe(false);
  });

  test("jour passé : contexte « Lundi 23, à la place de Renfo »", async () => {
    const { w } = await mountView("2026-11-26", bundle, undefined, "/autre?date=2026-11-23");
    expect(w.get("[data-testid=sub]").text()).toBe("Lundi 23, à la place de Renfo (30 min)");
  });

  test("jour passé : activité enregistrée datée du jour vu avec replaces, retour /jour/:date", async () => {
    const { w, store, router } = await mountView(
      "2026-11-26",
      bundle,
      undefined,
      "/autre?date=2026-11-23",
    );
    await choice(w, "Marche").trigger("click");
    await flushPromises();
    [...document.body.querySelectorAll("button")]
      .find((b) => b.textContent?.includes("C'est fait"))!
      .click();
    await flushPromises();
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    expect(store.journal[0]).toMatchObject({
      kind: "activity",
      date: "2026-11-23",
      label: "Marche",
      replaces: "renfo",
    });
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("day"));
    expect(router.currentRoute.value.params.date).toBe("2026-11-23");
  });

  test("jour à venir : aucune activité proposée", async () => {
    const { w } = await mountView("2026-11-17", bundle, undefined, "/autre?date=2026-11-23");
    expect(w.get("[data-testid=sub]").text()).toBe("Lundi 23, à la place de Renfo (30 min)");
    const names = w.findAll("[data-testid=choice]").map((c) => c.text());
    expect(names.length).toBeGreaterThan(0);
    expect(names.some((n) => n.includes("Marche"))).toBe(false);
    expect(w.text()).not.toContain("Ajouter une activité");
  });

  test("séance choisie : /seance/:slug?date=…&replaces=…", async () => {
    const { w, router } = await mountView(
      "2026-11-26",
      bundle,
      undefined,
      "/autre?date=2026-11-23",
    );
    await choice(w, "Mixte").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("seance");
    expect(router.currentRoute.value.params.slug).toBe("mixte");
    expect(router.currentRoute.value.query).toEqual({ date: "2026-11-23", replaces: "renfo" });
  });

  test("jour passé sans séance prévue : séance choisie avec autre=1, sans replaces", async () => {
    const { w, router } = await mountView(
      "2026-11-26",
      bundle,
      undefined,
      "/autre?date=2026-11-24", // mardi : rien de prévu
    );
    await choice(w, "Mixte").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({ date: "2026-11-24", autre: "1" });
  });

  test("jour à venir sans élément principal : rien à remplacer, aucune séance", async () => {
    const { w } = await mountView("2026-11-23", bundle, undefined, "/autre?date=2026-11-26"); // jeudi
    expect(w.text()).toContain("Rien à remplacer ce jour-là.");
    expect(w.findAll("[data-testid=choice]")).toHaveLength(0);
    expect(w.find("[data-testid=chip-favoris]").exists()).toBe(false);
    expect(w.text()).not.toContain("Ajouter une activité");
  });

  describe("jour à activité principale (karaté le mercredi)", () => {
    const karate: Bundle = {
      ...bundle,
      programme: {
        ...bundle.programme!,
        schedule: bundle.programme!.schedule.map((w) => ({
          ...w,
          days: {
            ...w.days,
            mer: { items: [{ activity: "karate", label: "Karaté", main: true }] },
          },
        })),
      },
    };
    const WED = "2026-11-25";
    const karateDone: JournalEntry = {
      kind: "activity",
      id: "k1",
      date: WED,
      activity: "karate",
      label: "Karaté",
      updatedAt: "2026-11-25T18:00:00.000Z",
    } as JournalEntry;

    const group = (w: Awaited<ReturnType<typeof mountView>>["w"], title: string) =>
      w.findAll("section").find((s) => s.find("h2").exists() && s.find("h2").text() === title)!;

    async function save() {
      await flushPromises();
      [...document.body.querySelectorAll("button")]
        .find((b) => b.textContent?.includes("C'est fait"))!
        .click();
      await flushPromises();
    }

    test("aujourd'hui : sections Ajouter puis À la place de Karaté, pas de « rien »", async () => {
      const { w } = await mountView(WED, karate);
      expect(w.findAll("h2").map((h) => h.text())).toEqual(["Ajouter", "À la place de Karaté"]);
      expect(w.find("[data-testid=nothing]").exists()).toBe(false);
      expect(w.find("[data-testid=chip-favoris]").exists()).toBe(true);
      expect(w.text()).toContain("Ajouter une activité");
    });

    test("Ajouter → Marche : entrée sans replaces", async () => {
      const { w, store } = await mountView(WED, karate);
      const add = group(w, "Ajouter");
      await add
        .findAll("[data-testid=choice]")
        .find((c) => c.text().includes("Marche"))!
        .trigger("click");
      await save();
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      expect(store.journal[0]).toMatchObject({ kind: "activity", activity: "marche" });
      expect("replaces" in store.journal[0]!).toBe(false);
    });

    test("À la place → Vélo : entrée replaces = « karate »", async () => {
      const { w, store } = await mountView(WED, karate);
      const rep = group(w, "À la place de Karaté");
      const names = rep.findAll("[data-testid=choice]").map((c) => c.text());
      expect(names.some((n) => n.includes("Karaté"))).toBe(false);
      await rep
        .findAll("[data-testid=choice]")
        .find((c) => c.text().includes("Marche"))!
        .trigger("click");
      await save();
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      expect(store.journal[0]).toMatchObject({ activity: "marche", replaces: "karate" });
    });

    test("saisie libre : s'ajoute, sans replaces", async () => {
      const { w, store } = await mountView(WED, karate);
      await w
        .findAll("button")
        .find((b) => b.text().includes("Ajouter une activité"))!
        .trigger("click");
      await w.get("input[type=text]").setValue("Yoga");
      await w.get("form").trigger("submit");
      await save();
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      expect("replaces" in store.journal[0]!).toBe(false);
    });

    test("À la place → séance : /seance/x?replaces=karate", async () => {
      const { w, router } = await mountView(WED, karate);
      const rep = group(w, "À la place de Karaté");
      await rep
        .findAll("[data-testid=choice]")
        .find((c) => c.text().includes("Mixte"))!
        .trigger("click");
      await flushPromises();
      expect(router.currentRoute.value.params.slug).toBe("mixte");
      expect(router.currentRoute.value.query).toEqual({ replaces: "karate" });
    });

    test("Ajouter → séance : sans replaces", async () => {
      const { w, router } = await mountView(WED, karate);
      const add = group(w, "Ajouter");
      await add
        .findAll("[data-testid=choice]")
        .find((c) => c.text().includes("Mixte"))!
        .trigger("click");
      await flushPromises();
      expect(router.currentRoute.value.query).toEqual({});
    });

    test("karaté déjà fait : seulement Ajouter", async () => {
      const db = makeDb(crypto.randomUUID());
      await db.journal.put(karateDone);
      const { w } = await mountView(WED, karate, db);
      expect(w.findAll("h2").map((h) => h.text())).toEqual(["Ajouter"]);
    });

    test("karaté à venir : séances seulement, sous À la place", async () => {
      const { w } = await mountView("2026-11-23", karate, undefined, `/autre?date=${WED}`);
      expect(w.findAll("h2").map((h) => h.text())).toEqual(["À la place de Karaté"]);
      const names = w.findAll("[data-testid=choice]").map((c) => c.text());
      expect(names.length).toBeGreaterThan(0);
      expect(names.some((n) => n.includes("Marche"))).toBe(false);
      expect(w.find("[data-testid=nothing]").exists()).toBe(false);
      expect(w.text()).not.toContain("Ajouter une activité");
    });

    test("accueil → autre → enregistrer → retour : accueil, pas « Autre chose »", async () => {
      const history = createTrackedHistory();
      const { w, router } = await mountView(WED, karate, undefined, "/autre", history, ["/"]);
      await w
        .findAll("[data-testid=choice]")
        .find((c) => c.text().includes("Marche"))!
        .trigger("click");
      await save();
      await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
      expect(history.state.back).toBeNull();
    });
  });

  test("puce Favoris filtre", async () => {
    localStorage.setItem("favoris", JSON.stringify(["mixte"]));
    const { w } = await mountView();
    const chip = w.get("[data-testid=chip-favoris]");
    expect(chip.attributes("aria-pressed")).toBe("false");
    for (const c of ["rounded-lg", "min-h-12", "border-border-strong"]) {
      expect(chip.classes()).toContain(c);
    }
    expect(chip.classes()).not.toContain("rounded-full");
    await chip.trigger("click");
    expect(chip.attributes("aria-pressed")).toBe("true");
    const names = w.findAll("[data-testid=choice]").map((c) => c.text());
    expect(names.length).toBeGreaterThan(0);
    expect(names.every((n) => n.includes("Mixte"))).toBe(true);
  });
});
