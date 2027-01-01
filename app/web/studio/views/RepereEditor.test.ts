// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import type { StudioState } from "../api";
import { useStudioStore } from "../store";
import RepereEditor from "./RepereEditor.vue";

vi.mock("../api", () => ({ getState: vi.fn(), saveNote: vi.fn(), deleteNote: vi.fn() }));
const api = await import("../api");

const PATH = "data/reperes/pompes.md";
const state = (): StudioState =>
  ({
    studio: {
      exercises: [],
      seances: [],
      programmes: [],
      conseils: [],
      reperes: [
        {
          slug: "pompes",
          kind: "nombre",
          label: "Pompes",
          how: ["Corps droit"],
          every: 1,
          order: 100,
          paliers: [5, 10, 15],
          objectifs: ["haut-du-corps"],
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

async function mountEditor(slug: string | null, query = "", data = state()) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/tests", name: "studio-tests", component: Stub },
      { path: "/studio/tests/_nouveau", name: "studio-test-new", component: Stub },
      { path: "/studio/tests/:slug", name: "studio-test", component: Stub },
    ],
  });
  await router.push((slug ? `/studio/tests/${slug}` : "/studio/tests/_nouveau") + query);
  await router.isReady();
  useStudioStore().state = data;
  const w = mount(RepereEditor, { props: { slug }, global: { plugins: [router] } });
  await flushPromises();
  return { w, router };
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.mocked(api.saveNote).mockReset();
  vi.mocked(api.deleteNote).mockReset();
  vi.mocked(api.getState).mockResolvedValue({ ok: true, data: state() });
});

