// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia } from "pinia";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import type { JournalEntry } from "../../domain/journal";
import { buildPlan } from "../../domain/player";
import { bundleFixture, programmeFixture } from "../../test/fixtures/bundle";
import App from "../App.vue";
import PainScale from "../components/PainScale.vue";
import SkipSheet from "../components/SkipSheet.vue";
import { makeDb, type SportDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import { seedSession } from "../../test/session";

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
  } = {},
) {
  const b = o.bundle ?? bundle;
  db = makeDb(crypto.randomUUID());
  appDeps.db = db;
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
    });
  }
  router = makeRouter(createMemoryHistory());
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

/** Une série faite puis « Terminer la séance » : écran de fin. */
async function reachEnd() {
  await w.get("[data-testid=primary]").trigger("click");
  await flushPromises();
  await w
    .findAll("button")
    .find((b) => b.text() === "Imprévu")!
    .trigger("click");
  await flushPromises();
  await vi.waitFor(() => expect(byText("Terminer la séance")).toBeDefined());
  await click(byText("Terminer la séance"));
  await vi.waitFor(() =>
    expect(document.querySelector("[data-testid=confirm-finish]")).not.toBeNull(),
  );
  await click(document.querySelector("[data-testid=confirm-finish]"));
  await vi.waitFor(() => expect(w.find("[data-testid=end]").exists()).toBe(true));
}

afterEach(() => {
  localStorage.clear();
  w?.unmount();
  document.body.innerHTML = "";
});

describe("lecteur sans séance en cours", () => {
  test("route directe sans séance : renvoi vers l'aperçu, aucune séance créée", async () => {
    await mountAt("/seance/s/go?day=lun", "h1", { session: false });
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("seance"));
    expect(router.currentRoute.value.query.day).toBe("lun");
    expect(await db.session.get("current")).toBeUndefined();
    expect(useAppStore().session).toBeNull();
  });

  test("Enregistrer puis retour arrière : le lecteur n'est pas dans l'historique, rien ne redémarre", async () => {
    db = makeDb(crypto.randomUUID());
    appDeps.db = db;
    appDeps.today = () => "2026-11-23";
    await db.bundle.put({ id: "current", bundle, importedAt: "2026-11-01T08:00:00.000Z" });
    router = makeRouter(createMemoryHistory());
    void router.push("/seance/s");
    await router.isReady();
    w = mount(App, { global: { plugins: [router, createPinia()] }, attachTo: document.body });
    await vi.waitFor(() => expect(byText("Commencer")).toBeDefined());
    await click(byText("Commencer"));
    await vi.waitFor(() => expect(w.find("[data-testid=where]").exists()).toBe(true));
    await flushPromises();
    await reachEnd();
    await w.get("[data-testid=pain-2]").trigger("click");
    await w.get("[data-testid=save]").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    router.back();
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("seance"));
    await flushPromises();
    expect(await db.session.get("current")).toBeUndefined();
    expect(await db.journal.count()).toBe(1);
  });
});

