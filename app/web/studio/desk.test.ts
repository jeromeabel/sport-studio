// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import type { StudioState } from "./api";
import { useColumns } from "./columns";
import { useDesk } from "./desk";
import { studioClock } from "./programme";
import { studioRoutes } from "./routes";
import { useSeanceDrafts } from "./seance-drafts";
import { useStudioStore } from "./store";
import StudioShell from "./StudioShell.vue";

const api = vi.hoisted(() => ({
  getState: vi.fn(),
  saveSeance: vi.fn(),
  saveNote: vi.fn(),
  deleteNote: vi.fn(),
  sendToPhone: vi.fn(),
}));
vi.mock("./api", async (original) => ({ ...(await original<object>()), ...api }));

const exercise = (slug: string, name: string, more: object = {}) => ({
  slug,
  name,
  type: "renfo",
  zones: ["bras"],
  equipment: [],
  dose: { sets: 3, reps: 10, rest: 60 },
  postures: [{ image: `${slug}.png`, label: "Bas" }],
  private: false,
  cues: [],
  notes: "",
  ...more,
});
const PATH = "data/seances/renfo.md";
const make = (): StudioState =>
  ({
    studio: {
      exercises: [
        exercise("pompe", "Pompe"),
        exercise("squat", "Squat", { zones: ["jambes"] }),
        exercise("tirage", "Tirage", { equipment: ["elastique"] }),
      ],
      seances: [
        {
          slug: "renfo",
          title: "Renfo",
          notes: "",
          phases: [
            { title: "Échauffement", steps: [{ id: "txt", label: "Bouger" }] },
            {
              title: "Corps",
              steps: [
                { id: "aaa", slug: "pompe", label: "Pompe", dose: { sets: 1, reps: 10 } },
                { id: "bbb", slug: "squat", label: "Squat", dose: { sets: 3, reps: 10, rest: 60 } },
              ],
            },
          ],
        },
        {
          slug: "autre",
          title: "Autre",
          notes: "",
          phases: [{ title: "Corps", steps: [{ id: "ccc", slug: "squat", label: "Squat" }] }],
        },
      ],
      programmes: [],
      conseils: [],
      reperes: [{ slug: "test-pompes", label: "Test pompes", kind: "nombre", how: [] }],
    },
    errors: [],
    warnings: [],
    invalid: [],
    versions: { [PATH]: "v1", "data/seances/autre.md": "v2" },
    comments: {},
    propositions: [],
    journal: null,
    bundle: null,
    root: "/x",
    materiel: { state: "ok", value: { interieur: [], exterieur: [], dehors: [] }, version: "m" },
    objectifs: { state: "absent", value: null, version: null },
    modeles: { items: [], errors: [] },
    regles: { items: [], errors: [] },
    cibles: { sources: [], savoir: [] },
  }) as unknown as StudioState;

