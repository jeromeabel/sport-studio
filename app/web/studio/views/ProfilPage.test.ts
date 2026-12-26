// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { Fiche } from "../../../domain/fiche";
import { studioClock } from "../programme";
import { LIVE_SAVE_MS } from "../seance-drafts";
import ProfilPage from "./ProfilPage.vue";

const api = vi.hoisted(() => ({
  getFiche: vi.fn(),
  getJournal: vi.fn(),
  saveFiche: vi.fn(),
  getProfil: vi.fn(),
}));
vi.mock("../api", async (original) => ({ ...(await original<object>()), ...api }));

const fixture = () =>
  Fiche.parse({
    naissance: "1990-12-10",
    taille: 170,
    quotidien: { valeur: "Travail debout" },
    pesees: [
      { date: "2026-11-20", kg: 59 },
      { date: "2025-11-20", kg: 60.5 },
    ],
    endroits: [
      {
        id: "epaule",
        titre: "Épaule",
        points: [{ face: "face", x: 60, y: 90 }],
        citation: "ça tire",
        date: "2026-11-20",
        plan: "Petite amplitude",
      },
      { id: "mollets", titre: "Mollets", points: [{ face: "dos", x: 81, y: 335 }] },
    ],
    rendezvous: {
      titre: "Kiné",
      date: "2026-12-10",
      apporter: ["Le carnet"],
      demander: ["Quoi ?"],
    },
    avis: [
      {
        id: "medecin",
        titre: "Consultation",
        qui: "Médecin",
        date: "Novembre 2026",
        endroits: ["epaule"],
        extraits: ["marcher"],
        texte: "Il faut marcher.",
      },
    ],
    materiel: ["Un mur"],
    historique: {
      lignes: [
        { id: "marche", famille: "activite", nom: "Marche" },
        { id: "epaule", famille: "gene", nom: "Épaule", endroit: "epaule" },
      ],
      moments: [
        {
          texte: "Marche",
          quand: "Mai",
          du: "2026-05",
          au: "2026-05",
          sorte: "fait",
          lignes: ["marche"],
        },
        {
          texte: "Ça tire",
          quand: "Nov.",
          du: "2026-11",
          au: "2026-11",
          sorte: "gene",
          lignes: ["epaule"],
        },
      ],
    },
  });
const good = (data: unknown) => ({ ok: true, data });
const note = (data: Fiche | null, error: string | null = null) =>
  good({ present: !!data || !!error, version: "v1", data, error });
const bad = (status = 500) => ({ ok: false, status, error: "panne" });
const today = studioClock.today;
const writeText = vi.fn();
let view: VueWrapper | null = null;
async function open() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { template: "<i/>" } },
      { path: "/notes", name: "studio-moi-notes", component: { template: "<i/>" } },
    ],
  });
  await router.push("/");
  view = mount(ProfilPage, {
    attachTo: document.body,
    global: { plugins: [router, createPinia()] },
  });
  await flushPromises();
  return view;
}
const id = (name: string) => `[data-testid=${name}]`;
const tool = (name: string) =>
  document.querySelector<HTMLButtonElement>(`#studio-tools ${id(name)}`)!;