describe("fin de séance", () => {
  test("Enregistrer exige la douleur de fin puis écrit le journal", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await reachEnd();
    const save = () => w.get("[data-testid=save]");
    expect(w.text()).toContain("Séance terminée");
    expect(w.get("[data-testid=facts]").text()).toMatch(
      /^moins d'1 min · 1 étape faite · 2 passées$/,
    );
    expect(save().attributes("disabled")).toBeDefined();
    expect(w.get("[data-testid=save-reason]").text()).toBe("Indiquer la douleur pour enregistrer.");
    expect(w.findAll("[data-size=primary-action]")).toHaveLength(1);

    await w.get("[data-testid=pain-2]").trigger("click");
    await w.get("[data-testid=note]").setValue("  RAS  ");
    expect(save().attributes("disabled")).toBeUndefined();
    expect(w.find("[data-testid=pain-line]").exists()).toBe(false);
    await save().trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));

    const [e] = await db.journal.toArray();
    expect(e).toMatchObject({
      kind: "seance",
      seance: "s",
      date: "2026-11-23",
      pain: 2,
      note: "RAS",
    });
    expect(e && e.kind === "seance" && e.steps).toHaveLength(3);
    expect("programme" in e!).toBe(false);
    expect(await db.session.get("current")).toBeUndefined();
    expect(useAppStore().session).toBeNull();
  });

  test("bilan : jours tenus, la séance en cours déjà comptée", async () => {
    const before: JournalEntry = {
      kind: "activity",
      id: "a",
      date: "2026-11-20",
      activity: "marche",
      label: "Marche",
    };
    await mountAt("/seance/s/go", "[data-testid=where]", { journal: [before] });
    await reachEnd();
    expect(w.get("[data-testid=held]").text()).toBe("1 jour tenu cette semaine, 2 ce mois");
    expect(w.text()).not.toMatch(/manqué|série|record|bravo/i);
  });

  describe("bilan avec un programme (clé « s » le lundi)", () => {
    const keyed: Bundle = {
      ...bundle,
      programme: {
        ...programmeFixture,
        schedule: programmeFixture.schedule.map((wk) => ({
          ...wk,
          days: { lun: { items: [{ seance: "s", main: true }] } },
          doses: {},
          changed: [],
        })),
      },
    };
    // Vendredi précédent, jour de repos avec une activité : tenu, compté dans le mois.
    const friday: JournalEntry = {
      kind: "activity",
      id: "a",
      date: "2026-11-20",
      activity: "marche",
      label: "Marche",
    };

    test("autre séance (sans `replaces`) sur le jour à clé : les comptes ne bougent pas", async () => {
      await mountAt("/seance/leger/go", "[data-testid=where]", {
        bundle: keyed,
        journal: [friday],
      });
      await reachEnd();
      expect(w.get("[data-testid=held]").text()).toBe("0 jour tenu cette semaine, 1 ce mois");
    });

    test("séance légère avec `replaces` : le jour à clé compte", async () => {
      await mountAt("/seance/leger/go", "[data-testid=where]", {
        bundle: keyed,
        journal: [friday],
        replaces: "s",
      });
      await reachEnd();
      expect(w.get("[data-testid=held]").text()).toBe("1 jour tenu cette semaine, 2 ce mois");
    });
  });

  test("échec d'écriture : message, séance gardée, bouton réactivé ; deux essais = une entrée", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await reachEnd();
    await w.get("[data-testid=pain-1]").trigger("click");
    const spy = vi.spyOn(db.journal, "put").mockRejectedValueOnce(new Error("quota"));
    await w.get("[data-testid=save]").trigger("click");
    await vi.waitFor(() => expect(w.find("[data-testid=save-error]").exists()).toBe(true));
    expect(w.get("[data-testid=save-error]").text()).toBe("Enregistrement impossible. Réessayer.");
    expect(w.get("[data-testid=save-error]").attributes("role")).toBe("alert");
    expect(w.get("[data-testid=save]").attributes("disabled")).toBeUndefined();
    expect(await db.session.get("current")).toBeDefined();
    expect(await db.journal.count()).toBe(0);
    spy.mockRestore();
    await w.get("[data-testid=save]").trigger("click");
    await vi.waitFor(async () => expect(await db.journal.count()).toBe(1));
  });

  test("douleur > 3 : une ligne neutre, rien d'autre ; pas de « continuer »", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await reachEnd();
    await w.get("[data-testid=pain-6]").trigger("click");
    expect(w.get("[data-testid=pain-line]").text()).toBe("Douleur notée : 6/10.");
    expect(w.text()).not.toMatch(/continuer|bravo|félicit|série de|!/i);
  });

  test("Ne pas enregistrer : confirmation, journal inchangé, session vidée", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await reachEnd();
    await w.get("[data-testid=abandon]").trigger("click");
    await flushPromises();
    expect(document.body.textContent).toContain("Rien ne sera noté au journal.");
    expect(await db.session.get("current")).toBeDefined();
    await click(document.querySelector("[data-testid=confirm-abandon]"));
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    expect(await db.journal.count()).toBe(0);
    expect(await db.session.get("current")).toBeUndefined();
  });

  test("Passer → Douleur → 5 : consigné sur l'étape, sans autre geste", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await w
      .findAll("button")
      .find((b) => b.text() === "Passer")!
      .trigger("click");
    await flushPromises();
    await click(byText("Douleur"));
    expect(document.body.textContent).not.toMatch(/continuer/i);
    await click(document.querySelector("[data-testid=pain-5]"));
    await vi.waitFor(async () =>
      expect((await db.session.get("current"))?.state.skipped[0]).toEqual({
        reason: "pain",
        pain: 5,
      }),
    );
    await w
      .findAll("button")
      .find((b) => b.text() === "Imprévu")!
      .trigger("click");
    await flushPromises();
    await vi.waitFor(() => expect(byText("Terminer la séance")).toBeDefined());
    await click(byText("Terminer la séance"));
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid=confirm-finish]")).not.toBeNull(),
    );
    await click(document.querySelector("[data-testid=confirm-finish]"));
    await vi.waitFor(() => expect(w.find("[data-testid=end]").exists()).toBe(true));
    await w.get("[data-testid=pain-0]").trigger("click");
    await w.get("[data-testid=save]").trigger("click");
    await vi.waitFor(async () => expect(await db.journal.count()).toBe(1));
    const [e] = await db.journal.toArray();
    expect(e!.kind === "seance" && e!.steps[0]).toMatchObject({
      id: "pompes",
      state: "skipped",
      reason: "pain",
      pain: 5,
    });
  });

  test("aucun texte « continuer » dans SkipSheet ni dans l'écran de fin", async () => {
    const sheet = mount(SkipSheet, { props: { open: true }, attachTo: document.body });
    await flushPromises();
    expect(document.body.innerHTML).not.toMatch(/continuer/i);
    await click(byText("Douleur"));
    expect(document.body.innerHTML).not.toMatch(/continuer/i);
    sheet.unmount();
    document.body.innerHTML = "";
    await mountAt("/seance/s/go", "[data-testid=where]");
    await reachEnd();
    expect(w.html()).not.toMatch(/continuer/i);
  });
});

