// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import type { Ref } from "../../../domain/refs";
import type { StudioState } from "../../../node/studio-state";
import { useStudioStore } from "../store";
import RefEditor from "./RefEditor.vue";

beforeEach(() => {
  setActivePinia(createPinia());
  useStudioStore().state = {
    root: "/s",
    studio: { exercises: [{ slug: "pont", name: "Pont" }], seances: [] },
    cibles: {
      sources: [{ id: "affiche", titre: "Affiche ponts", exercices: ["pont"] }],
      savoir: [],
    },
  } as unknown as StudioState;
});

const make = (modelValue: Ref[] = [], over = {}) =>
  mount(RefEditor, {
    props: { modelValue, self: "exercice:pont", ...over },
    global: { stubs: { RouterLink: true } },
  });
const web = (n: number): Ref => ({ titre: `Page ${n}`, url: `https://exemple.org/${n}` });

describe("RefEditor", () => {
  it("adresse collée : demande un titre, puis ajoute", async () => {
    const w = make([web(1)]);
    await w.get("[data-testid=ref-open]").trigger("click");
    await w.get("[data-testid=ref-query]").setValue(" https://exemple.org/2 ");
    expect(w.get("[data-testid=ref-add-url]").attributes("disabled")).toBeDefined();
    await w.get("[data-testid=ref-title]").setValue("Page 2");
    await w.get("[data-testid=ref-add-url]").trigger("click");
    expect(w.emitted("update:modelValue")).toEqual([[[web(1), web(2)]]]);
    expect(w.find("[data-testid=ref-query]").exists()).toBe(false);
  });
  it("adresse déjà là ou illisible : dit pourquoi, n'ajoute rien", async () => {
    const w = make([web(1)]);
    await w.get("[data-testid=ref-open]").trigger("click");
    await w.get("[data-testid=ref-query]").setValue("https://exemple.org/1");
    expect(w.get("[role=alert]").text()).toBe("Ce lien est déjà là.");
    await w.get("[data-testid=ref-query]").setValue("https://");
    expect(w.get("[role=alert]").text()).toBe("Cette adresse n'est pas lisible.");
    expect(w.emitted("update:modelValue")).toBeUndefined();
  });
  it("champ vide : propose la source lue pour l'exercice", async () => {
    const w = make();
    await w.get("[data-testid=ref-open]").trigger("click");
    await w.get("[data-testid=ref-choices] button").trigger("click");
    expect(w.emitted("update:modelValue")).toEqual([
      [[{ titre: "Affiche ponts", vers: "source:affiche" }]],
    ]);
  });
  it("trois liens : plus d'ajout ; retirer en enlève un", async () => {
    const w = make([web(1), web(2), web(3)]);
    expect(w.find("[data-testid=ref-open]").exists()).toBe(false);
    await w.get("button[aria-label='Retirer « Page 2 »']").trigger("click");
    expect(w.emitted("update:modelValue")).toEqual([[[web(1), web(3)]]]);
  });
});
