// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import type { JournalEntry } from "../../../domain/journal";
import { planState } from "../plan-fixture";
import { studioClock } from "../programme";
import { useSeanceDrafts } from "../seance-drafts";
import { useStudioStore } from "../store";
import CalendarPage from "./CalendarPage.vue";

const api = vi.hoisted(() => ({ getJournal: vi.fn(), postJournal: vi.fn() }));
vi.mock("../api", async (original) => ({ ...(await original<object>()), ...api }));

let view: VueWrapper | null = null;
const today = studioClock.today;
const stub = { template: "<i/>" };
const ok = (entries: object[]) => ({ ok: true, data: { entries } });
const seance = (over: object = {}): JournalEntry =>
  ({
    kind: "seance",
    id: "s1",
    date: "2026-12-01",
    seance: "renfo-a",
    startedAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:20:00.000Z",
    durationSec: 1200,
    note: "",
    steps: [],
    ...over,
  }) as unknown as JournalEntry;

async function open(path = "/studio/calendrier") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/calendrier", name: "studio-calendar", component: stub },
      { path: "/:all(.*)*", component: stub },
    ],
  });
  await router.push(path);
  view = mount(CalendarPage, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return { w: view, router };
}
const day = (w: VueWrapper, date: string) => w.get(`[data-testid=week-day][data-date="${date}"]`);
const button = (w: VueWrapper, text: string) => w.findAll("button").find((b) => b.text() === text);
const posted = () => api.postJournal.mock.calls.map((c) => c[0] as Record<string, unknown>);

beforeEach(() => {
  setActivePinia(createPinia());
  studioClock.today = () => "2026-12-01";
  api.getJournal.mockReset().mockResolvedValue(ok([]));
  api.postJournal.mockReset().mockImplementation(async (e: object) => ok([e]));
  useStudioStore().apply(planState());
});
afterEach(() => {
  studioClock.today = today;
  view?.unmount();
  view = null;
});