describe("Imprévu pendant la séance", () => {
  /** Lundi 2026-11-23 : « s » est la séance principale du programme. */
  const withProgramme: Bundle = {
    ...bundle,
    programme: {
      ...programmeFixture,
      schedule: programmeFixture.schedule.map((w) => ({
        ...w,
        days: { lun: { items: [{ seance: "s", main: true }] } },
        doses: {},
        changed: [],
      })),
    },
  };
  const openImprevu = async () => {
    await w
      .findAll("button")
      .find((b) => b.text() === "Imprévu")!
      .trigger("click");
    await flushPromises();
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid=imprevu-sheet]")).not.toBeNull(),
    );
  };

  test("Fatigue → Laisser tomber : imprévu avec avancement, aucune séance au journal, retour accueil", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await w.get("[data-testid=primary]").trigger("click"); // 1re série des pompes
    await flushPromises();
    await openImprevu();
    await click(byText("Fatigue"));
    // Hors programme : ni décalage ni séance légère.
    expect(document.body.textContent).not.toContain("Séance légère");
    expect(document.body.textContent).not.toContain("Décaler");
    await click(byText("Laisser tomber"));
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    await flushPromises();
    const entries = await db.journal.toArray();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toEqual({
      kind: "imprevu",
      id: "imprevu-2026-11-23-s",
      date: "2026-11-23",
      seance: "s",
      reason: "fatigue",
      choice: "dropped",
      progress: { done: 1, of: 3 },
      updatedAt: expect.any(String),
    });
    expect(await db.session.get("current")).toBeUndefined();
    expect(useAppStore().session).toBeNull();
  });

  test("étape passée avec douleur 5 : pas de « Séance légère », la douleur est gardée", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]", { bundle: withProgramme });
    await w
      .findAll("button")
      .find((b) => b.text() === "Passer")!
      .trigger("click");
    await flushPromises();
    await click(byText("Douleur"));
    await click(document.querySelector("[data-testid=pain-5]"));
    await flushPromises();
    await openImprevu();
    await click(byText("Pas le temps"));
    expect(byText("Décaler à mardi")).toBeDefined(); // au programme : le choix est bien ouvert
    expect(document.body.textContent).not.toContain("Séance légère");
    await click(byText("Laisser tomber"));
    await vi.waitFor(async () => expect(await db.journal.count()).toBe(1));
    const [e] = await db.journal.toArray();
    expect(e).toMatchObject({ kind: "imprevu", progress: { done: 0, of: 3 }, pain: 5 });
  });

  test("séance commencée hier, reprise aujourd'hui : ni décalage ni séance légère, imprévu daté d'hier", async () => {
    // Séance du lundi 2026-11-23 (principale ce jour-là), reprise le mardi.
    await mountAt("/seance/s/go", "[data-testid=where]", {
      bundle: withProgramme,
      today: "2026-11-24",
    });
    await openImprevu();
    await click(byText("Pas le temps"));
    expect(document.body.textContent).not.toContain("Décaler");
    expect(document.body.textContent).not.toContain("Séance légère");
    await click(byText("Laisser tomber"));
    await vi.waitFor(async () => expect(await db.journal.count()).toBe(1));
    const [e] = await db.journal.toArray();
    expect(e).toMatchObject({ kind: "imprevu", date: "2026-11-23", choice: "dropped" });
  });

  test("Séance légère : la séance en cours s'efface, la légère démarre et s'enregistre avec `replaces`", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]", { bundle: withProgramme });
    await openImprevu();
    await click(byText("Pas le temps"));
    await click(byText("Séance légère : Léger"));
    await vi.waitFor(() => expect(router.currentRoute.value.params.slug).toBe("leger"));
    await vi.waitFor(() => expect(w.find("[data-testid=where]").exists()).toBe(true));
    await flushPromises();
    expect(await db.session.get("current")).toMatchObject({ seance: "leger", replaces: "s" });
    expect(await db.journal.toArray()).toEqual([
      expect.objectContaining({ kind: "imprevu", choice: "replaced", replacement: "leger" }),
    ]);
    router.back();
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
    router.forward();
    await vi.waitFor(() => expect(w.find("[data-testid=where]").exists()).toBe(true));
    await flushPromises();
    await reachEnd();
    await w.get("[data-testid=pain-1]").trigger("click");
    await w.get("[data-testid=save]").trigger("click");
    await vi.waitFor(async () => expect(await db.journal.count()).toBe(2));
    const saved = (await db.journal.toArray()).find((e) => e.kind === "seance");
    expect(saved).toMatchObject({ seance: "leger", replaces: "s" });
  });

  test("son, vibration et « Terminer la séance » restent dans la feuille", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await openImprevu();
    const sheet = document.querySelector("[data-testid=imprevu-sheet]")!;
    const texts = [...sheet.querySelectorAll("button")].map((b) => b.textContent?.trim());
    expect(texts).toEqual(
      expect.arrayContaining([
        "Son : activé",
        "Vibration : activée",
        "Terminer la séance",
        "Fermer",
      ]),
    );
    await click(byText("Vibration : activée"));
    expect(byText("Vibration : coupée")).toBeDefined();
  });
});

