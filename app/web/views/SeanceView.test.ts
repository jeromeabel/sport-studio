// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import { imprevuId, type JournalEntry } from "../../domain/journal";
import { bundleFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import { useUndoStore } from "../stores/undo";
import SeanceView from "./SeanceView.vue";

const conseil = (id: string, source: "moi" | "soignant" | "coach", date: string) => ({
  id,
  source,
  date,
  anchor: { seance: "renfo" },
  text: `texte ${id}`,
});

async function mountSeance(
  url: string,
  conseils: (typeof bundleFixture)["conseils"] = [],
  today = "2026-11-23", // lundi, semaine 4
  journal: JournalEntry[] = [],
  bundle: typeof bundleFixture = bundleFixture,
) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => today;
  await db.bundle.put({
    id: "current",
    bundle: { ...bundle, conseils },
    importedAt: "2026-11-01T08:00:00.000Z",
  });
  if (journal.length) await db.journal.bulkPut(journal);
  setActivePinia(createPinia());
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push(url);
  await router.isReady();
  const w = mount(SeanceView, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

const startButtons = (w: Awaited<ReturnType<typeof mountSeance>>) =>
  w.findAll("button").filter((b) => b.text() === "Commencer");

describe("SeanceView", () => {
  test("lien « Accueil » en tête", async () => {
    const w = await mountSeance("/seance/renfo");
    const back = w.get("[data-testid=back]");
    expect(back.text()).toContain("Accueil");
    expect(back.attributes("href")).toBe("/");
    expect(back.classes()).toContain("size-12"); // lot 14d : bouton d'icône de 48 px, libellé en sr-only
  });

  test("autre jour : retour nommé vers la page du jour", async () => {
    const w = await mountSeance("/seance/renfo?date=2026-11-25");
    const back = w.get("[data-testid=back]");
    expect(back.text()).toContain("Mercredi 25");
    expect(back.text()).not.toContain("Accueil");
    expect(back.attributes("href")).toBe("/jour/2026-11-25");
    expect(back.classes()).toContain("size-12"); // lot 14d : bouton d'icône de 48 px, libellé en sr-only
  });

  test("jour affiché = aujourd'hui : Commencer", async () => {
    expect(startButtons(await mountSeance("/seance/renfo?date=2026-11-23"))).toHaveLength(1);
    expect(startButtons(await mountSeance("/seance/renfo"))).toHaveLength(1);
  });

  test("jour où la séance est au journal : rangée vers ce qui a été fait", async () => {
    const entry: JournalEntry = {
      kind: "seance",
      id: "s1",
      date: "2026-11-23",
      startedAt: "2026-11-23T08:00:00",
      seance: "renfo",
      durationSec: 600,
      note: "",
      steps: [{ id: "pompe", label: "Pompe", state: "done" }],
    };
    const w = await mountSeance("/seance/renfo?date=2026-11-23", [], "2026-11-23", [entry]);
    const row = w.get("[data-testid=seance-logged]");
    expect(row.attributes("href")).toBe("/jour/2026-11-23/entree/s1");
    const other = await mountSeance("/seance/renfo?date=2026-11-30", [], "2026-11-23", [entry]);
    expect(other.find("[data-testid=seance-logged]").exists()).toBe(false);
  });

  test("tours de la semaine affichée dans la fiche", async () => {
    const four: typeof bundleFixture = {
      ...bundleFixture,
      seances: bundleFixture.seances.map((s) =>
        s.slug === "renfo"
          ? {
              ...s,
              phases: s.phases.map((p) => ({ ...p, rounds: { count: 3, between: 0, rest: 60 } })),
            }
          : s,
      ),
      programme: {
        ...bundleFixture.programme!,
        schedule: bundleFixture.programme!.schedule.map((w) =>
          w.week === 4 ? { ...w, rounds: { renfo: { pompes: 4 } } } : w,
        ),
      },
    };
    const text = async (date: string) =>
      (await mountSeance(`/seance/renfo?date=${date}`, [], "2026-11-23", [], four))
        .get("[data-testid=phase-rounds]")
        .text();
    expect(await text("2026-11-23")).toContain("4 tours");
    expect(await text("2026-11-16")).toContain("3 tours");
  });

  test("toucher un exercice ouvre sa fiche ; Suiv. parcourt la séance, fermer revient à la liste", async () => {
    const w = await mountSeance("/seance/renfo?date=2026-11-23");
    const page = document.body;
    const at = (id: string) => page.querySelector<HTMLElement>(`[data-testid=${id}]`);
    const router = w.vm.$router;
    const rows = w.findAll("[data-testid=step-open]");
    expect(rows.length).toBeGreaterThan(1);
    expect(at("hints")).toBeNull();

    await rows[0]!.trigger("click");
    await vi.waitFor(() => expect(at("guide-position")?.textContent).toBe(`1 / ${rows.length}`));
    expect(at("action-back")!.hasAttribute("disabled")).toBe(true);
    at("guide-next")!.click();
    await vi.waitFor(() => expect(at("guide-position")?.textContent).toBe(`2 / ${rows.length}`));

    at("hints-close")!.click();
    await vi.waitFor(() => expect(at("hints")).toBeNull());
    expect(router.currentRoute.value.fullPath).toBe("/seance/renfo?date=2026-11-23");
    w.unmount();
  });

  test("fiche ouverte à froid : fermer enlève seulement l'exercice de l'adresse", async () => {
    const w = await mountSeance("/seance/renfo");
    const id = (w.findAll("[data-testid=step-open]")[0]!.attributes("href") ?? "").split("=")[1];
    w.unmount();
    const cold = await mountSeance(`/seance/renfo?lire=1&exercice=${id}`);
    document.querySelector<HTMLElement>("[data-testid=hints-close]")!.click();
    await vi.waitFor(() =>
      expect(cold.vm.$router.currentRoute.value.fullPath).toBe("/seance/renfo?lire=1"),
    );
    cold.unmount();
  });

  test("ouverte du programme (`lire=1`) : fiche à relire, pas de Commencer", async () => {
    const w = await mountSeance("/seance/renfo?lire=1");
    expect(startButtons(w)).toHaveLength(0);
    expect(w.find("[data-testid=seance-foot]").exists()).toBe(false);
  });

  test("autre jour : pas de Commencer (le journal serait daté d'aujourd'hui)", async () => {
    const w = await mountSeance("/seance/renfo?date=2026-11-24");
    expect(startButtons(w)).toHaveLength(0);
    expect(w.findAll("[data-size=primary-action]")).toHaveLength(0);
    expect(w.findAll("[data-testid=step]").length).toBeGreaterThan(0);
  });

  test("conseils de séance : trois au plus, avant Commencer", async () => {
    const w = await mountSeance("/seance/renfo?date=2026-11-23", [
      conseil("a", "soignant", "2026-11-20"),
      conseil("b", "moi", "2026-11-10"),
      conseil("c", "coach", "2026-11-12"),
      conseil("d", "coach", "2026-11-01"),
      { ...conseil("e", "moi", "2026-11-01"), anchor: { exercice: "pompe" } },
    ]);
    const lines = w.findAll("[data-testid=conseil]");
    expect(lines.map((l) => l.text())).toEqual([
      "Soignant · 20/11 texte a",
      "Moi texte b",
      "Coach texte c",
    ]);
    const html = w.html();
    expect(html.indexOf('data-testid="conseil"')).toBeLessThan(html.indexOf("Commencer"));
  });

  test("réglage « Conseils » coupé : aucune ligne", async () => {
    localStorage.setItem(
      "conseils",
      JSON.stringify({ all: false, moi: true, soignant: true, coach: true }),
    );
    const w = await mountSeance("/seance/renfo?date=2026-11-23", [
      conseil("a", "moi", "2026-11-10"),
    ]);
    expect(w.find("[data-testid=conseil]").exists()).toBe(false);
    localStorage.clear();
  });

  test("replaces : Commencer plein + « La prévoir aujourd'hui » contour", async () => {
    const w = await mountSeance("/seance/mixte?replaces=renfo");
    const plan = w.findAll("button").find((b) => b.text() === "La prévoir aujourd'hui")!;
    expect(plan.attributes("data-variant")).toBe("outline");
    expect(startButtons(w)[0]!.attributes("data-variant")).toBe("default");
    await plan.trigger("click");
    await flushPromises();
    const store = useAppStore();
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    expect(store.journal[0]).toMatchObject({
      seance: "renfo",
      choice: "replaced",
      replacement: "mixte",
    });
    await vi.waitFor(() => expect(w.vm.$route.name).toBe("home"));
  });

  test("replaces=karate (activité) : pas de « La prévoir aujourd'hui »", async () => {
    const w = await mountSeance("/seance/mixte?replaces=karate");
    expect(w.text()).not.toContain("La prévoir");
    expect(startButtons(w)[0]!.attributes("data-variant")).toBe("default");
  });

  test("replaces=marche, séance principale du jour nommée « marche » : « La prévoir aujourd'hui »", async () => {
    const renfo = bundleFixture.seances.find((s) => s.slug === "renfo")!;
    const programme = bundleFixture.programme!;
    const bundle = {
      ...bundleFixture,
      seances: [...bundleFixture.seances, { ...renfo, slug: "marche", title: "Marche lente" }],
      programme: {
        ...programme,
        schedule: programme.schedule.map((w) => ({
          ...w,
          days: { ...w.days, lun: { items: [{ seance: "marche", main: true }] } },
        })),
      },
    };
    const w = await mountSeance("/seance/mixte?replaces=marche", [], "2026-11-23", [], bundle);
    expect(w.text()).toContain("La prévoir aujourd'hui");
  });

  test("hors programme, replaces=footing (activité) et séance « footing » au bundle : pas de « La prévoir »", async () => {
    const renfo = bundleFixture.seances.find((s) => s.slug === "renfo")!;
    const bundle = {
      ...bundleFixture,
      seances: [...bundleFixture.seances, { ...renfo, slug: "footing", title: "Footing" }],
      programme: null,
    };
    const w = await mountSeance("/seance/mixte?replaces=footing", [], "2026-11-23", [], bundle);
    expect(w.text()).not.toContain("La prévoir");
  });

  test("sans replaces : pas de « La prévoir aujourd'hui »", async () => {
    const w = await mountSeance("/seance/renfo");
    expect(w.text()).not.toContain("La prévoir aujourd'hui");
  });

  const alreadyDone = (w: Awaited<ReturnType<typeof mountSeance>>) =>
    w.findAll("button").find((b) => b.text() === "Fait");
  const full = (w: Awaited<ReturnType<typeof mountSeance>>) =>
    w.findAll('[data-variant="default"]');

  test("séance quick : « Commencer » seul plein, « Fait » en contour la déclare, retour à l'accueil, bandeau prêt", async () => {
    const w = await mountSeance("/seance/bureau");
    expect(startButtons(w)).toHaveLength(1);
    expect(full(w).map((b) => b.text())).toEqual(["Commencer"]);
    const fait = alreadyDone(w)!;
    expect(fait.attributes("data-variant")).toBe("outline");
    expect(fait.classes()).toContain("min-h-12");
    await fait.trigger("click");
    await flushPromises();
    await vi.waitFor(() => expect(useAppStore().journal).toHaveLength(1));
    expect(useAppStore().journal[0]).toMatchObject({
      seance: "bureau",
      status: "declared",
    });
    await vi.waitFor(() => expect(w.vm.$route.name).toBe("home"));
    expect(useUndoStore().current).toMatchObject({
      id: useAppStore().journal[0]!.id,
      text: "Fait",
    });
  });

  test("pied : « Fait » en contour à gauche du bouton plein, une seule rangée", async () => {
    const w = await mountSeance("/seance/bureau");
    const foot = w.get("[data-testid=seance-foot]");
    const ids = foot.findAll("button").map((b) => b.attributes("data-testid"));
    expect(ids).toEqual(["already-done", "seance-start"]);
    expect(foot.get("[data-testid=seance-start]").classes()).toContain("flex-1");
    // Séance courte sur écran haut : le pied reste collé en bas de la page.
    expect(foot.classes()).toContain("mt-auto");
    expect(foot.element.parentElement!.classList.contains("min-h-dvh")).toBe(true);
    expect(foot.findAll('[data-variant="default"]')).toHaveLength(1);
  });

  test("séance quick : « Fait » touché deux fois n'écrit qu'une entrée", async () => {
    const w = await mountSeance("/seance/bureau");
    const fait = alreadyDone(w)!;
    void fait.trigger("click");
    void fait.trigger("click");
    await vi.waitFor(() => expect(w.vm.$route.name).toBe("home"));
    await flushPromises();
    expect(useAppStore().journal).toHaveLength(1);
  });

  test("« Fait » : séance « chaque jour » tant qu'elle n'est pas faite ; jamais la principale ni une séance de la bibliothèque ni un autre jour", async () => {
    const daily = {
      ...bundleFixture,
      seances: bundleFixture.seances.map((s) => (s.slug === "mixte" ? { ...s, daily: true } : s)),
    };
    const w = await mountSeance("/seance/mixte", [], "2026-11-23", [], daily);
    expect(alreadyDone(w)).toBeDefined();
    await alreadyDone(w)!.trigger("click");
    await vi.waitFor(() => expect(useAppStore().journal).toHaveLength(1));
    expect(useUndoStore().current?.text).toBe("Fait");
    w.unmount();

    const done = await mountSeance(
      "/seance/mixte",
      [],
      "2026-11-23",
      [
        {
          kind: "seance",
          id: "d1",
          date: "2026-11-23",
          startedAt: "2026-11-23T08:00:00.000Z",
          seance: "mixte",
          durationSec: 0,
          note: "",
          steps: [],
          status: "declared",
        } as JournalEntry,
      ],
      daily,
    );
    expect(alreadyDone(done)).toBeUndefined();
    // Principale du jour (renfo, lundi) et séance hors du jour : la carte ou le lecteur s'en chargent.
    expect(alreadyDone(await mountSeance("/seance/renfo"))).toBeUndefined();
    expect(alreadyDone(await mountSeance("/seance/mixte"))).toBeUndefined();
    expect(
      alreadyDone(await mountSeance("/seance/mixte?jour=2026-11-24", [], "2026-11-23", [], daily)),
    ).toBeUndefined();
  });

  test("?jour= vaut ?date= : un autre jour, pas de Commencer", async () => {
    const w = await mountSeance("/seance/renfo?jour=2026-11-30");
    expect(startButtons(w)).toHaveLength(0);
  });

  test("Commencer pendant une autre séance : « sera arrêtée », confirmer l'écrit arrêtée et lance la nouvelle", async () => {
    const { buildPlan } = await import("../../domain/player");
    const w = await mountSeance("/seance/renfo");
    const store = useAppStore();
    await appDeps.db.session.put({
      id: "current",
      seance: "mixte",
      date: "2026-11-23",
      week: 4,
      plan: buildPlan({
        bundle: bundleFixture,
        seance: "mixte",
        day: "lun",
        week: 4,
        adjustments: [],
      }),
      state: {
        stepIndex: 1,
        segmentIndex: 0,
        timer: null,
        setsDone: [],
        skipped: [],
        finished: false,
        startedAt: new Date(2026, 10, 23, 7).getTime(),
        pausedAt: null,
        pausedMs: 0,
        endedAt: null,
      },
      lastSeenAt: new Date(2026, 10, 23, 7).getTime(),
    });
    await store.load();
    await flushPromises();
    await startButtons(w)[0]!.trigger("click");
    await flushPromises();
    const dialog = document.querySelector("[data-testid=replace-session]") as HTMLElement;
    expect(dialog.textContent).toContain("« Mixte » sera arrêtée.");
    expect(dialog.textContent).toContain("Ce qui est fait est gardé.");
    (document.querySelector("[data-testid=confirm-replace]") as HTMLElement).click();
    await vi.waitFor(() => expect(w.vm.$route.name).toBe("player"));
    const stopped = store.journal.find((e) => e.kind === "seance" && e.seance === "mixte");
    expect(stopped).toMatchObject({ status: "stopped", date: "2026-11-23" });
    expect(store.session?.seance).toBe("renfo");
  });

  describe("tête illustrée (maquette E5)", () => {
    const typed = {
      ...bundleFixture,
      seances: bundleFixture.seances.map((s) =>
        s.slug === "mixte" ? { ...s, type: "renfo" as const, minutes: 8 } : s,
      ),
    };
    const mountTyped = (url = "/seance/mixte") => mountSeance(url, [], "2026-11-23", [], typed);

    test("couverture sur plaque papier, contrôles ronds de 48 px : retour, Favori ; Imprimer en bas", async () => {
      localStorage.clear();
      const w = await mountTyped();
      const head = w.get("[data-testid=seance-cover]");
      expect(head.classes()).toContain("plate");
      expect(head.find("img").attributes("alt")).toBe("");
      for (const id of ["back", "favorite"]) {
        const c = head.get(`[data-testid=${id}]`).classes();
        expect(c).toContain("size-12");
        expect(c).toContain("rounded-full");
      }
      expect(w.get("[data-testid=print-seance]").text()).toBe("Imprimer");
      expect(head.find("[data-testid=print-seance]").exists()).toBe(false);
      expect(w.get("[data-testid=print-seance]").attributes("href")).toBe(
        "/imprimer/seances?seance=mixte&semaine=4",
      );
      const star = head.get("[data-testid=favorite]");
      expect(star.text()).toBe("Favori");
      expect(star.attributes("aria-pressed")).toBe("false");
      await star.trigger("click");
      expect(star.attributes("aria-pressed")).toBe("true");
      expect(JSON.parse(localStorage.getItem("favoris")!)).toEqual(["mixte"]);
      expect(w.get("h1").text()).toBe("Mixte");
      localStorage.clear();
    });

    test("tuiles : durée et exercices ; pas de matériel inconnu ; un seul bouton plein", async () => {
      const w = await mountTyped();
      expect(w.get("[data-testid=fact-duree]").text()).toBe("Durée8 min");
      expect(w.get("[data-testid=fact-exercices]").text()).toMatch(/^Exercices?\d+$/);
      expect(w.find("[data-testid=fact-materiel]").exists()).toBe(false);
      expect(full(w).map((b) => b.text())).toEqual(["Commencer"]);
    });

    test("matériel dit une seule fois : la ligne complète, ou la tuile", async () => {
      const w = await mountSeance("/seance/materiel");
      const line = w.find("[data-testid=kit]").exists();
      const tile = w.find("[data-testid=fact-materiel]").exists();
      expect([line, tile]).toEqual([true, false]);
    });

    test("sans type : tête simple, pas de couverture ; sans durée : pas de tuile durée", async () => {
      const w = await mountSeance("/seance/renfo");
      expect(w.find("[data-testid=seance-cover]").exists()).toBe(false);
      expect(w.find("[data-testid=fact-duree]").exists()).toBe(false);
      expect(w.get("[data-testid=fact-exercices]").text()).toBe("Exercices2");
    });
  });

  test("séance en cours : « Reprendre » le jour même seulement, pas sur un autre jour", async () => {
    const { buildPlan } = await import("../../domain/player");
    const putSession = async () => {
      const plan = buildPlan({
        bundle: bundleFixture,
        seance: "renfo",
        day: "lun",
        week: 1,
        adjustments: [],
      });
      await appDeps.db.session.put({
        id: "current",
        seance: "renfo",
        date: "2026-11-23",
        week: 1,
        plan,
        state: {
          stepIndex: 0,
          segmentIndex: 0,
          timer: null,
          setsDone: [],
          skipped: [],
          finished: false,
          startedAt: new Date(2026, 10, 23, 9).getTime(),
          pausedAt: null,
          pausedMs: 0,
          endedAt: null,
        },
        lastSeenAt: new Date(2026, 10, 23, 9).getTime(),
      });
      await useAppStore().load();
      await flushPromises();
    };
    const reprendre = (w: Awaited<ReturnType<typeof mountSeance>>) =>
      w.findAll("button").filter((b) => b.text() === "Reprendre");

    const today = await mountSeance("/seance/renfo");
    await putSession();
    expect(reprendre(today)).toHaveLength(1);
    today.unmount();

    const other = await mountSeance("/seance/renfo?date=2026-11-25");
    await putSession();
    expect(reprendre(other)).toHaveLength(0);
    expect(startButtons(other)).toHaveLength(0);
    expect(other.find("[data-testid=not-today]").exists()).toBe(true);
  });

  test("date absente ou invalide : aujourd'hui", async () => {
    expect(startButtons(await mountSeance("/seance/renfo"))).toHaveLength(1);
    expect(startButtons(await mountSeance("/seance/renfo?date=2026-13-45"))).toHaveLength(1);
  });

  test("jour à venir de la semaine 2 : doses de la semaine 2", async () => {
    // Vendredi de la semaine 1 (pompes 3 × 10) ; lundi suivant en semaine 2 (3 × 12).
    const now = await mountSeance("/seance/renfo", [], "2026-11-06");
    expect(now.findAll("[data-testid=step]")[0]!.text()).toContain("3 × 10 rép.");
    const w = await mountSeance("/seance/renfo?date=2026-11-09", [], "2026-11-06");
    expect(w.findAll("[data-testid=step]")[0]!.text()).toContain("3 × 12 rép.");
    expect(startButtons(w)).toHaveLength(0);
  });

  test("jour passé + replaces : Fait écrit une séance déclarée datée, avec replaces, puis /jour/:date", async () => {
    const w = await mountSeance("/seance/mixte?date=2026-11-23&replaces=renfo", [], "2026-11-25");
    expect(startButtons(w)).toHaveLength(0);
    const did = w.findAll("button").find((b) => b.text() === "Fait")!;
    expect(did.attributes("data-variant")).toBe("default");
    await did.trigger("click");
    await flushPromises();
    const store = useAppStore();
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    expect(store.journal[0]).toMatchObject({
      kind: "seance",
      date: "2026-11-23",
      seance: "mixte",
      status: "declared",
      replaces: "renfo",
    });
    await vi.waitFor(() => expect(w.vm.$route.name).toBe("day"));
    expect(w.vm.$route.params.date).toBe("2026-11-23");
  });

  test("jour à venir + replaces : La prévoir ce jour-là écrit un imprévu replaced daté", async () => {
    // Mardi de la semaine 3 ; le lundi vu est en semaine 4.
    const w = await mountSeance("/seance/mixte?date=2026-11-23&replaces=renfo", [], "2026-11-17");
    expect(startButtons(w)).toHaveLength(0);
    expect(w.findAll("[data-size=primary-action]")).toHaveLength(0);
    expect(w.text()).not.toContain("La prévoir aujourd'hui");
    const plan = w.findAll("button").find((b) => b.text() === "La prévoir ce jour-là")!;
    await plan.trigger("click");
    await flushPromises();
    const store = useAppStore();
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    expect(store.journal[0]).toMatchObject({
      kind: "imprevu",
      date: "2026-11-23",
      seance: "renfo",
      choice: "replaced",
      replacement: "mixte",
      programme: "base",
      week: 4,
    });
    await vi.waitFor(() => expect(w.vm.$route.name).toBe("day"));
    expect(w.vm.$route.params.date).toBe("2026-11-23");
  });

  test("jour à venir déjà remplacé par cette séance : pas de « La prévoir ce jour-là »", async () => {
    const w = await mountSeance("/seance/mixte?date=2026-11-23&replaces=renfo", [], "2026-11-17", [
      {
        kind: "imprevu",
        id: imprevuId("2026-11-23", "renfo"),
        date: "2026-11-23",
        seance: "renfo",
        choice: "replaced",
        replacement: "mixte",
      },
    ]);
    expect(w.text()).not.toContain("La prévoir ce jour-là");
    expect(w.text()).toContain("À commencer le jour même.");
  });

  test("jour passé + autre=1 : Fait écrit une séance déclarée datée, sans replaces", async () => {
    const w = await mountSeance("/seance/mixte?date=2026-11-24&autre=1", [], "2026-11-26");
    const did = w.findAll("button").find((b) => b.text() === "Fait")!;
    await did.trigger("click");
    await did.trigger("click"); // double tap : une seule entrée
    await flushPromises();
    const store = useAppStore();
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    expect(store.journal[0]).toMatchObject({
      kind: "seance",
      date: "2026-11-24",
      seance: "mixte",
      status: "declared",
    });
    expect("replaces" in store.journal[0]!).toBe(false);
    await vi.waitFor(() => expect(w.vm.$route.name).toBe("day"));
    expect(await appDeps.db.journal.count()).toBe(1);
  });

  test("autre jour sans étape : « Aucune étape ce jour-là. »", async () => {
    const w = await mountSeance("/seance/tout-en-pause?date=2026-11-27", [], "2026-11-23");
    expect(w.text()).toContain("Aucune étape ce jour-là.");
  });

  test("jour passé sans replaces : ni Commencer ni Fait", async () => {
    const w = await mountSeance("/seance/renfo?date=2026-11-23", [], "2026-11-25");
    expect(startButtons(w)).toHaveLength(0);
    expect(w.text()).not.toContain("Fait");
    expect(w.find("[data-testid=not-today]").exists()).toBe(false);
    expect(w.findAll("[data-testid=step]").length).toBeGreaterThan(0);
  });

  test("étoile : aria-pressed bascule les favoris", async () => {
    localStorage.clear();
    const w = await mountSeance("/seance/renfo");
    const star = w.get("[data-testid=favorite]");
    expect(star.attributes("aria-pressed")).toBe("false");
    await star.trigger("click");
    expect(star.attributes("aria-pressed")).toBe("true");
    expect(JSON.parse(localStorage.getItem("favoris")!)).toEqual(["renfo"]);
  });

  test("Favori : bouton à contour", async () => {
    const w = await mountSeance("/seance/renfo");
    const fav = w.get("[data-testid=favorite]").classes();
    for (const c of ["rounded-lg", "min-h-12", "text-base", "border-border-strong"]) {
      expect(fav).toContain(c);
    }
    expect(fav).not.toContain("rounded-full");
  });
});

describe("SeanceView, imprimer", () => {
  test("Imprimer : bouton discret en bas de la fiche, icône imprimante + libellé, vers print-seances avec seance et semaine", async () => {
    const w = await mountSeance("/seance/renfo");
    const link = w.get("[data-testid=print-seance]");
    expect(link.text()).toBe("Imprimer");
    expect(link.find("svg").exists()).toBe(true);
    expect(link.classes()).not.toContain("border-border-strong");
    expect(link.classes()).toContain("min-h-12");
    expect(link.classes()).not.toContain("bg-primary");
    expect(link.attributes("href")).toBe("/imprimer/seances?seance=renfo&semaine=4");
  });

  test("hors programme : seance seulement", async () => {
    const w = await mountSeance("/seance/renfo", [], "2026-11-23", [], {
      ...bundleFixture,
      programme: null,
    });
    expect(w.get("[data-testid=print-seance]").attributes("href")).toBe(
      "/imprimer/seances?seance=renfo",
    );
  });
});

describe("SeanceView, réglage « Ajuster les doses sur le téléphone »", () => {
  test("coupé par défaut : aucun « Ajuster » ; un ajustement déjà enregistré s'applique toujours", async () => {
    localStorage.clear();
    const w = await mountSeance("/seance/renfo");
    expect(w.findAll("[data-testid=adjust]")).toHaveLength(0);
    await useAppStore().setAdjustment({
      seance: "renfo",
      step: "pompes",
      basedOn: { sets: 3, reps: 12, rest: 60 },
      dose: { sets: 2, reps: 12, rest: 60 },
    });
    await flushPromises();
    expect(w.findAll("[data-testid=step]")[0]!.text()).toContain("ajusté");
    w.unmount();
  });

  test("coché : « Ajuster » revient", async () => {
    localStorage.setItem("ajuster-doses", "true");
    const w = await mountSeance("/seance/renfo");
    expect(w.findAll("[data-testid=adjust]").length).toBeGreaterThan(0);
    localStorage.clear();
    w.unmount();
  });
});

describe("SeanceView, « Cette fois »", () => {
  beforeEach(() => localStorage.setItem("ajuster-doses", "true"));
  afterEach(() => localStorage.clear());

  const click = async (el: Element | null | undefined) => {
    (el as HTMLElement).click();
    await flushPromises();
  };
  const firstStep = (w: Awaited<ReturnType<typeof mountSeance>>) =>
    w.findAll("[data-testid=step]")[0]!.text();
  async function adjustOnce(w: Awaited<ReturnType<typeof mountSeance>>) {
    await w.findAll("[data-testid=adjust]")[0]!.trigger("click");
    await flushPromises();
    expect(document.querySelector<HTMLInputElement>("input[value=once]")!.checked).toBe(true);
    await click(document.querySelector("[aria-label='Diminuer : Séries']"));
    await click(document.querySelector("[data-testid=adjust-validate]"));
  }

  test("« Cette fois » : ajustement daté du jour, ligne ajustée, Commencer le porte", async () => {
    const w = await mountSeance("/seance/renfo");
    await adjustOnce(w);
    await vi.waitFor(async () => expect(await appDeps.db.adjustments.count()).toBe(1));
    expect(await appDeps.db.adjustments.toArray()).toMatchObject([
      { seance: "renfo", step: "pompes", date: "2026-11-23", dose: { sets: 2 } },
    ]);
    await flushPromises();
    expect(firstStep(w)).toContain("2 × 12 rép.");
    expect(firstStep(w)).toContain("ajusté");
    await startButtons(w)[0]!.trigger("click");
    await vi.waitFor(async () => expect(await appDeps.db.session.get("current")).toBeDefined());
    const row = await appDeps.db.session.get("current");
    expect(row!.plan[0]!.dose).toMatchObject({ sets: 2 });
    w.unmount();
    document.body.innerHTML = "";
  });

  test("lendemain : dose prévue, ajustement daté élagué", async () => {
    const w = await mountSeance("/seance/renfo");
    await adjustOnce(w);
    await vi.waitFor(() => expect(useAppStore().adjustments).toHaveLength(1));
    appDeps.today = () => "2026-11-24";
    await useAppStore().refreshToday();
    await flushPromises();
    expect(firstStep(w)).not.toContain("ajusté");
    expect(firstStep(w)).toContain("3 × 12 rép.");
    await vi.waitFor(async () => expect(await appDeps.db.adjustments.count()).toBe(0));
    w.unmount();
    document.body.innerHTML = "";
  });

  test("« Rétablir la dose prévue » sur daté + durable : un tap revient au prévu", async () => {
    const w = await mountSeance("/seance/renfo");
    const store = useAppStore();
    await store.setAdjustment({
      seance: "renfo",
      step: "pompes",
      basedOn: { sets: 3, reps: 12, rest: 60 },
      dose: { sets: 4, reps: 12, rest: 60 },
    });
    await flushPromises();
    await adjustOnce(w); // durable 4 séries → daté 3
    await vi.waitFor(() => expect(useAppStore().adjustments).toHaveLength(2));
    await w.findAll("[data-testid=adjust]")[0]!.trigger("click");
    await flushPromises();
    await click(
      [...document.querySelectorAll("button")].find(
        (b) => b.textContent?.trim() === "Rétablir la dose prévue",
      ),
    );
    await vi.waitFor(async () => expect(await appDeps.db.adjustments.count()).toBe(0));
    expect(useAppStore().adjustments).toHaveLength(0);
    await flushPromises();
    expect(firstStep(w)).not.toContain("ajusté");
    expect(firstStep(w)).toContain("3 × 12 rép.");
    w.unmount();
    document.body.innerHTML = "";
  });

  test("un autre jour que aujourd'hui : pas de « Cette fois », ajustement durable", async () => {
    const w = await mountSeance("/seance/renfo?date=2026-11-25");
    await w.findAll("[data-testid=adjust]")[0]!.trigger("click");
    await flushPromises();
    expect(document.querySelector("input[value=once]")).toBeNull();
    await click(document.querySelector("[aria-label='Diminuer : Séries']"));
    await click(document.querySelector("[data-testid=adjust-validate]"));
    await vi.waitFor(async () => expect(await appDeps.db.adjustments.count()).toBe(1));
    expect((await appDeps.db.adjustments.toArray())[0]).not.toHaveProperty("date");
    w.unmount();
    document.body.innerHTML = "";
  });

  test("« Les prochaines fois aussi » efface le daté du jour", async () => {
    const w = await mountSeance("/seance/renfo");
    await adjustOnce(w); // daté 2
    await vi.waitFor(() => expect(useAppStore().adjustments).toHaveLength(1));
    await w.findAll("[data-testid=adjust]")[0]!.trigger("click");
    await flushPromises();
    await click(document.querySelector("input[value=always]"));
    await click(document.querySelector("[aria-label='Augmenter : Séries']"));
    await click(document.querySelector("[aria-label='Augmenter : Séries']"));
    await click(document.querySelector("[data-testid=adjust-validate]"));
    await vi.waitFor(async () =>
      expect(await appDeps.db.adjustments.toArray()).toMatchObject([{ dose: { sets: 4 } }]),
    );
    expect((await appDeps.db.adjustments.toArray())[0]).not.toHaveProperty("date");
    w.unmount();
    document.body.innerHTML = "";
  });
});

describe("SeanceView, vignettes et Favori", () => {
  const withPosture = {
    ...bundleFixture,
    exos: bundleFixture.exos.map((e) =>
      e.slug === "pompe"
        ? { ...e, postures: [{ image: "postures/pompe.png", label: "Départ" }] }
        : e,
    ),
  };

  test("séance sans aucune posture : aucun emplacement", async () => {
    const w = await mountSeance("/seance/mixte");
    expect(w.findAll("[data-testid=step]").length).toBeGreaterThan(0);
    expect(w.findAll("[data-testid=posture-slot]")).toHaveLength(0);
  });

  test("une posture dans la séance : les rangées sans image gardent la place", async () => {
    const w = await mountSeance("/seance/mixte", [], "2026-11-23", [], withPosture);
    const steps = w.findAll("[data-testid=step]");
    const echauffe = steps.find((s) => s.text().includes("Marche sur place"))!;
    expect(echauffe.find("[data-testid=posture-slot]").exists()).toBe(true);
  });

  test("Favori : bord border-border-strong, aria-pressed, inversion", async () => {
    localStorage.clear();
    const w = await mountSeance("/seance/renfo");
    const star = w.get("[data-testid=favorite]");
    expect(star.classes()).toContain("border-border-strong");
    expect(star.classes()).not.toContain("border-border");
    expect(star.classes()).toContain("aria-pressed:bg-foreground");
    expect(star.classes()).toContain("aria-pressed:text-background");
    expect(star.attributes("aria-pressed")).toBe("false");
    expect(star.text()).toBe("Favori");
    expect(star.find("svg").exists()).toBe(true);
  });
});
