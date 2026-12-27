// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import type { StudioState } from "./api";
import { groupRows, moveInGroup, newRow, objectifsOf, useMoi, type ObjectifRow } from "./moi";
import { studioClock } from "./programme";
import { studioRoutes } from "./routes";
import { useStudioStore } from "./store";
import StudioShell from "./StudioShell.vue";

const api = vi.hoisted(() => ({
  getState: vi.fn(),
  getProfilNote: vi.fn(),
  saveProfilNote: vi.fn(),
}));
vi.mock("./api", async (original) => ({ ...(await original<object>()), ...api }));

const exercise = (slug: string, name: string, more: object = {}) => ({
  slug,
  name,
  type: "renfo",
  zones: ["bras"],
  equipment: [],
  postures: [{ image: `${slug}.png`, label: "Bas" }],
  private: false,
  cues: [],
  notes: "",
  ...more,
});
const make = (): StudioState =>
  ({
    studio: {
      exercises: [
        exercise("tapis", "Gainage au sol", { equipment: ["matelas"] }),
        exercise("tirage", "Tirage", { equipment: ["elastique"] }),
      ],
      seances: [
        {
          slug: "dos",
          title: "Dos",
          notes: "",
          phases: [{ title: "Corps", steps: [{ id: "aaa", slug: "tirage", label: "Tirage" }] }],
        },
      ],
      programmes: [],
      conseils: [],
      reperes: [
        {
          slug: "tractions",
          label: "Test tractions",
          kind: "nombre",
          how: [],
          paliers: [1],
          every: 4,
          order: 1,
          objectifs: ["monter"],
        },
      ],
    },
    errors: [],
    warnings: [],
    invalid: [],
    versions: { "data/reperes/tractions.md": "r1" },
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

const NOTES: Record<string, object> = {
  materiel: {
    name: "materiel",
    present: true,
    version: "m1",
    data: { interieur: ["matelas", "elastique"], exterieur: [], dehors: [] },
    body: "Une gourde.\n",
  },
  objectifs: {
    name: "objectifs",
    present: true,
    version: "o1",
    data: {
      objectifs: [
        { id: "monter", texte: "Monter à la barre", rang: "prioritaire" },
        { id: "dormir", texte: "Bien dormir", rang: "general" },
      ],
    },
    body: "",
  },
};

let w: VueWrapper;
async function open(path: string) {
  const state = make();
  api.getState.mockResolvedValue({ ok: true, data: state });
  useStudioStore().apply(state);
  const router = createRouter({ history: createMemoryHistory(), routes: studioRoutes });
  await router.push(path);
  w = mount(StudioShell, { attachTo: document.body, global: { plugins: [router] } });
  await vi.waitFor(() => {
    if (!w.find("[data-testid=moi-aside]").exists()) throw new Error("pas encore");
  });
  await flushPromises();
  return router;
}
const saved = (name: string, more: object = {}) =>
  api.saveProfilNote.mockResolvedValue({
    ok: true,
    data: { note: { ...NOTES[name], version: "v2", ...more }, state: make() },
  });

beforeEach(() => {
  setActivePinia(createPinia());
  localStorage.clear();
  vi.clearAllMocks();
  vi.spyOn(studioClock, "today").mockReturnValue("2026-05-06");
  api.getProfilNote.mockImplementation(async (n: string) => ({
    ok: true,
    data: structuredClone(NOTES[n]),
  }));
});
afterEach(() => w?.unmount());

const openRow = (i: number) =>
  w.findAll("[data-row]")[i]!.find("[data-testid=open-row]").exists()
    ? w.findAll("[data-row]")[i]!.get("[data-testid=open-row]").trigger("click")
    : Promise.resolve();

describe("objectifs", () => {
  test("un identifiant neuf vient du texte, sans reprendre celui d'un objectif retiré", () => {
    const before = [{ id: "courir", texte: "Courir", rang: "general" as const }];
    const row = { ...newRow(), texte: "  Courir ", indicateur: " " };
    expect(objectifsOf([row], before)).toEqual([
      { id: "courir-2", texte: "Courir", rang: "general" },
    ]);
    expect(objectifsOf([{ ...newRow(), texte: "!!" }], [])[0]!.id).toBe("objectif");
  });

  test("le nom court d'un objectif survit à l'enregistrement", () => {
    const row = { ...newRow(), id: "courir", texte: "Courir longtemps", court: "Courir" };
    expect(objectifsOf([row], [])).toEqual([
      { id: "courir", texte: "Courir longtemps", court: "Courir", rang: "general" },
    ]);
  });

  test("ce que le formulaire ne montre pas survit ; un indicateur vidé part", () => {
    const before = [
      {
        id: "courir",
        texte: "Courir",
        rang: "general" as const,
        indicateur: "Vieux",
        titre: "Courir loin",
        etapes: ["Un tour", "Deux tours"],
        methode: [{ texte: "Lentement" }],
      },
    ];
    const row = { ...newRow(), id: "courir", texte: "Courir encore", indicateur: "" };
    expect(objectifsOf([row], before)).toEqual([
      {
        id: "courir",
        texte: "Courir encore",
        rang: "general",
        titre: "Courir loin",
        etapes: ["Un tour", "Deux tours"],
        methode: [{ texte: "Lentement" }],
      },
    ]);
  });

  const row = (id: string, prioritaire: boolean) => ({ ...newRow(), id, texte: id, prioritaire });

  test("prioritaires puis généraux ; monter reste dans son groupe", () => {
    const rows = [row("a", false), row("b", true), row("c", false), row("d", true)];
    const ids = (l: readonly ObjectifRow[]) => l.map((r) => r.id);
    expect(groupRows(rows).map((g) => [g.title, ids(g.rows)])).toEqual([
      ["Prioritaires", ["b", "d"]],
      ["Généraux", ["a", "c"]],
    ]);
    expect(ids(moveInGroup(rows, rows[2]!.key, -1))).toEqual(["c", "b", "a", "d"]);
    expect(ids(moveInGroup(rows, rows[1]!.key, -1))).toEqual(["a", "b", "c", "d"]);
  });

  test("en lecture ; toucher une ligne l'ouvre en champ, une seule à la fois", async () => {
    await open("/studio/objectifs/modifier");
    expect(w.find("[data-field=texte]").exists()).toBe(false);
    expect(w.findAll("[data-testid=open-row]")).toHaveLength(2);
    await openRow(1);
    expect((w.get("[data-field=texte]").element as HTMLTextAreaElement).value).toBe("Bien dormir");
    await openRow(0);
    expect(w.findAll("[data-field=texte]")).toHaveLength(1);
    await w.get("[data-testid=close-row]").trigger("click");
    expect(w.find("[data-field=texte]").exists()).toBe(false);
    expect(useMoi().isDirty("objectifs")).toBe(false);
  });

  test("retirer un objectif suivi nomme ses tests, puis envoie leur version", async () => {
    await open("/studio/objectifs/modifier");
    await openRow(0);
    await w.get("[data-testid=remove]").trigger("click");
    expect(w.get("[data-testid=ask-remove]").text()).toContain("« Test tractions »");
    expect(w.get("[data-testid=followers]").text()).toBe("Test tractions");
    await w.get("[data-testid=sure]").trigger("click");
    saved("objectifs");
    await w.get("[data-testid=save]").trigger("click");
    await flushPromises();
    expect(api.saveProfilNote.mock.calls[0]![1]).toMatchObject({
      version: "o1",
      data: { objectifs: [{ id: "dormir" }] },
      bases: { "data/reperes/tractions.md": "r1" },
    });
  });

  test("un seul objectif ne se retire pas ; un texte vide ne s'enregistre pas", async () => {
    await open("/studio/objectifs/modifier");
    await openRow(1);
    await w.get("[data-testid=remove]").trigger("click");
    await openRow(0);
    expect(w.get("[data-testid=remove]").attributes("disabled")).toBeDefined();
    await w.get("[data-field=texte]").setValue(" ");
    await w.get("[data-testid=save]").trigger("click");
    expect(api.saveProfilNote).not.toHaveBeenCalled();
    expect(w.get("[data-testid=moi-line]").text()).toContain("Un objectif est vide.");
    await w.get("[data-testid=cancel]").trigger("click");
    expect(w.findAll("[data-row]")).toHaveLength(2);
    expect(w.get("[data-testid=save]").text()).toBe("Enregistré");
  });

  test("cité par une idée ouverte : refus, avec le lien", async () => {
    await open("/studio/objectifs/modifier");
    await openRow(1);
    await w.get("[data-testid=remove]").trigger("click");
    api.saveProfilNote.mockResolvedValue({
      ok: false,
      status: 422,
      error: "cité par une idée",
      propositions: ["idee"],
    });
    await w.get("[data-testid=save]").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=moi-line] a").attributes("href")).toBe("/studio/propositions/idee");
  });
});

test("rien du profil dans le navigateur", async () => {
  await open("/studio/objectifs/modifier");
  await openRow(1);
  await w.get("[data-field=texte]").setValue("Partir en bateau");
  await flushPromises();
  expect(JSON.stringify({ ...localStorage })).not.toMatch(/bateau|barre/);
});

test("tests : la liste à gauche, l'éditeur au centre, son aperçu à droite", async () => {
  await open("/studio/tests/tractions");
  expect(w.get("[data-testid=tests-nav]").text()).toContain("Test tractions");
  await vi.waitFor(() => {
    if (!w.get("#studio-aside").element.childElementCount) throw new Error("pas d'aperçu");
  });
  expect(w.get('nav[aria-label="Studio"] [aria-current=page]').text()).toBe("Objectifs");
});

describe("saisi pendant l'enregistrement", () => {
  async function during(name: "materiel" | "objectifs", type: () => void, note: object) {
    const moi = useMoi();
    let done!: (v: unknown) => void;
    api.saveProfilNote.mockReturnValue(new Promise((r) => (done = r)));
    const saving = moi.save(name, "ok");
    type();
    done({ ok: true, data: { note: { ...NOTES[name], version: "v2", ...note }, state: make() } });
    expect(await saving).toBe(true);
    return moi;
  }

  test("matériel : la suite reste à enregistrer, sur la nouvelle version", async () => {
    const moi = useMoi();
    await moi.load("materiel");
    moi.materiel!.body = "Un";
    await during("materiel", () => (moi.materiel!.body = "Un deux"), { body: "Un" });
    expect(moi.materiel!.body).toBe("Un deux");
    expect(moi.isDirty("materiel")).toBe(true);
    expect(moi.materielNote!.version).toBe("v2");
  });

  test("objectif nouveau : garde l'identifiant qu'il vient de recevoir", async () => {
    const moi = useMoi();
    await moi.load("objectifs");
    const row = { ...newRow(), texte: "Courir" };
    moi.objectifs!.rows.push(row);
    const objectifs = objectifsOf(moi.objectifs!.rows, moi.objectifsNote!.data!.objectifs);
    await during("objectifs", () => (moi.objectifs!.rows.at(-1)!.texte = "Courir loin"), {
      data: { objectifs },
    });
    expect(moi.objectifs!.rows.at(-1)).toMatchObject({ id: "courir", texte: "Courir loin" });
    expect(moi.isDirty("objectifs")).toBe(true);
  });
});
