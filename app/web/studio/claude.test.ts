// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { AskClaude, ClaudeLine, StudioState } from "./api";
import { useClaude } from "./claude";
import { useColumns } from "./columns";
import { studioClock } from "./programme";
import { studioRoutes } from "./routes";
import { useSeanceDrafts } from "./seance-drafts";
import { useStudioStore } from "./store";
import StudioShell from "./StudioShell.vue";

type Ask = (q: AskClaude, say: (l: ClaudeLine) => void, signal: AbortSignal) => Promise<void>;
const api = vi.hoisted(() => ({
  getState: vi.fn(),
  getProfilNote: vi.fn(),
  askClaude: vi.fn(),
  findReferences: vi.fn(),
  getReference: vi.fn(),
}));
vi.mock("./api", async (original) => ({ ...(await original<object>()), ...api }));

const SECRET = "Texte privé du profil";
const exercise = (slug: string, name: string) => ({
  slug,
  name,
  type: "renfo",
  movement: "pousser",
  zones: ["bras"],
  equipment: [],
  dose: { sets: 3, reps: 10 },
  postures: [{ image: `${slug}.png`, label: "Bas" }],
  private: false,
  cues: [],
  notes: "",
});
const make = () =>
  ({
    studio: {
      exercises: [exercise("pompe", "Pompe"), exercise("dips", "Dips")],
      seances: [
        {
          slug: "renfo",
          title: "Renfo",
          notes: "",
          phases: [{ title: "Corps", steps: [{ id: "aaa", slug: "pompe", label: "Pompe" }] }],
        },
      ],
      programmes: [],
      conseils: [],
      reperes: [],
    },
    errors: [],
    warnings: [],
    invalid: [],
    versions: { "data/seances/renfo.md": "v1" },
    comments: {},
    propositions: [],
    journal: null,
    bundle: null,
    root: "/x",
    materiel: { state: "absent", value: null, version: null },
    objectifs: { state: "absent", value: null, version: null },
    modeles: { items: [], errors: [] },
    regles: { items: [], errors: [] },
    cibles: { sources: [], savoir: [] },
  }) as unknown as StudioState;

let w: VueWrapper;
async function open(path: string) {
  const state = make();
  api.getState.mockResolvedValue({ ok: true, data: state });
  api.getProfilNote.mockImplementation((name: string) =>
    Promise.resolve({
      ok: true,
      data:
        name === "objectifs"
          ? {
              name,
              present: true,
              version: "1",
              data: { objectifs: [{ id: "a", texte: SECRET, rang: "prioritaire" }] },
              body: "",
            }
          : { name, present: true, version: "1", text: SECRET, data: {}, body: SECRET },
    }),
  );
  useStudioStore().apply(state);
  const router = createRouter({ history: createMemoryHistory(), routes: studioRoutes });
  await router.push(path);
  w = mount(StudioShell, { attachTo: document.body, global: { plugins: [router] } });
  await flushPromises();
  await flushPromises();
  return router;
}
const answers = (...lines: ClaudeLine[]) =>
  api.askClaude.mockImplementation((async (_q, say) => lines.forEach(say)) as Ask);
const asked = (n = 0) => api.askClaude.mock.calls[n]![0] as AskClaude;
const SESSION = "0a1b2c3d-1111-2222-3333-444455556666";

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
  vi.clearAllMocks();
  studioClock.today = () => "2026-12-22";
});
afterEach(() => w?.unmount());

describe("conversation", () => {
  test("suit la réponse, puis continue la même conversation", async () => {
    const c = useClaude();
    answers({ step: "Lit « renfo »" }, { text: "Oui." }, { end: true, session: SESSION });
    await c.ask(" Bien ? ", "écran");
    expect(c.messages.map((m) => m.text)).toEqual(["Bien ?", "Oui."]);
    expect(c.busy).toBe(false);
    await c.ask("Et après ?", "");
    expect(asked(0).session).toBeUndefined();
    expect(asked(1).session).toBe(SESSION);
  });
  test("une question refusée revient dans le champ", async () => {
    const c = useClaude();
    answers({ error: "Claude n'est pas là." });
    await c.ask("Bien ?", "");
    expect(c.question).toBe("Bien ?");
    expect(c.messages.at(-1)!.error).toBe("Claude n'est pas là.");
  });
  test("arrêter garde le texte reçu et ignore la suite", async () => {
    const c = useClaude();
    let late: (l: ClaudeLine) => void = () => {};
    let signal!: AbortSignal;
    api.askClaude.mockImplementation(((_q, say, s) => {
      late = say;
      signal = s;
      say({ text: "Début" });
      return new Promise(() => {});
    }) as Ask);
    void c.ask("Bien ?", "");
    c.stop();
    late({ text: " et suite" });
    expect(signal.aborted).toBe(true);
    expect(c.messages.at(-1)).toMatchObject({ text: "Début", stopped: true });
    expect(c.busy).toBe(false);
  });
  test("le profil, une fois lu, le reste jusqu'à une nouvelle conversation", async () => {
    const c = useClaude();
    answers({ text: "Oui." }, { end: true, session: SESSION });
    c.profil = true;
    await c.ask("Bien ?", "");
    c.profil = false;
    await c.ask("Et après ?", "");
    expect(asked(1).profil).toBe(true);
    c.clear();
    expect([c.profil, c.shared, c.session, c.messages.length]).toEqual([
      false,
      false,
      undefined,
      0,
    ]);
  });
});

