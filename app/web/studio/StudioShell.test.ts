// @vitest-environment jsdom
import { flushPromises, shallowMount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { nextTick } from "vue";
import { createMemoryHistory, createRouter, RouterLink } from "vue-router";
import { useDesk } from "./desk";
import { useProgrammeDrafts } from "./programme-drafts";
import { planState } from "./plan-fixture";
import { studioRoutes } from "./routes";
import { useSeanceDrafts } from "./seance-drafts";
import { useStudioStore } from "./store";
import StudioShell from "./StudioShell.vue";

vi.mock("../stores/app", () => ({ appDeps: { db: { bundle: { get: vi.fn() } } } }));

/** Les mêmes adresses et `meta`, sans charger les écrans. */
const flat = studioRoutes[0]!
  .children!.filter((r) => r.name && !r.redirect)
  .map((r) => ({
    path: `/studio/${r.path}`,
    name: r.name!,
    meta: r.meta ?? {},
    component: { template: "<i/>" },
  }));
/** Le menu « … », comme s'il était ouvert. */
const open_ = { template: "<div><slot /></div>" };
async function open(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: flat });
  await router.push(path);
  const w = shallowMount(StudioShell, {
    global: {
      plugins: [router],
      stubs: {
        RouterLink: false,
        HistoryButtons: false,
        DropdownMenuRoot: open_,
        DropdownMenuPortal: open_,
        DropdownMenuContent: open_,
        DropdownMenuItem: open_,
      },
    },
  });
  await flushPromises();
  return w;
}

beforeEach(() => {
  setActivePinia(createPinia());
  useStudioStore().apply(planState({ materiel: { state: "absent", value: null } }));
});

describe("StudioShell", () => {
  test("le texte grandit sur un grand écran, dans le studio seulement", async () => {
    const w = await open("/studio/seances");
    expect(document.documentElement.classList.contains("studio")).toBe(true);
    w.unmount();
    expect(document.documentElement.classList.contains("studio")).toBe(false);
  });

  test("au calendrier, le message se pose sous le mois et ne couvre aucun jour", async () => {
    const place = async (path: string) =>
      (await open(path)).get("[data-testid=toast]").element.parentElement!.className;
    expect(await place("/studio/calendrier")).toContain("items-start");
    expect(await place("/studio/seances")).toContain("items-center");
  });

  test.each([
    ["/studio/profil", "Profil"],
    ["/studio/profil/materiel", "Profil"],
    ["/studio/tests", "Objectifs"],
    ["/studio/objectifs/modifier", "Objectifs"],
    ["/studio/objectifs/2", "Objectifs"],
    ["/studio/plan/plan-a", "Plan"],
    ["/studio/programmes/plan-a", "Plan"],
    ["/studio/seances/renfo-a", "Séances"],
    ["/studio/calendrier", "Calendrier"],
    ["/studio/exercices", "Exercices"],
    ["/studio/exercices/pompe-essai", "Exercices"],
  ])("%s : seul « %s » est actif", async (path, label) => {
    const w = await open(path);
    const active = w.findAllComponents(RouterLink).filter((l) => l.attributes("aria-current"));
    expect(active.map((l) => l.text())).toEqual([label]);
  });

  test("les idées du coach sont dans « … », pas dans les rubriques", async () => {
    const w = await open("/studio/propositions");
    const nav = w.get("nav[aria-label=Studio]");
    expect(nav.findAll("a").map((a) => a.text())).toEqual([
      "Profil",
      "Objectifs",
      "Plan",
      "Calendrier",
      "Séances",
      "Exercices",
    ]);
    expect(nav.find("[aria-current]").exists()).toBe(false);
    const link = w.get("[data-testid=ideas-link]");
    expect(link.attributes("href")).toBe("/studio/propositions");
    expect(link.text()).toContain("Idées du coach");
  });

  test("la page Plan prend toute la largeur, les autres gardent les colonnes", async () => {
    const wide = await open("/studio/plan/plan-a");
    expect(wide.find("studio-columns-stub").exists()).toBe(false);
    for (const path of ["/studio/seances", "/studio/seances/renfo-a"])
      expect((await open(path)).find("studio-columns-stub").exists()).toBe(false);
    const old = await open("/studio/seances/renfo-a/reglages");
    expect(old.find("studio-columns-stub").exists()).toBe(true);
  });

  test("« Nouvelle séance » est dans « … »", async () => {
    const w = await open("/studio/seances");
    await w.get("[data-testid=menu-new-seance]").trigger("select");
    expect(useDesk().creating).toEqual({ from: null });
  });

  test.each(["/studio/seances/renfo-a", "/studio/seances/renfo-a/reglages"])(
    "Ctrl+Z annule sur %s",
    async (path) => {
      await open(path);
      const drafts = useSeanceDrafts();
      drafts.open("renfo-a");
      useDesk().open("renfo-a");
      const before = drafts.get("renfo-a")!.draft.form.title;
      drafts.editForm("renfo-a", (f) => ({ ...f, title: "Autre" }));
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }));
      expect(drafts.get("renfo-a")!.draft.form.title).toBe(before);
    },
  );

  test("Ctrl+Z annule sur la page Plan", async () => {
    await open("/studio/plan/plan-a");
    const drafts = useProgrammeDrafts();
    drafts.open("plan-a");
    drafts.edit((d) => ({ ...d, name: "Plan B" }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }));
    expect(drafts.entry!.draft.name).toBe("Plan A");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Z", ctrlKey: true, shiftKey: true }));
    expect(drafts.entry!.draft.name).toBe("Plan B");
  });

  test("les boutons de l'en-tête annulent et refont ; absents sans rien d'ouvert", async () => {
    const empty = await open("/studio/calendrier");
    expect(empty.find("#studio-tools [data-testid=undo]").exists()).toBe(false);
    empty.unmount();
    const w = await open("/studio/plan/plan-a");
    const drafts = useProgrammeDrafts();
    drafts.open("plan-a");
    await nextTick();
    const button = (name: string) => w.get(`#studio-tools [data-testid=${name}]`);
    expect(button("undo").attributes("disabled")).toBeDefined();
    drafts.edit((d) => ({ ...d, name: "Plan B" }));
    await nextTick();
    await button("undo").trigger("click");
    expect(drafts.entry!.draft.name).toBe("Plan A");
    await button("redo").trigger("click");
    expect(drafts.entry!.draft.name).toBe("Plan B");
  });
});
