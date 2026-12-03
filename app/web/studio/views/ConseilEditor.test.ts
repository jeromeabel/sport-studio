// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import type { StudioState } from "../api";
import { useStudioStore } from "../store";
import ConseilEditor from "./ConseilEditor.vue";

vi.mock("../api", () => ({ getState: vi.fn(), saveNote: vi.fn(), deleteNote: vi.fn() }));
const api = await import("../api");

const PATH = "data/conseils/planche-1.md";
const state = (): StudioState =>
  ({
    studio: {
      exercises: [{ slug: "planche", name: "Planche" }],
      seances: [{ slug: "renfo", title: "Renfo de base" }],
      programmes: [],
      conseils: [
        {
          slug: "planche-1",
          text: "Souffler en montant",
          source: "moi",
          anchor: { exercice: "planche" },
          date: "2026-11-01",
          active: true,
          notes: "Détail.",
        },
      ],
    },
    errors: [],
    warnings: [],
    invalid: [],
    versions: { [PATH]: "v1" },
    comments: { [PATH]: false },
    propositions: [],
    journal: [],
    bundle: null,
    root: "/r",
  }) as unknown as StudioState;

const Stub = { template: "<div />" };
enableAutoUnmount(afterEach);

async function mountEditor(slug: string | null, query = "", tweak?: (s: StudioState) => void) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/conseils", name: "studio-conseils", component: Stub },
      { path: "/studio/conseils/_nouveau", name: "studio-conseil-new", component: Stub },
      { path: "/studio/conseils/:slug", name: "studio-conseil", component: Stub },
    ],
  });
  await router.push((slug ? `/studio/conseils/${slug}` : "/studio/conseils/_nouveau") + query);
  await router.isReady();
  const st = state();
  tweak?.(st);
  useStudioStore().state = st;
  const w = mount(ConseilEditor, { props: { slug }, global: { plugins: [router] } });
  await flushPromises();
  return { w, router };
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.mocked(api.saveNote).mockReset();
  vi.mocked(api.deleteNote).mockReset();
  vi.mocked(api.getState).mockResolvedValue({ ok: true, data: state() });
});

describe("ConseilEditor", () => {
  test("compteur n/120", async () => {
    const { w } = await mountEditor("planche-1");
    expect(w.find("[data-testid=counter]").text()).toBe("19/120");
    await w.find("[data-field=text]").setValue("x".repeat(121));
    expect(w.find("[data-testid=counter]").text()).toBe("121/120");
    expect(w.find("[data-testid=save]").attributes("disabled")).toBeDefined();
  });

  test("source soignant : aide sur la citation exacte", async () => {
    const { w } = await mountEditor("planche-1");
    expect(w.find("[data-testid=source-help]").exists()).toBe(false);
    await w.find("[data-field=source]").setValue("soignant");
    expect(w.find("[data-testid=source-help]").text()).toBe(
      "extrait exact de l'avis, cité tel quel, daté",
    );
  });

  test("coller du texte multiligne : refusé avec le message clair, rien de collé", async () => {
    const { w } = await mountEditor("planche-1");
    const input = w.find("[data-field=text]");
    const ev = new Event("paste", { bubbles: true, cancelable: true });
    Object.assign(ev, { clipboardData: { getData: () => "ligne 1\nligne 2" } });
    input.element.dispatchEvent(ev);
    await flushPromises();
    expect(ev.defaultPrevented).toBe(true);
    expect(w.find("[data-testid=text-error]").text()).toBe(
      "une seule ligne, 120 caractères au plus",
    );
    const ok = new Event("paste", { bubbles: true, cancelable: true });
    Object.assign(ok, { clipboardData: { getData: () => "une ligne" } });
    input.element.dispatchEvent(ok);
    expect(ok.defaultPrevented).toBe(false);
  });

  test("enregistrer appelle saveNote avec la base et le payload", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: state() });
    const { w } = await mountEditor("planche-1");
    await w.find("[data-field=text]").setValue("Expirer en montant");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(api.saveNote).toHaveBeenCalledWith({
      kind: "conseil",
      slug: "planche-1",
      base: "v1",
      data: {
        text: "Expirer en montant",
        source: "moi",
        anchor: { exercice: "planche" },
        date: "2026-11-01",
      },
      body: "Détail.",
    });
  });

  test("bascule actif : enregistre active false", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: state() });
    const { w } = await mountEditor("planche-1");
    await w.find("[data-field=active]").setValue(false);
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(vi.mocked(api.saveNote).mock.calls[0]![0].data).toMatchObject({ active: false });
  });

  test("422 : message de champ sous le texte", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({
      ok: false,
      status: 422,
      error: "invalide",
      fields: { text: "120 caractères au plus" },
    });
    const { w } = await mountEditor("planche-1");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(w.find("[data-testid=text-error]").text()).toBe("120 caractères au plus");
  });

  test("409 : bandeau de conflit", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: false, status: 409, error: "modifiée" });
    const { w } = await mountEditor("planche-1");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(w.text()).toContain("Recharger");
  });

  test("création : ancre pré-remplie par ?exercice=, slug proposé, base nulle", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: state() });
    const { w } = await mountEditor(null, "?exercice=planche");
    expect((w.find("[data-field=target]").element as HTMLSelectElement).value).toBe("planche");
    expect((w.find("[data-field=slug]").element as HTMLInputElement).value).toBe("planche-2");
    await w.find("[data-field=text]").setValue("Dos neutre");
    await w.find("form").trigger("submit");
    await flushPromises();
    const req = vi.mocked(api.saveNote).mock.calls[0]![0];
    expect(req).toMatchObject({ kind: "conseil", slug: "planche-2", base: null });
    expect(req.data).toMatchObject({ source: "moi", anchor: { exercice: "planche" } });
  });

  test("création : ?seance= pré-remplit une ancre séance", async () => {
    const { w } = await mountEditor(null, "?seance=renfo");
    expect((w.find("[data-field=kind]").element as HTMLSelectElement).value).toBe("seance");
    expect((w.find("[data-field=target]").element as HTMLSelectElement).value).toBe("renfo");
  });

  test("texte multiligne : message du schéma visible, rien n'est enregistré", async () => {
    const { w } = await mountEditor("planche-1", "", (st) => {
      st.studio.conseils[0]!.text = "ligne un\nligne deux";
    });
    expect(w.find("[data-testid=text-error]").text()).toBe(
      "une seule ligne, 120 caractères au plus",
    );
    await w.find("form").trigger("submit");
    expect(api.saveNote).not.toHaveBeenCalled();
  });

  test("date invalide : message visible", async () => {
    const { w } = await mountEditor("planche-1");
    await w.find("[data-field=date]").setValue("hier");
    expect(w.find("[data-testid=date-error]").text()).toBe("format attendu : AAAA-MM-JJ");
  });
});
