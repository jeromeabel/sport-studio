// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { Fiche } from "../../../domain/fiche";
import { studioClock } from "../programme";
import ProfilPage from "./ProfilPage.vue";

const api = vi.hoisted(() => ({
  getFiche: vi.fn(),
  getJournal: vi.fn(),
  saveFiche: vi.fn(),
  getProfilNote: vi.fn(),
  saveProfilNote: vi.fn(),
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
        plan: "Petite amplitude",
        notes: [{ du: "2026-11-20", texte: "ça tire", intensite: 5 }],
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
const kit = (interieur: string[], version = "m1") => ({
  name: "materiel",
  present: true,
  version,
  data: { interieur, exterieur: ["barre"], dehors: [] },
  body: "Une gourde.\n",
});
const today = studioClock.today;
const writeText = vi.fn();
let view: VueWrapper | null = null;
async function open(path = "/") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/", component: { template: "<i/>" } }],
  });
  await router.push(path);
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
/** Dernière fiche envoyée. */
async function sent(): Promise<Fiche | undefined> {
  await flushPromises();
  return api.saveFiche.mock.calls.at(-1)?.[1] as Fiche | undefined;
}
async function saved(): Promise<Fiche | undefined> {
  await view!.get(id("pane-save")).trigger("click");
  return sent();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  document.body.innerHTML = '<div id="studio-tools"></div>';
  Element.prototype.scrollIntoView = vi.fn();
  studioClock.today = () => "2026-12-01";
  api.getFiche.mockReset().mockImplementation(async () => note(fixture()));
  api.getJournal.mockReset().mockResolvedValue(good({ entries: [] }));
  api.getProfilNote.mockReset().mockImplementation(async () => good(kit(["matelas"])));
  api.saveProfilNote.mockReset().mockResolvedValue(bad());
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
    expect(rows[0]!.text()).toMatch(/20 novembre\D*: Modérée, 5 sur 10 · ça tire/);
    expect(w.find(id("spot-note")).exists()).toBe(false);
    await rows[0]!.trigger("click");
    await flushPromises();
    expect(w.get(id("spot-note")).text()).toContain("ça tire");
    expect(w.get(id("quote")).text()).toMatch(/«\s*marcher\s*»/);
    await w.findAll("[data-mark]")[1]!.trigger("click");
    await flushPromises();
    expect(rows.map((r) => r.attributes("aria-expanded"))).toEqual(["false", "true"]);
    await rows[1]!.trigger("click");
    await flushPromises();
    expect(rows[1]!.attributes("aria-expanded")).toBe("false");
  });

  test("les notes et les avis se replient, et le restent d'un endroit à l'autre", async () => {
    const w = await open();
    await w.findAll(id("spot-row"))[0]!.trigger("click");
    await w.get(id("notes-fold")).trigger("click");
    expect(w.find(id("spot-note")).exists()).toBe(false);
    expect(w.get(id("notes-fold")).text()).toContain("Tes notes · 1");
    await w.get(id("avis-fold")).trigger("click");
    expect(w.find(id("quote")).exists()).toBe(false);
    await w.findAll(id("spot-row"))[1]!.trigger("click");
    expect(w.get(id("notes-fold")).attributes("aria-expanded")).toBe("false");
  });

  test("noter un endroit : rappel de la dernière fois, sens, intensité, enregistré", async () => {
    const w = await open();
    await w.findAll(id("spot-row"))[0]!.trigger("click");
    await w.get(id("note-add")).trigger("click");
    await flushPromises();
    expect(w.get(id("note-before")).text()).toContain("ça tire");
    await w.get(id("trend-mieux")).trigger("click");
    await w.get(id("pain-3")).trigger("click");
    await flushPromises();
    expect(w.get(id("spot-last")).text()).toContain("Mieux · Faible, 3 sur 10");
    expect(w.findAll(id("spot-note"))).toHaveLength(2);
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

  test("rien ne s'écrit avant « Enregistrer » ; « Annuler » rend l'endroit d'avant", async () => {
    const w = await open();
    await openSpot(w);
    await w.get(`${id("profil-pane")} input`).setValue("Cou");
    await cancel(w).trigger("click");
    await flushPromises();
    expect(api.saveFiche).not.toHaveBeenCalled();
    expect(w.find(id("profil-pane")).exists()).toBe(false);
    expect(w.get(id("spot")).text()).toContain("Épaule");
    await w.get(id("spot-edit")).trigger("click");
    await flushPromises();
    await w.get(`${id("profil-pane")} input`).setValue("Épaule gauche");
    expect((await saved())?.endroits[0]!.titre).toBe("Épaule gauche");
    expect(status()).toBe("Enregistré");
    expect(w.find(id("profil-pane")).exists()).toBe(false);
  });

  test("fermer, toucher la page ou partir ne perd rien : le volet attend", async () => {
    const w = await open();
    await openSpot(w);
    const field = () => w.get<HTMLInputElement>(`${id("profil-pane")} input`);
    await field().setValue("Cou");
    await w.get(id("pane-close")).trigger("click");
    expect(w.get(id("pane-notice")).text()).toContain("Pas encore enregistré");
    await w.get(id("edit-toi")).trigger("click");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await w.vm.$router.push("/notes");
    await flushPromises();
    expect(w.vm.$router.currentRoute.value.path).toBe("/");
    expect(field().element.value).toBe("Cou");
    expect(api.saveFiche).not.toHaveBeenCalled();
  });

  test("annuler et refaire depuis l'en-tête, en un seul pas, écrits tout de suite", async () => {
    const w = await open();
    await openSpot(w);
    await w.get(`${id("profil-pane")} input`).setValue("Co");
    await w.get(`${id("profil-pane")} input`).setValue("Cou");
    expect(tool("undo").disabled).toBe(true);
    await saved();
    tool("undo").click();
    expect((await sent())?.endroits[0]!.titre).toBe("Épaule");
    tool("redo").click();
    expect((await sent())?.endroits[0]!.titre).toBe("Cou");
  });

  test("supprimer un endroit, puis revenir en arrière", async () => {
    const w = await open();
    await openSpot(w);
    await w.get(id("pane-remove")).trigger("click");
    expect((await sent())?.endroits.map((e) => e.id)).toEqual(["mollets"]);
    expect(w.find(id("profil-pane")).exists()).toBe(false);
    tool("undo").click();
    expect((await sent())?.endroits).toHaveLength(2);
  });

  test("un ajout laissé vide s'en va ; sans nom, le volet dit ce qui manque", async () => {
    const w = await open();
    await w.get(id("spot-add")).trigger("click");
    await flushPromises();
    await w.get(id("pane-close")).trigger("click");
    await flushPromises();
    expect(w.findAll(id("spot"))).toHaveLength(2);
    await w.get(id("spot-add")).trigger("click");
    await flushPromises();
    await w.get(`${id("profil-pane")} textarea`).setValue("doucement");
    expect(await saved()).toBeUndefined();
    expect(w.get(id("pane-notice")).text()).toBe("Il manque le nom.");
    await w.get(`${id("profil-pane")} input`).setValue("Cou");
    expect(w.find(id("pane-notice")).exists()).toBe(false);
    expect((await saved())?.endroits.at(-1)).toMatchObject({ titre: "Cou" });
  });

  test("une pesée écrite est gardée par « Enregistrer », même date corrigée", async () => {
    const w = await open();
    const add = async (kg: string) => {
      await w.get(id("edit-poids")).trigger("click");
      await flushPromises();
      await w.findAll(`${id("weigh-new")} input`)[1]!.setValue(kg);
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
    await w.get(id("spot-edit")).trigger("click");
    await flushPromises();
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

  test("un avis se lit sans rien à enregistrer, et Échap referme", async () => {
    const w = await open();
    await w.get(id("spot-row")).trigger("click");
    await flushPromises();
    await w.get(id("quote")).trigger("click");
    await flushPromises();
    expect(w.get(id("profil-pane")).text()).toContain("Il faut marcher.");
    expect(w.get("mark").text()).toBe("marcher");
    expect(w.find(id("pane-save")).exists()).toBe(false);
    await w.get(id("avis-write")).trigger("click");
    expect(w.find(id("pane-save")).exists()).toBe(true);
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

describe("ProfilPage : matériel", () => {
  const box = (item: string) => view!.get<HTMLInputElement>(`[data-item="${item}"]`);

  test("se lit sur la page ; cocher puis enregistrer écrit la note et ferme", async () => {
    const w = await open();
    expect(w.get(id("materiel")).text()).toContain("atelas");
    await w.get(id("edit-materiel")).trigger("click");
    await box("interieur:mur").setValue(true);
    api.saveProfilNote.mockResolvedValue(
      good({ note: kit(["matelas", "mur"], "m2"), state: { studio: {} } }),
    );
    api.getProfilNote.mockResolvedValue(good(kit(["matelas", "mur"], "m2")));
    await w.get(id("pane-save")).trigger("click");
    await flushPromises();
    expect(api.saveProfilNote).toHaveBeenCalledWith("materiel", {
      version: "m1",
      data: { interieur: ["matelas", "mur"], exterieur: ["barre"] },
      body: "Une gourde.\n",
    });
    expect(w.find(id("materiel-form")).exists()).toBe(false);
    expect(w.get(id("materiel")).text()).toContain("Matelas, mur");
    expect(api.saveFiche).not.toHaveBeenCalled();
  });

  async function addMur() {
    await view!.get(id("edit-materiel")).trigger("click");
    await box("interieur:mur").setValue(true);
    answer(["matelas", "mur"], "m2");
    await view!.get(id("pane-save")).trigger("click");
    await flushPromises();
  }
  function answer(interieur: string[], version: string) {
    const note = kit(interieur, version);
    api.saveProfilNote.mockImplementation(async () => {
      api.getProfilNote.mockResolvedValue(good(note));
      return good({ note, state: { studio: {} } });
    });
  }

  test("annuler et refaire depuis l'en-tête écrit la note", async () => {
    const w = await open();
    await addMur();
    answer(["matelas"], "m3");
    tool("undo").click();
    await flushPromises();
    expect(api.saveProfilNote.mock.lastCall![1]).toMatchObject({
      version: "m2",
      data: { interieur: ["matelas"] },
    });
    expect(w.get(id("materiel")).text()).not.toContain("mur");
    expect(tool("undo").disabled).toBe(true);
    answer(["matelas", "mur"], "m4");
    tool("redo").click();
    await flushPromises();
    expect(w.get(id("materiel")).text()).toContain("Matelas, mur");
    expect(api.saveFiche).not.toHaveBeenCalled();
  });

  test("changée ailleurs depuis : annuler n'écrase rien", async () => {
    await open();
    await addMur();
    api.saveProfilNote.mockClear();
    api.getProfilNote.mockResolvedValue(good(kit(["chaise"], "m9")));
    tool("undo").click();
    await flushPromises();
    expect(api.saveProfilNote).not.toHaveBeenCalled();
    expect(view!.get(id("materiel")).text()).toContain("haise");
  });

  test("« Annuler » n'écrit rien et rend les cases d'avant", async () => {
    const w = await open();
    await w.get(id("edit-materiel")).trigger("click");
    await box("interieur:matelas").setValue(false);
    await w.get(id("pane-cancel")).trigger("click");
    await flushPromises();
    expect(api.saveProfilNote).not.toHaveBeenCalled();
    await w.get(id("edit-materiel")).trigger("click");
    expect(box("interieur:matelas").element.checked).toBe(true);
  });

  test("fermer avec une modification en cours ne la perd pas", async () => {
    const w = await open();
    await w.get(id("edit-materiel")).trigger("click");
    await box("interieur:mur").setValue(true);
    await w.get(id("pane-close")).trigger("click");
    await flushPromises();
    expect(box("interieur:mur").element.checked).toBe(true);
  });

  test("changée ailleurs : dit, rien d'écrasé, la saisie reste", async () => {
    const w = await open();
    await w.get(id("edit-materiel")).trigger("click");
    await box("interieur:mur").setValue(true);
    api.getProfilNote.mockResolvedValue(good(kit(["chaise"], "m2")));
    window.dispatchEvent(new Event("focus"));
    await flushPromises();
    await w.get(id("pane-save")).trigger("click");
    await flushPromises();
    expect(api.saveProfilNote).not.toHaveBeenCalled();
    expect(w.text()).toContain("La note a changé ailleurs");
    expect(box("interieur:mur").element.checked).toBe(true);
  });

  test("note absente ou illisible : dit, sans la réécrire", async () => {
    api.getProfilNote.mockResolvedValue(
      good({ ...kit([]), version: "x", data: null, body: "", error: "non" }),
    );
    const w = await open();
    expect(w.get(id("materiel")).text()).toContain("La note ne se lit pas.");
    await w.get(id("edit-materiel")).trigger("click");
    expect(w.find(id("materiel-form")).exists()).toBe(false);
    expect(w.find(id("pane-save")).exists()).toBe(false);
  });

  test("`?volet=materiel` l'ouvre tout de suite", async () => {
    expect((await open("/?volet=materiel")).find(id("materiel-form")).exists()).toBe(true);
  });
});
