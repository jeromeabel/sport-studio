// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import SaveBar from "./SaveBar.vue";

describe("SaveBar", () => {
  test("non modifiée : « Aucune modification », pas d'« Annuler »", () => {
    const w = mount(SaveBar, { props: { dirty: false, changes: [] } });
    expect(w.text()).toContain("Aucune modification");
    expect(w.text()).not.toContain("Annuler les modifications");
  });

  test("modifiée : « Modifié », chaque changement, « Annuler » émet cancel", async () => {
    const w = mount(SaveBar, {
      props: { dirty: true, changes: ["Planche : tenue 20 → 25 s", "Pont : 2 → 3 séries"] },
      slots: { actions: "<button>Enregistrer</button>" },
    });
    expect(w.text()).toContain("Modifié");
    expect(w.text()).toContain("Planche : tenue 20 → 25 s");
    expect(w.text()).toContain("Pont : 2 → 3 séries");
    expect(w.text()).toContain("Enregistrer");
    await w
      .findAll("button")
      .find((b) => b.text() === "Annuler les modifications")!
      .trigger("click");
    expect(w.emitted("cancel")).toHaveLength(1);
  });

  test("libellés personnalisables", () => {
    const w = mount(SaveBar, {
      props: { dirty: false, changes: [], cleanLabel: "Rien à enregistrer" },
    });
    expect(w.text()).toContain("Rien à enregistrer");
  });
});