describe("PainScale", () => {
  test("rien de présélectionné, radiogroup, 11 choix de 48 px, un seul sélectionné", async () => {
    const p = mount(PainScale, { props: { modelValue: null } });
    expect(p.find("[role=radiogroup]").exists()).toBe(true);
    const radios = p.findAll("[role=radio]");
    expect(radios).toHaveLength(11);
    expect(radios.every((r) => r.attributes("aria-checked") === "false")).toBe(true);
    expect(radios.every((r) => r.classes().includes("min-h-12"))).toBe(true);
    expect(p.text()).toContain("0 = aucune douleur");
    expect(p.text()).toContain("10 = maximale");
    await radios[7]!.trigger("click");
    expect(p.emitted("update:modelValue")).toEqual([[7]]);
    await p.setProps({ modelValue: 7 });
    expect(p.findAll("[aria-checked=true]")).toHaveLength(1);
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

  test("Ajuster : feuille, aperçu, Valider écrit ; « ajusté » affiché ; Rétablir efface ; pas sur caution", async () => {
    await mountAt("/seance/s", "[data-testid=step]");
    const buttons = () => w.findAll("[data-testid=adjust]");
    expect(buttons()).toHaveLength(2); // pompes, squats ; pas « garde » (caution)
    await buttons()[0]!.trigger("click");
    await flushPromises();
    expect(document.body.textContent).toContain(
      "Sur ce téléphone, tant que le programme ne change pas cette dose.",
    );
    expect(document.body.textContent).not.toMatch(/continuer/i);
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
  const lines = () => w.findAll("[data-testid=conseil]").map((l) => l.text());
  const cuesToggle = () => w.findAll("button").find((b) => b.text() === "Consignes");
  /** Consignes et conseils sont repliés : on ouvre s'il y a de quoi. */
  async function openCues() {
    await cuesToggle()?.trigger("click");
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
    expect(cuesToggle()).toBeUndefined();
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

  test("structure : lignes bornées à 2 lignes, dans un bloc défilant ; minuteur hors du bloc", async () => {
    await mountAt("/seance/s/go", "[data-testid=where]");
    await openCues();
    const hints = w.get("[data-testid=hints]");
    expect(hints.classes()).toContain("overflow-y-auto");
    expect(hints.classes()).toContain("min-h-0");
    for (const l of w.findAll("[data-testid=conseil]")) {
      expect(l.find(".line-clamp-2").exists()).toBe(true);
      expect(hints.element.contains(l.element)).toBe(true);
    }
    const timer = w.get("[data-testid=timer], [data-testid=reps]");
    expect(hints.element.contains(timer.element)).toBe(false);
    expect(timer.element.parentElement?.classList.contains("shrink-0")).toBe(true);
  });
});