const status = () => tool("fiche-status").textContent;
/** Laisse passer le délai d'enregistrement ; rend la dernière fiche envoyée. */
async function saved(): Promise<Fiche | undefined> {
  vi.advanceTimersByTime(LIVE_SAVE_MS);
  await flushPromises();
  return api.saveFiche.mock.calls.at(-1)?.[1] as Fiche | undefined;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  document.body.innerHTML = '<div id="studio-tools"></div>';
  Element.prototype.scrollIntoView = vi.fn();
  studioClock.today = () => "2026-12-01";
  api.getFiche.mockReset().mockImplementation(async () => note(fixture()));
  api.getJournal.mockReset().mockResolvedValue(good({ entries: [] }));
  api.getProfil.mockReset().mockResolvedValue(bad());
  api.saveFiche.mockReset().mockImplementation(async (_v, data) => note(data as Fiche));
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  writeText.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  studioClock.today = today;
  view?.unmount();
  view = null;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("ProfilPage : lire", () => {
  test("faits, poids et numéros sur la silhouette", async () => {
    const w = await open();
    expect(w.get(id("facts")).text()).toContain("35 ans");
    expect(w.get(id("facts")).text()).toContain("1,70");
    expect(w.get(id("weights")).text()).toMatch(/59\s*kg/);
    expect(w.get(id("weights")).text()).toMatch(/1,5\s*kg de moins que le 20 novembre 2025/);
    expect(w.findAll("[data-mark]").map((m) => m.text())).toEqual(["1", "2"]);
  });

  test("un endroit s'ouvre, un seul à la fois, et se referme", async () => {
    const w = await open();
    const rows = w.findAll(id("spot-row"));
    expect(w.text()).not.toContain("ça tire");
    await rows[0]!.trigger("click");
    await flushPromises();
    expect(w.findAll(id("spot"))[0]!.text()).toContain("ça tire");
    expect(w.get(id("quote")).text()).toMatch(/«\s*marcher\s*»/);
    await w.findAll("[data-mark]")[1]!.trigger("click");
    await flushPromises();
    expect(rows.map((r) => r.attributes("aria-expanded"))).toEqual(["false", "true"]);
    await rows[1]!.trigger("click");
    await flushPromises();
    expect(rows[1]!.attributes("aria-expanded")).toBe("false");
  });

  test("copier la liste : le rendez-vous, rien d'autre ; un refus se dit", async () => {
    const w = await open();
    await w.get(id("copy")).trigger("click");
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith(
      "Kiné, jeudi 10 décembre\n\nApporter\n- Le carnet\n\nDemander\n- Quoi ?",
    );
    expect(w.get(id("visit")).text()).toContain("Copié");
    writeText.mockRejectedValue(new Error("refus"));
    await w.get(id("copy")).trigger("click");
    await flushPromises();
    expect(w.get(id("visit")).text()).toContain("Copie impossible");
  });

  test("un rendez-vous d'hier est dit passé", async () => {
    studioClock.today = () => "2026-12-11";
    expect((await open()).get(id("visit")).text()).toContain("Rendez-vous passé");
  });

  test("historique : dernier trimestre, puis filtres", async () => {
    const w = await open();
    const moments = () => w.findAll(id("moment")).map((m) => m.text());
    expect(moments()).toHaveLength(1);
    expect(moments()[0]).toContain("Ça tire");
    await w.get(id("family-gene")).trigger("click");
    expect(moments()).toHaveLength(1);
    expect(moments()[0]).toContain("Marche");
    await w.get(id("filter-reset")).trigger("click");
    expect(moments()).toHaveLength(2);
    await w.get(id("filter-line")).setValue("epaule");
    expect(moments().filter((m) => m.includes("Ça tire"))).toHaveLength(1);
    expect(w.get(id("filter-reset")).classes()).not.toContain("gone");
  });

  test("illisible : dit, puis réessayé", async () => {
    api.getFiche.mockResolvedValueOnce(bad());
    const w = await open();
    expect(w.get("[role=alert]").text()).toContain("panne");
    await w.get("[role=alert] button").trigger("click");
    await flushPromises();
    expect(w.find("[role=alert]").exists()).toBe(false);
    expect(w.find(id("facts")).exists()).toBe(true);
  });

  test("fautive ou presque vide", async () => {
    api.getFiche.mockResolvedValueOnce(note(null, "taille."));
    expect((await open()).get("[role=alert]").text()).toContain("taille.");
    view!.unmount();
    api.getFiche.mockResolvedValueOnce(note(Fiche.parse({})));
    const w = await open();
    expect(w.text()).toContain("Pas encore de pesée.");
    expect(w.text()).toContain("Pas de rendez-vous noté.");
    expect(w.find(id("frieze")).exists()).toBe(false);
  });

  test("journal en panne : la page reste, et le dit", async () => {
    api.getJournal.mockResolvedValue(bad());
    const w = await open();
    expect(w.get("[role=alert]").text()).toContain("journal");
    expect(w.find(id("facts")).exists()).toBe(true);
  });
});

describe("ProfilPage : modifier", () => {
  async function openSpot(w: VueWrapper) {
    await w.get(id("spot-row")).trigger("click");
    await flushPromises();
    await w.get(id("spot-edit")).trigger("click");
    await flushPromises();
  }
  const cancel = (w: VueWrapper) => w.get(id("pane-cancel"));

  test("pas de fiche : « Commencer » en ouvre une", async () => {
    api.getFiche.mockResolvedValueOnce(note(null));
    const w = await open();
    await w.get(`${id("profil-empty")} button`).trigger("click");
    await flushPromises();
    await w.findAll(`${id("profil-pane")} input`)[1]!.setValue("170");
    expect((await saved())?.taille).toBe(170);
  });

  test("un endroit : enregistré seul, puis « Annuler les modifications »", async () => {
    const w = await open();
    await openSpot(w);
    expect(cancel(w).attributes("disabled")).toBeDefined();
    await w.get(`${id("profil-pane")} input`).setValue("Épaule gauche");
    expect((await saved())?.endroits[0]!.titre).toBe("Épaule gauche");
    expect(status()).toBe("Enregistré");
    await cancel(w).trigger("click");
    expect((await saved())?.endroits[0]!.titre).toBe("Épaule");
    expect(w.find(id("profil-pane")).exists()).toBe(true);
  });

  test("annuler et refaire depuis l'en-tête", async () => {
    const w = await open();
    await openSpot(w);
    await w.get(`${id("profil-pane")} input`).setValue("Cou");
    tool("undo").click();
    expect((await saved())?.endroits[0]!.titre).toBe("Épaule");
    tool("redo").click();
    expect((await saved())?.endroits[0]!.titre).toBe("Cou");
  });

  test("supprimer un endroit, puis revenir en arrière", async () => {
    const w = await open();
    await openSpot(w);
    await w.get(id("pane-remove")).trigger("click");
    expect((await saved())?.endroits.map((e) => e.id)).toEqual(["mollets"]);
    expect(w.find(id("profil-pane")).exists()).toBe(false);
    tool("undo").click();
    expect((await saved())?.endroits).toHaveLength(2);
  });

  test("un ajout laissé vide s'en va ; sans nom, il n'est pas gardé et c'est dit", async () => {
    const w = await open();
    await w.get(id("spot-add")).trigger("click");
    await flushPromises();
    expect(status()).toBe("À compléter");
    await w.get(id("pane-close")).trigger("click");
    await flushPromises();
    expect(w.findAll(id("spot"))).toHaveLength(2);
    expect(status()).not.toContain("Pas gardé");
    await w.get(id("spot-add")).trigger("click");
    await flushPromises();
    await w.get(`${id("profil-pane")} textarea`).setValue("doucement");
    await w.get(id("pane-close")).trigger("click");
    await flushPromises();
    expect(status()).toContain("Pas gardé : il manquait le nom");
    expect(w.findAll(id("spot"))).toHaveLength(2);
  });

  test("une pesée : gardée en fermant, même date corrigée", async () => {
    const w = await open();
    const add = async (kg: string) => {
      await w.get(id("edit-poids")).trigger("click");
      await flushPromises();
      await w.findAll(`${id("weigh-new")} input`)[1]!.setValue(kg);
      await w.get(id("pane-close")).trigger("click");
      return saved();
    };
    expect((await add("58,5"))?.pesees).toContainEqual({ date: "2026-12-01", kg: 58.5 });
    const twice = await add("58");
    expect(twice?.pesees.filter((p) => p.date === "2026-12-01")).toEqual([
      { date: "2026-12-01", kg: 58 },
    ]);
  });

  test("la note a changé ailleurs : rien d'écrasé, on recharge", async () => {
    api.saveFiche.mockResolvedValueOnce(bad(409));
    const w = await open();
    await openSpot(w);
    await w.get(`${id("profil-pane")} input`).setValue("Cou");
    await saved();
    expect(status()).toBe("La note a changé ailleurs");
    await w.get(`${id("profil-pane")} input`).setValue("Nuque");
    await saved();
    expect(api.saveFiche).toHaveBeenCalledTimes(1);
    document.querySelector<HTMLButtonElement>("#studio-tools .link")!.click();
    await flushPromises();
    expect(w.findAll(id("spot"))[0]!.text()).toContain("Épaule");
  });

  test("enregistrement en panne : « Réessayer »", async () => {
    api.saveFiche.mockResolvedValueOnce(bad());
    const w = await open();
    await openSpot(w);
    await w.get(`${id("profil-pane")} input`).setValue("Cou");
    await saved();
    expect(status()).toBe("Pas enregistré");
    document.querySelector<HTMLButtonElement>("#studio-tools .link")!.click();
    await flushPromises();
    expect(status()).toBe("Enregistré");
  });

  test("un avis se lit, et Échap referme", async () => {
    const w = await open();
    await w.get(id("spot-row")).trigger("click");
    await flushPromises();
    await w.get(id("quote")).trigger("click");
    await flushPromises();
    expect(w.get(id("profil-pane")).text()).toContain("Il faut marcher.");
    expect(w.get("mark").text()).toBe("marcher");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await flushPromises();
    expect(w.find(id("profil-pane")).exists()).toBe(false);
  });

  test("ajouter un moment : la frise ouvre sa période", async () => {
    const w = await open();
    await w.get(id("moment-add")).trigger("click");
    await flushPromises();
    await w.get(`${id("profil-pane")} input`).setValue("Vélo");
    expect((await saved())?.historique.moments.at(-1)).toMatchObject({
      texte: "Vélo",
      du: "2026-12",
    });
    expect(w.findAll(id("moment")).some((m) => m.text().includes("Vélo"))).toBe(true);
  });
});