describe("CalendarPage : lire", () => {
  test("le mois, la semaine d'aujourd'hui et le prévu", async () => {
    const { w } = await open();
    expect(w.get("h1").text()).toBe("Décembre 2026");
    expect(w.get("[data-testid=week-title]").text()).toContain("Semaine du 30 nov.");
    expect(w.get("[data-testid=week-title]").text()).toContain("semaine 1 du plan");
    expect(w.findAll("[data-testid=week-day]")).toHaveLength(7);
    expect(day(w, "2026-12-01").text()).toContain("Renfo A");
    expect(day(w, "2026-12-01").text()).toContain("Aujourd'hui");
    expect(day(w, "2026-12-02").text()).toContain("Rien");
    expect(w.get("[aria-current=date]").attributes("aria-label")).toContain("1");
  });

  test("avant la première lecture du journal, rien n'est affirmé", async () => {
    api.getJournal.mockReturnValue(new Promise(() => {}));
    const { w } = await open();
    expect(w.text()).not.toContain("Rien de noté");
    expect(w.find("[data-testid=week-day]").exists()).toBe(false);
  });

  test("journal illisible : un message, pas de calendrier, et réessayer", async () => {
    api.getJournal.mockResolvedValueOnce({ ok: false, status: 422, error: "note illisible" });
    const { w } = await open();
    expect(w.get("[role=alert]").text()).toContain("note illisible");
    expect(w.find("[data-testid=week-day]").exists()).toBe(false);
    await button(w, "Réessayer")!.trigger("click");
    await flushPromises();
    expect(w.find("[role=alert]").exists()).toBe(false);
    expect(w.findAll("[data-testid=week-day]")).toHaveLength(7);
  });

  test("choisir un jour du mois : sa semaine, et l'adresse le retient", async () => {
    const { w, router } = await open();
    await w.get('[data-testid=month-cell][data-date="2026-12-10"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.jour).toBe("2026-12-10");
    expect(w.get("[data-testid=week-title]").text()).toContain("Semaine du 7 déc.");
    expect(w.find('[data-date="2026-12-10"][aria-pressed=true]').exists()).toBe(true);
  });

  test("toucher un jour de la semaine : sa rangée reste sous le pointeur", async () => {
    const scroll = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    const { w } = await open();
    const li = day(w, "2026-12-04");
    // La rangée remonte de 37 px quand le jour choisi au-dessus se referme.
    vi.spyOn(li.element, "getBoundingClientRect").mockImplementation(
      () => ({ top: li.attributes("data-chosen") === "true" ? 463 : 500 }) as DOMRect,
    );
    await li.get("[data-testid=choose-day]").trigger("click");
    await flushPromises();
    expect(scroll).toHaveBeenCalledWith(0, -37);
    // Page déjà en haut : rien à défiler, le jour refermé garde la place qui manque.
    expect(day(w, "2026-12-01").attributes("style")).toContain("min-height: 37px");
    scroll.mockRestore();
  });

  test("un jour d'un autre mois ne change pas le mois montré", async () => {
    const { w } = await open("/studio/calendrier?mois=2026-12&jour=2026-11-30");
    expect(w.get("h1").text()).toBe("Décembre 2026");
    expect(w.get("[data-testid=week-title]").text()).toContain("Semaine du 30 nov.");
  });

  test("mois d'avant et d'après, bornés à ce qu'il y a à voir", async () => {
    const { w } = await open();
    expect(w.get('[aria-label="Mois d\'après"]').attributes("disabled")).toBeDefined();
    await w.get('[aria-label="Mois d\'avant"]').trigger("click");
    await flushPromises();
    expect(w.get("h1").text()).toBe("Novembre 2026");
    expect(w.get('[aria-label="Mois d\'avant"]').attributes("disabled")).toBeDefined();
  });

  test("changer de mois : la semaine de droite est dans le mois montré", async () => {
    const { w, router } = await open();
    await w.get('[aria-label="Mois d\'avant"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query).toMatchObject({ mois: "2026-11", jour: "2026-11-01" });
    await w.get('[aria-label="Mois d\'après"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query).toMatchObject({ mois: "2026-12", jour: "2026-12-01" });
  });

  test("une adresse fausse ramène à aujourd'hui", async () => {
    const { w } = await open("/studio/calendrier?mois=2026-99&jour=hier");
    expect(w.get("h1").text()).toBe("Décembre 2026");
    expect(day(w, "2026-12-01").attributes("data-chosen")).toBe("true");
  });

  test("sans plan : le journal se lit encore", async () => {
    const s = planState();
    s.studio.programmes = [];
    useStudioStore().apply(s);
    api.getJournal.mockResolvedValue(ok([seance()]));
    const { w } = await open();
    expect(w.get("[data-testid=week-title]").text()).not.toContain("du plan");
    expect(day(w, "2026-12-01").text()).toContain("Fait");
  });

  test("les états du jour se disent, pas seulement en couleur", async () => {
    api.getJournal.mockResolvedValue(ok([seance()]));
    const { w } = await open();
    const label = w
      .get('[data-testid=month-cell][data-date="2026-12-01"]')
      .attributes("aria-label");
    expect(label).toContain("Force");
    expect(label).toContain("fait");
  });
});

describe("CalendarPage : notes", () => {
  test("le jour choisi les montre, les autres en donnent le nombre", async () => {
    api.getJournal.mockResolvedValue(ok([seance({ note: "Bien passé" })]));
    const { w } = await open();
    expect(day(w, "2026-12-01").text()).toContain("Bien passé");
    await day(w, "2026-12-03").get("[data-testid=choose-day]").trigger("click");
    await flushPromises();
    expect(day(w, "2026-12-01").text()).not.toContain("Bien passé");
    await button(w, "1 note")!.trigger("click");
    await flushPromises();
    expect(day(w, "2026-12-01").text()).toContain("Bien passé");
  });

  test("la réponse du coach porte son signe, une note seule non", async () => {
    const state = planState();
    state.studio.reponses = [
      { slug: "r1", date: "2026-12-01", entry: "s1", note: "Bien passé", text: "Garde ce rythme." },
    ];
    useStudioStore().apply(state);
    api.getJournal.mockResolvedValue(
      ok([
        seance({ note: "Bien passé" }),
        seance({ id: "s2", seance: "autre", note: "Sans suite" }),
      ]),
    );
    const { w } = await open();
    const [answered, alone] = w.findAll("[data-testid=day-note]");
    expect(answered!.text()).toContain("Garde ce rythme.");
    expect(answered!.text()).toContain("Réponse du coach");
    expect(answered!.find("[data-testid=coach-badge]").exists()).toBe(true);
    expect(alone!.find("[data-testid=coach-badge]").exists()).toBe(false);
  });

  test("une longue note est coupée, puis entière, puis réduite", async () => {
    const note = `${"mot ".repeat(80)}fin`;
    api.getJournal.mockResolvedValue(ok([seance({ note })]));
    const { w } = await open();
    expect(w.text()).not.toContain("fin »");
    await button(w, "Voir la note entière")!.trigger("click");
    expect(w.text()).toContain("fin »");
    await button(w, "Réduire")!.trigger("click");
    expect(w.text()).not.toContain("fin »");
  });

  test("plus de trois notes : les autres se demandent", async () => {
    const entries = [1, 2, 3, 4].map((n) =>
      seance({ id: `s${n}`, seance: `autre-${n}`, note: `note numéro ${n}` }),
    );
    api.getJournal.mockResolvedValue(ok(entries));
    const { w } = await open();
    expect(w.findAll("[data-testid=day-note]")).toHaveLength(3);
    await button(w, "Voir l'autre note")!.trigger("click");
    expect(w.findAll("[data-testid=day-note]")).toHaveLength(4);
  });
});

describe("CalendarPage : gestes", () => {
  test("« Je l'ai fait » écrit au journal, « Pas fait » le défait", async () => {
    const { w } = await open();
    await button(w, "Je l'ai fait")!.trigger("click");
    await flushPromises();
    expect(posted()[0]).toMatchObject({
      kind: "seance",
      status: "declared",
      seance: "renfo-a",
      date: "2026-12-01",
    });
    expect(day(w, "2026-12-01").text()).toContain("Fait");
    expect(button(w, "Pas fait")).toBeDefined();
    const drafts = useSeanceDrafts();
    expect(drafts.toast?.text).toContain("pas sur le téléphone");
    // Le retour est déjà sur la ligne : le message n'en offre pas un second.
    expect(drafts.toast?.undo).toBe(false);
    api.postJournal.mockResolvedValue(ok([]));
    await button(w, "Pas fait")!.trigger("click");
    await flushPromises();
    expect(posted()[1]).toMatchObject({ id: posted()[0]!.id, removed: true });
    expect(drafts.toast?.undo).toBe(false);
    expect(button(w, "Je l'ai fait")).toBeDefined();
  });

  test("« Décaler au lendemain », puis « Remettre »", async () => {
    const { w } = await open();
    await button(w, "Décaler au lendemain")!.trigger("click");
    await flushPromises();
    expect(posted()[0]).toMatchObject({ kind: "imprevu", choice: "moved", to: "2026-12-02" });
    expect(day(w, "2026-12-01").text()).toContain("Décalé au 2 déc.");
    expect(day(w, "2026-12-02").text()).toContain("Renfo A");
    api.postJournal.mockResolvedValue(ok([]));
    await button(w, "Remettre")!.trigger("click");
    await flushPromises();
    expect(posted()[1]).toMatchObject({ id: posted()[0]!.id, removed: true });
  });

  test("« Pas fait » hors du plan : la ligne part, le message garde « Annuler »", async () => {
    const e = seance({ status: "declared", durationSec: 0, date: "2026-11-30" });
    api.getJournal.mockResolvedValue(ok([e]));
    const { w } = await open("/studio/calendrier?mois=2026-11&jour=2026-11-30");
    api.postJournal.mockResolvedValue(ok([]));
    await button(w, "Pas fait")!.trigger("click");
    await flushPromises();
    useSeanceDrafts().undoToast();
    await flushPromises();
    expect(posted()[1]).toMatchObject({ id: "s1" });
    expect(posted()[1]).not.toHaveProperty("removed");
  });

  test("les gestes ne sont que sur le jour choisi", async () => {
    const { w } = await open();
    expect(day(w, "2026-12-03").findAll("button")).toHaveLength(1);
    expect(day(w, "2026-12-01").findAll(".action").length).toBeGreaterThan(0);
  });

  test("un double clic n'écrit qu'une fois", async () => {
    api.postJournal.mockReturnValue(new Promise(() => {}));
    const { w } = await open();
    const b = button(w, "Je l'ai fait")!;
    void b.trigger("click");
    void b.trigger("click");
    await flushPromises();
    expect(api.postJournal).toHaveBeenCalledTimes(1);
  });

  test("écriture refusée : un message, le journal est relu, rien n'est dit fait", async () => {
    api.postJournal.mockResolvedValue({ ok: false, status: 409, error: "déjà noté autrement" });
    const { w } = await open();
    await button(w, "Je l'ai fait")!.trigger("click");
    await flushPromises();
    expect(useStudioStore().error).toContain("déjà noté autrement");
    expect(api.getJournal).toHaveBeenCalledTimes(2);
    expect(useSeanceDrafts().toast).toBeNull();
    expect(button(w, "Je l'ai fait")).toBeDefined();
  });

  test("dimanche : ni bouton pour décaler, ni phrase", async () => {
    studioClock.today = () => "2026-12-06";
    const s = planState();
    const p = s.studio.programmes[0]!;
    p.blocks[0]!.days = { dim: { items: [{ seance: "renfo-a", main: true }] } } as never;
    useStudioStore().apply(s);
    const { w } = await open();
    expect(button(w, "Décaler au lendemain")).toBeUndefined();
    expect(day(w, "2026-12-06").text()).not.toContain("lendemain");
  });
});