describe("RepereEditor", () => {
  test("ouvre un repère : champs remplis, type figé, enregistrer désactivé tant qu'intact", async () => {
    const { w } = await mountEditor("pompes");
    expect((w.find("[data-field=label]").element as HTMLInputElement).value).toBe("Pompes");
    expect(w.find("[data-field=kind]").attributes("disabled")).toBeDefined();
    expect(w.find("[data-testid=save]").attributes("disabled")).toBeDefined();
  });

  test("modifier puis enregistrer : saveNote avec base, objectifs gardés", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: state() });
    const { w } = await mountEditor("pompes");
    await w.find("[data-field=label]").setValue("Pompes strictes");
    await w.find("[data-field=decides]").setValue("Choisit la variante");
    await w.find("[data-movement=pousser]").setValue(true);
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(api.saveNote).toHaveBeenCalledWith({
      kind: "repere",
      slug: "pompes",
      base: "v1",
      data: {
        kind: "nombre",
        label: "Pompes strictes",
        paliers: [5, 10, 15],
        how: ["Corps droit"],
        decides: "Choisit la variante",
        movements: ["pousser"],
        objectifs: ["haut-du-corps"],
      },
    });
  });

  test("libellé vide : erreur nommée, enregistrement bloqué", async () => {
    const { w } = await mountEditor("pompes");
    await w.find("[data-field=label]").setValue("");
    expect(w.find("[data-testid=label-error]").text()).toBe("Le libellé est obligatoire.");
    expect(w.find("[data-testid=save]").attributes("disabled")).toBeDefined();
  });

  test("« toutes les n semaines » à 0 : erreur", async () => {
    const { w } = await mountEditor("pompes");
    await w.find("[data-field=every]").setValue(0);
    expect(w.find("[data-testid=every-error]").text()).toBe("Au moins une semaine.");
  });

  test("en pause : la note de pause apparaît", async () => {
    const { w } = await mountEditor("pompes");
    expect(w.find("[data-field=statusNote]").exists()).toBe(false);
    await w.find("[data-field=paused]").setValue(true);
    expect(w.find("[data-field=statusNote]").exists()).toBe(true);
  });

  test("création : le slug suit le libellé, type libre", async () => {
    const { w } = await mountEditor(null);
    expect(w.find("[data-field=kind]").attributes("disabled")).toBeUndefined();
    await w.find("[data-field=label]").setValue("Équilibre sur un pied");
    expect((w.find("[data-field=slug]").element as HTMLInputElement).value).toBe(
      "equilibre-sur-un-pied",
    );
  });

  test("longueur : ni paliers ni bilan de départ, même passés d'un autre type", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: state() });
    const { w } = await mountEditor(null);
    await w.find("[data-field=label]").setValue("Tour de taille");
    expect(w.findComponent({ name: "PalierList" }).exists()).toBe(true);
    await w.find("[data-field=depart]").setValue(true);
    await w.find("[data-field=kind]").setValue("longueur");
    expect(w.find("[data-field=kind] option:checked").text()).toBe("Longueur (cm)");
    expect(w.findComponent({ name: "PalierList" }).exists()).toBe(false);
    expect(w.find("[data-field=depart]").exists()).toBe(false);
    expect(w.find("[data-testid=paliers-error]").exists()).toBe(false);
    expect(w.find("[data-testid=preview-number]").text()).toBe("Une mesure à saisir (cm).");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(api.saveNote).toHaveBeenCalledWith({
      kind: "repere",
      slug: "tour-de-taille",
      base: null,
      data: { kind: "longueur", label: "Tour de taille" },
    });
  });

  test("longueur existante : type figé sans parler de paliers, pas de gestes, lignes en lecture", async () => {
    const s = state();
    s.studio.reperes = [
      {
        slug: "tour",
        kind: "longueur",
        label: "Tour",
        how: [],
        paliers: [],
        every: 4,
        order: 9,
        lignes: [{ valeur: 80.5, libelle: "ligne basse" }],
      },
    ] as unknown as NonNullable<typeof s.studio.reperes>;
    const { w } = await mountEditor("tour", "", s);
    expect(w.find("label[for=re-kind]").text()).toBe(
      "Type (figé : il change le sens des résultats)",
    );
    expect(w.find("[data-movement]").exists()).toBe(false);
    expect(w.find("[data-testid=lignes]").text()).toContain("ligne basse (80,5)");
  });

  test("création : slug déjà pris refusé", async () => {
    const { w } = await mountEditor(null);
    await w.find("[data-field=label]").setValue("Pompes");
    expect(w.text()).toContain("Ce slug existe déjà.");
  });

  test("palier : quantité et première marche, erreur si au-delà des paliers", async () => {
    const { w } = await mountEditor(null);
    await w.find("[data-field=kind]").setValue("palier");
    await w.find("[data-field=debut]").setValue(3);
    expect(w.find("[data-testid=debut-error]").text()).toBe(
      "La première marche doit être l'un des paliers.",
    );
  });

  test("repère existant : retirer et déplacer désactivés, ajouter et retoucher libres", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: state() });
    const { w } = await mountEditor("pompes");
    expect(w.findAll("[data-testid=palier]")).toHaveLength(3);
    for (const label of ["Retirer 2", "Monter 2", "Descendre 2"]) {
      expect(w.find(`[aria-label="${label}"]`).attributes("disabled")).toBeDefined();
    }
    await w.find("[data-action=palier-add]").trigger("click");
    expect(w.findAll("[data-testid=palier]")).toHaveLength(4);
    expect(w.find('[aria-label="Retirer 4"]').attributes("disabled")).toBeUndefined();
    await w.find('[aria-label="Palier 4"]').setValue("20");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(api.saveNote).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ paliers: [5, 10, 15, 20] }) }),
    );
  });

  test("repère existant : un texte échangé avec un autre palier bloque l'enregistrement", async () => {
    const { w } = await mountEditor("pompes");
    await w.find('[aria-label="Palier 1"]').setValue("10");
    await w.find('[aria-label="Palier 2"]').setValue("5");
    expect(w.find("[data-testid=renumber-error]").exists()).toBe(true);
    expect(w.find("[data-testid=save]").attributes("disabled")).toBeDefined();
  });

  test("création : tout est libre, image choisie dans le catalogue, obligatoire au départ", async () => {
    const { w } = await mountEditor(null);
    await w.find("[data-action=palier-add]").trigger("click");
    expect(w.find('[aria-label="Retirer 2"]').attributes("disabled")).toBeUndefined();
    expect(w.find('[aria-label="Descendre 1"]').attributes("disabled")).toBeUndefined();
    await w.find("[data-field=depart]").setValue(true);
    expect(w.find("[data-testid=images-error]").text()).toBe(
      "Le bilan de départ demande une image à chaque palier.",
    );
    await w.find('[aria-label="Retirer 2"]').trigger("click");
    expect(w.findAll("[data-testid=palier]")).toHaveLength(1);
  });

  test("aperçu : la question (ou le libellé) et une mesure à saisir pour un nombre", async () => {
    const { w } = await mountEditor("pompes");
    expect(w.find("[data-testid=bilan-preview] h2").text()).toBe("Pompes");
    expect(w.find("[data-testid=preview-number]").exists()).toBe(true);
    await w.find("[data-field=question]").setValue("Combien de pompes ?");
    expect(w.find("[data-testid=bilan-preview] h2").text()).toBe("Combien de pompes ?");
  });

  test("suppression refusée : les séances citantes sont nommées", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.mocked(api.deleteNote).mockResolvedValue({
      ok: false,
      status: 422,
      error: "cité",
      usedBy: ["bilan-demo"],
    } as never);
    const { w } = await mountEditor("pompes");
    await w.find("[data-testid=delete]").trigger("click");
    await flushPromises();
    expect(w.find("[role=alert]").text()).toContain("bilan-demo");
  });

  test("dupliquer ouvre la création avec ?depuis, formulaire copié sans slug", async () => {
    const { w, router } = await mountEditor("pompes");
    await w.find("[data-testid=duplicate]").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/studio/tests/_nouveau?depuis=pompes");
    const c = await mountEditor(null, "?depuis=pompes");
    expect(c.w.find("[data-field=label]").element).toHaveProperty("value", "Pompes (copie)");
    expect(c.w.find("[data-field=slug]").element).toHaveProperty("value", "pompes-copie");
  });
});