describe("à côté de ce qu'on modifie", () => {
  async function ask(text: string) {
    await w.get("[data-right-tab=claude]").trigger("click");
    await w.get("[data-testid=claude-question]").setValue(text);
    await w.get("[data-testid=claude-question]").trigger("keydown", { key: "Enter" });
    await flushPromises();
  }
  test("envoie la séance ouverte ; un exercice cité s'ajoute d'un geste", async () => {
    await open("/studio/seances/renfo/reglages");
    answers({ text: "Ajoute [Dips](exercice:dips)." }, { end: true, session: SESSION });
    await ask("Que manque-t-il ?");
    expect(asked().screen).toContain('"slug":"pompe"');
    expect(asked().profil).toBe(false);
    const answer = w.get("[data-testid=claude-answer]");
    expect(answer.text()).toContain("Ajoute Dips.");
    await answer.get("[data-testid=line-add]").trigger("click");
    const steps = useSeanceDrafts()
      .get("renfo")!
      .draft.form.phases.flatMap((p) => p.steps);
    expect(steps.map((s) => ("slug" in s ? s.slug : ""))).toEqual(["pompe", "dips"]);
  });
  test("Maj+Entrée ne fait qu'aller à la ligne", async () => {
    await open("/studio/seances/renfo/reglages");
    await w.get("[data-right-tab=claude]").trigger("click");
    const field = w.get("[data-testid=claude-question]");
    await field.setValue("Une");
    await field.trigger("keydown", { key: "Enter", shiftKey: true });
    expect(api.askClaude).not.toHaveBeenCalled();
  });
  test.each(["/studio/profil/notes", "/studio/profil/objectifs", "/studio/profil/contexte"])(
    "%s : aucun texte du profil ne part ni ne reste dans le navigateur",
    async (path) => {
      await open(path);
      answers({ text: "Oui." }, { end: true, session: SESSION });
      await ask("Que travailler ?");
      expect(JSON.stringify(asked())).not.toContain(SECRET);
      expect(asked().profil).toBe(false);
      expect(JSON.stringify({ ...localStorage })).not.toContain(SECRET);
    },
  );
  test("la vue d'ensemble de Moi montre les objectifs et ouvre Claude", async () => {
    await open("/studio/profil/notes");
    expect(w.get("[data-testid=home-goals]").text()).toContain(SECRET);
    await w.get("[data-testid=home-claude]").trigger("click");
    expect(useColumns().tab).toBe("claude");
    expect(w.find("[data-testid=claude-panel]").exists()).toBe(true);
  });
  test("les flèches passent d'un onglet à l'autre", async () => {
    await open("/studio/seances/renfo/reglages");
    api.findReferences.mockResolvedValue({ ok: true, data: [] });
    await w.get("[data-right-tab=work]").trigger("keydown", { key: "ArrowRight" });
    expect(w.get("[data-right-tab=refs]").attributes("aria-selected")).toBe("true");
    await w.get("[data-right-tab=refs]").trigger("keydown", { key: "End" });
    expect(useColumns().tab).toBe("claude");
  });
  test("une référence se lit, son exercice s'ajoute, on revient à la liste", async () => {
    await open("/studio/seances/renfo/reglages");
    const ref = { kind: "source", id: "video", titre: "Dos", sub: "Vidéo", exercices: ["dips"] };
    api.findReferences.mockResolvedValue({ ok: true, data: [ref] });
    api.getReference.mockResolvedValue({ ok: true, data: { ...ref, body: "Pour le dos." } });
    await w.get("[data-right-tab=refs]").trigger("click");
    await flushPromises();
    await w.get("[data-ref='source/video']").trigger("click");
    await flushPromises();
    const panel = w.get("[data-testid=refs-panel]");
    expect(panel.text()).toContain("Pour le dos.");
    expect(panel.get("[data-testid=line-add]").attributes("aria-label")).toContain("Dips");
    await panel.get("[data-testid=refs-back]").trigger("click");
    await flushPromises();
    expect(document.activeElement?.getAttribute("data-ref")).toBe("source/video");
  });
  test("l'équilibre signale les exercices du même geste, brouillon compris", async () => {
    await open("/studio/seances/renfo/reglages");
    const balance = () => w.get("[data-testid=balance]");
    expect(balance().find("[data-testid=together]").exists()).toBe(false);
    answers({ text: "[Dips](exercice:dips)" }, { end: true, session: SESSION });
    await ask("Quoi ?");
    await w.get("[data-testid=claude-answer] [data-testid=line-add]").trigger("click");
    expect(balance().get("[data-testid=together]").text()).toContain("Pompe, Dips");
  });
});