const mounted: { unmount: () => void }[] = [];
async function open(path = "/studio/seances/renfo/reglages", state = make()) {
  api.getState.mockResolvedValue({ ok: true, data: state });
  const router = createRouter({ history: createMemoryHistory(), routes: studioRoutes });
  useStudioStore().apply(state);
  await router.push(path);
  await router.isReady();
  const w = mount(StudioShell, { attachTo: document.body, global: { plugins: [router] } });
  mounted.push(w);
  await vi.waitFor(() => {
    if (!w.find("[data-testid=shelf]").exists()) throw new Error("pas encore");
  });
  await flushPromises();
  return { w, router };
}
const key = (k: string, target: EventTarget = document.body) => {
  const e = new KeyboardEvent("keydown", {
    key: k,
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(e);
  return e;
};
/** Un clic sur la dose choisit la rangée : les − / + prennent la place du texte. */
const choose = (w: Awaited<ReturnType<typeof open>>["w"], id: string) =>
  w.get(`[data-step=${id}] [data-testid=dose-text]`).trigger("click");
const inPage = (id: string) => document.querySelector<HTMLElement>(`[data-testid=${id}]`)!;
/** Une action du menu « … » (dans un portail) d'une rangée ou d'une phase. */
async function menu(w: Awaited<ReturnType<typeof open>>["w"], trigger: string, action: string) {
  await w.get(trigger).trigger("click");
  await flushPromises();
  inPage(action).click();
  await flushPromises();
}
const steps = () => useDesk().form!.phases.map((p) => p.steps.map((s) => s.label));

beforeEach(() => {
  mounted.splice(0).forEach((w) => w.unmount());
  document.body.innerHTML = "";
  vi.resetAllMocks();
  localStorage.clear();
  vi.spyOn(studioClock, "today").mockReturnValue("2026-01-07");
  vi.stubGlobal("CSS", { escape: (s: string) => s });
  setActivePinia(createPinia());
});

describe("bureau : une séance au centre", () => {
  test("− et + changent la dose ; le repos apparaît à la deuxième série", async () => {
    const { w } = await open();
    const row = w.get("[data-step=aaa]");
    expect(row.get("[data-testid=dose]").text()).toBe("10 rép.");
    await choose(w, "aaa");
    expect(row.find("[data-dose=rest] button").exists()).toBe(false);
    await row.get("[data-dose=sets] [data-bump='1']").trigger("click");
    expect(row.get("[data-dose=sets]").text()).toContain("2");
    expect(row.find("[data-dose=rest] button").exists()).toBe(true);
    expect(w.get("[data-testid=save]").text()).toBe("Enregistrer");
  });

  test("une étape sans dose propose d'en fixer une", async () => {
    const { w } = await open("/studio/seances/autre/reglages");
    await w.get("[data-step=ccc] [data-testid=fix-dose]").trigger("click");
    expect(useDesk().form!.phases[0]!.steps[0]!.dose?.reps).toBeGreaterThan(0);
  });

  test("retirer, message « Annuler », et le voisin prend le focus", async () => {
    const { w } = await open();
    await menu(w, "[data-step=aaa] [data-testid=row-menu]", "remove");
    await flushPromises();
    expect(steps()[1]).toEqual(["Squat"]);
    expect(document.activeElement?.getAttribute("data-step")).toBe("bbb");
    expect(w.get("[data-testid=toast]").text()).toContain("Pompe : retiré.");
    await w.get("[data-testid=toast-undo]").trigger("click");
    expect(steps()[1]).toEqual(["Pompe", "Squat"]);
  });

  test("ajouter depuis la droite : la rangée est montrée", async () => {
    const { w } = await open("/studio/seances/autre/reglages");
    await w.get("[data-tile=pompe] [data-add]").trigger("click");
    await flushPromises();
    expect(steps()).toEqual([["Squat", "Pompe"]]);
    expect(document.activeElement?.textContent).toContain("Pompe");
  });

  test("remplacer : la droite change de titre, garde la recherche, l'étape change d'id", async () => {
    const { w } = await open();
    await w.get("[data-testid=shelf-search]").setValue("squ");
    await menu(w, "[data-step=aaa] [data-testid=row-menu]", "replace");
    expect(w.get("[data-testid=shelf-title]").text()).toContain("Remplacer Pompe par");
    await w.get("[data-tile=squat] [data-add]").trigger("click");
    await flushPromises();
    expect(steps()[1]).toEqual(["Squat", "Squat"]);
    expect(useDesk().form!.phases[1]!.steps[0]!.id).not.toBe("aaa");
    expect(w.get("[data-testid=shelf-title]").text()).toBe("Ajouter un exercice");
    expect(w.get<HTMLInputElement>("[data-testid=shelf-search]").element.value).toBe("squ");
  });

  test("colonne de droite masquée : « Remplacer » la prête, « Annuler » la rend", async () => {
    const { w } = await open();
    const cols = useColumns();
    cols.toggle("right");
    expect(cols.shown("right")).toBe(false);
    await menu(w, "[data-step=aaa] [data-testid=row-menu]", "replace");
    expect(cols.shown("right")).toBe(true);
    await w.get("[data-testid=cancel-replace]").trigger("click");
    expect(cols.shown("right")).toBe(false);
  });

  test("matériel absent : caché à droite, dit sur la rangée une fois ajouté", async () => {
    const { w } = await open();
    expect(w.find("[data-tile=tirage]").exists()).toBe(false);
    expect(w.get("[data-testid=hidden-count]").text()).toContain("1 exercice caché");
    expect(w.get("[data-testid=filter]").text()).toBe("Filtrer · 1");
    await w.get("[data-testid=filter]").trigger("click");
    await flushPromises();
    inPage("only-mine").click();
    await flushPromises();
    expect(w.get("[data-testid=filter]").text()).toBe("Filtrer");
    await w.get("[data-tile=tirage] [data-add]").trigger("click");
    await flushPromises();
    const id = useDesk().form!.phases[1]!.steps[2]!.id;
    expect(w.get(`[data-step="${id}"] [data-testid=row-note]`).text()).toContain("Il te manque");
    expect(w.get("[data-testid=issues]").text()).toContain("à voir");
  });

  test("matériel pas décrit : ni filtre ni alerte", async () => {
    const state = make();
    state.materiel = { state: "absent", value: null, version: null } as never;
    const { w } = await open("/studio/seances/renfo/reglages", state);
    expect(w.find("[data-tile=tirage]").exists()).toBe(true);
    await w.get("[data-testid=filter]").trigger("click");
    await flushPromises();
    expect(inPage("only-mine")).toBeNull();
  });

  test("une seule rangée choisie ; Échap la rend au texte", async () => {
    const { w } = await open();
    expect(w.findAll("[data-dose]")).toHaveLength(0);
    await choose(w, "aaa");
    await choose(w, "bbb");
    expect(w.findAll("[data-chosen]").map((r) => r.attributes("data-step"))).toEqual(["bbb"]);
    expect(w.get("[data-step=aaa] [data-testid=dose]").text()).toBe("10 rép.");
    await w.get("[data-step=bbb]").trigger("keydown", { key: "Escape" });
    expect(w.findAll("[data-chosen]")).toHaveLength(0);
    expect(document.activeElement?.getAttribute("data-step")).toBe("bbb");
  });

  test("au clavier : le focus dans la dose choisit la rangée et passe au premier réglage", async () => {
    const { w } = await open();
    w.get<HTMLElement>("[data-step=bbb] [data-testid=dose-text]").element.focus();
    await flushPromises();
    expect(useDesk().chosen).toBe("bbb");
    const at = document.activeElement!;
    expect(at.closest("[data-dose]")?.getAttribute("data-dose")).toBe("sets");
    expect(at.closest("[data-step]")?.getAttribute("data-step")).toBe("bbb");
  });

  test("seconde ligne : seulement si le détail dit autre chose que la dose", async () => {
    const state = make();
    const [a, b] = state.studio.seances[0]!.phases[1]!.steps;
    a!.detail = "10 rép.";
    b!.detail = "Descendre lentement";
    const { w } = await open("/studio/seances/renfo/reglages", state);
    expect(w.find("[data-step=aaa] [data-testid=row-note]").exists()).toBe(false);
    expect(w.get("[data-step=bbb] [data-testid=row-note]").text()).toContain("Descendre");
  });

  test("« Ajouter un exercice » d'une phase : la droite la vise jusqu'à « × »", async () => {
    const { w } = await open();
    await w.get("[data-phase='0'] [data-testid=add-exercise]").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=shelf-title]").text()).toBe("Ajouter dans « Échauffement »");
    expect(document.activeElement?.getAttribute("data-testid")).toBe("shelf-search");
    await w.get("[data-tile=pompe] [data-add]").trigger("click");
    await flushPromises();
    expect(steps()[0]).toEqual(["Bouger", "Pompe"]);
    await w.get("[data-testid=cancel-replace]").trigger("click");
    await w.get("[data-tile=pompe] [data-add]").trigger("click");
    await flushPromises();
    expect(steps()).toEqual([
      ["Bouger", "Pompe"],
      ["Pompe", "Squat", "Pompe"],
    ]);
  });

  test("« Annuler » le retrait d'une phase : la droite ne vise plus la mauvaise", async () => {
    const { w } = await open();
    await menu(w, "[data-phase='0'] [data-testid=phase-menu]", "remove-phase");
    await w.get("[data-phase='0'] [data-testid=add-exercise]").trigger("click");
    expect(useDesk().adding).toEqual({ phase: 0 });
    useSeanceDrafts().undo("renfo");
    await flushPromises();
    expect(steps()).toHaveLength(2);
    expect(useDesk().adding).toBeNull();
  });

  test("ligne de texte : dans le menu de la phase, la rangée est montrée", async () => {
    const { w } = await open();
    await menu(w, "[data-phase='1'] [data-testid=phase-menu]", "add-text");
    expect(steps()[1]).toEqual(["Pompe", "Squat", "Ligne de texte"]);
    expect(document.activeElement?.textContent).toContain("Ligne de texte");
  });

  test("à gauche : les anciennes repliées et comptées, une recherche les ouvre", async () => {
    const state = make();
    state.studio.programmes = [
      {
        slug: "vieux",
        name: "Vieux",
        notes: "",
        start: "2025-01-06",
        weeks: 1,
        rules: [],
        blocks: [{ weeks: 1, days: { lun: { items: [{ seance: "autre" }] } }, changes: [] }],
      },
    ] as never;
    const { w, router } = await open("/studio/seances/renfo/reglages", state);
    const old = w.get<HTMLDetailsElement>("[data-group=old]");
    expect(old.element.open).toBe(false);
    expect(old.get("summary").text()).toContain("Anciennes · 1");
    await w.get("[data-testid=nav-search]").setValue("AUTR");
    expect(w.get<HTMLDetailsElement>("[data-group=old]").element.open).toBe(true);
    expect(w.findAll("[data-seance]").map((r) => r.attributes("data-seance"))).toEqual(["autre"]);
    await w.get("[data-testid=nav-search]").setValue("zzz");
    expect(w.text()).toContain("Aucune séance trouvée.");
    // La séance ouverte reste visible, même rangée avec les anciennes.
    await w.get("[data-testid=nav-search]").setValue("");
    expect(w.get<HTMLDetailsElement>("[data-group=old]").element.open).toBe(false);
    await router.push("/studio/seances/autre/reglages");
    await flushPromises();
    expect(w.get<HTMLDetailsElement>("[data-group=old]").element.open).toBe(true);
  });

  test("glisser une étape vers une autre phase", async () => {
    const { w } = await open();
    await w.get("[data-step=bbb] [data-testid=handle]").trigger("dragstart");
    await w.get("[data-phase='0']").trigger("drop", { clientY: 1 });
    expect(steps()).toEqual([["Bouger", "Squat"], ["Pompe"]]);
  });

  test("changer de séance garde le brouillon et le point « pas enregistré »", async () => {
    const { w, router } = await open();
    await w.get("[data-testid=title]").setValue("Renfo 2");
    await router.push("/studio/seances/autre/reglages");
    await flushPromises();
    expect(w.get<HTMLInputElement>("[data-testid=title]").element.value).toBe("Autre");
    expect(w.get("[data-seance=renfo]").find("[data-testid=dirty-dot]").exists()).toBe(true);
    await router.push("/studio/seances/renfo/reglages");
    await flushPromises();
    expect(w.get<HTMLInputElement>("[data-testid=title]").element.value).toBe("Renfo 2");
  });

  test("séance inconnue et note illisible : dites au centre", async () => {
    const state = make();
    state.invalid = [{ path: "data/seances/casse.md", text: "---", errors: ["titre absent"] }];
    const { w, router } = await open("/studio/seances/rien/reglages", state);
    expect(w.text()).toContain("Aucune séance « rien »");
    await router.push("/studio/seances/casse/reglages");
    await flushPromises();
    expect(w.text()).toContain("titre absent");
  });

  test("« ?etape= » montre la rangée", async () => {
    await open("/studio/seances/renfo/reglages?etape=bbb");
    expect(document.activeElement?.getAttribute("data-step")).toBe("bbb");
  });
});

describe("bureau : clavier et enregistrement", () => {
  test("Ctrl+S enregistre, Ctrl+Z annule hors d'un champ de texte", async () => {
    const { w } = await open();
    await choose(w, "aaa");
    await w.get("[data-step=aaa] [data-dose=sets] [data-bump='1']").trigger("click");
    const title = w.get("[data-testid=title]").element;
    expect(key("z", title).defaultPrevented).toBe(false);
    expect(useSeanceDrafts().isDirty("renfo")).toBe(true);
    expect(key("z").defaultPrevented).toBe(true);
    expect(useSeanceDrafts().isDirty("renfo")).toBe(false);

    await w.get("[data-testid=title]").setValue("Renfo 2");
    api.saveSeance.mockResolvedValue({ ok: false, error: "Refusé", status: 422 });
    expect(key("s").defaultPrevented).toBe(true);
    await flushPromises();
    expect(api.saveSeance).toHaveBeenCalledTimes(1);
    expect(w.get("[data-testid=desk-line]").text()).toContain("Refusé");
    expect(w.get<HTMLInputElement>("[data-testid=title]").element.value).toBe("Renfo 2");
  });

  test("note changée ailleurs : rien d'écrasé, le brouillon reste", async () => {
    const { w } = await open();
    await w.get("[data-testid=title]").setValue("Renfo 2");
    api.saveSeance.mockResolvedValue({ ok: false, error: "changée", status: 409, path: PATH });
    await w.get("[data-testid=save]").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=desk-line]").text()).toContain("Garder ma version");
    expect(useDesk().form!.title).toBe("Renfo 2");
  });

  test("fermer l'onglet avec un brouillon : le navigateur demande", async () => {
    const { w } = await open();
    const leave = () => {
      const e = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(leave()).toBe(false);
    await w.get("[data-testid=title]").setValue("X");
    expect(leave()).toBe(true);
  });
});

describe("envoyer au téléphone", () => {
  test("double clic : un seul envoi", async () => {
    const { w } = await open();
    let done!: (v: unknown) => void;
    api.sendToPhone.mockReturnValue(new Promise((r) => (done = r)));
    await w.get("[data-testid=send]").trigger("click");
    await w.get("[data-testid=send]").trigger("click");
    expect(api.sendToPhone).toHaveBeenCalledTimes(1);
    done({ ok: true, data: { code: "sent", published: true } });
    await flushPromises();
    expect(w.get("[data-testid=toast]").text()).toContain("Envoyé");
  });

  test("brouillon : demande d'abord ; matériel absent : « Envoyer quand même » force", async () => {
    const { w } = await open();
    api.sendToPhone.mockResolvedValue({
      ok: true,
      data: {
        code: "infeasible",
        seances: [{ slug: "renfo", title: "Renfo", step: "aaa", missing: ["élastique"] }],
      },
    });
    await w.get("[data-testid=send]").trigger("click");
    await flushPromises();
    const dialog = () => document.querySelector("[data-testid=send-dialog]")!;
    expect(dialog().textContent).toContain("élastique");
    [...dialog().querySelectorAll("button")]
      .find((b) => b.textContent?.includes("quand même"))!
      .click();
    await flushPromises();
    expect(api.sendToPhone).toHaveBeenLastCalledWith(true);
  });

  test("séance pas enregistrée : rien ne part avant l'accord", async () => {
    const { w } = await open();
    await w.get("[data-testid=title]").setValue("X");
    await w.get("[data-testid=send]").trigger("click");
    await flushPromises();
    expect(api.sendToPhone).not.toHaveBeenCalled();
    expect(document.querySelector("[data-testid=send-dialog]")!.textContent).toContain(
      "1 séance pas enregistrée",
    );
  });
});

describe("nouvelle séance", () => {
  test("vide : ouverte sur sa page, et écrite tout de suite", async () => {
    const { w, router } = await open();
    await w.get("[data-testid=new-seance]").trigger("click");
    await flushPromises();
    const q = <T extends HTMLElement>(id: string) =>
      document.querySelector<T>(`[data-testid="${id}"]`)!;
    q("new-empty").click();
    const name = q<HTMLInputElement>("new-name");
    name.value = "Renfo";
    name.dispatchEvent(new Event("input"));
    await flushPromises();
    api.saveSeance.mockReturnValue(new Promise(() => {}));
    q("new-create").click();
    // Nom déjà pris : l'adresse prend un numéro, l'autre séance n'est pas touchée.
    await vi.waitFor(() => expect(router.currentRoute.value.params.slug).toBe("renfo-2"));
    await flushPromises();
    expect(steps()).toEqual([[], [], []]);
    expect(api.saveSeance).toHaveBeenCalledOnce();
    expect(JSON.stringify(api.saveSeance.mock.calls[0])).toContain("renfo-2");
  });

  test("copie : étapes à nouveaux ids", async () => {
    const { router } = await open();
    await router.push("/studio/seances/_nouvelle?depuis=renfo");
    await flushPromises();
    api.saveSeance.mockReturnValue(new Promise(() => {}));
    const make = document.querySelector<HTMLElement>("[data-testid=new-create]")!;
    make.click();
    await vi.waitFor(() => expect(router.currentRoute.value.params.slug).toBe("renfo-copie"));
    await flushPromises();
    const ids = useDesk().form!.phases.flatMap((p) => p.steps.map((s) => s.id));
    expect(ids).toHaveLength(3);
    expect(ids).not.toContain("aaa");
  });
});

test("ma consigne : écrite tout de suite, à son exercice", async () => {
  await open();
  const next = make();
  next.studio.conseils = [
    {
      slug: "pompe",
      text: "Coudes serrés",
      source: "moi",
      anchor: { exercice: "pompe" },
      active: true,
      body: "",
    },
  ] as never;
  api.saveNote.mockResolvedValue({ ok: true, data: next });
  useDesk().consigne = "pompe";
  await flushPromises();
  const input = document.querySelector<HTMLInputElement>("[data-consigne='0']")!;
  input.value = "Coudes serrés";
  input.dispatchEvent(new Event("input"));
  await flushPromises();
  document.querySelector<HTMLElement>("[data-testid=consigne-dialog] [type=submit]")!.click();
  await flushPromises();
  expect(api.saveNote).toHaveBeenCalledTimes(1);
  expect(api.saveNote.mock.calls[0]![0]).toMatchObject({
    kind: "conseil",
    base: null,
    data: { text: "Coudes serrés", source: "moi" },
  });
  expect(useDesk().consigne).toBeNull();
});
