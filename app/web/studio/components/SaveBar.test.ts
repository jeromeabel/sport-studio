// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import { Button } from "@/components/ui/button";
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

  test("libellé d'annulation personnalisable", async () => {
    const w = mount(SaveBar, { props: { dirty: true, changes: [], cancelLabel: "Annuler" } });
    const b = w.findAll("button").find((x) => x.text() === "Annuler")!;
    await b.trigger("click");
    expect(w.emitted("cancel")).toHaveLength(1);
    expect(w.text()).not.toContain("Annuler les modifications");
  });

  test("libellés personnalisables", () => {
    const w = mount(SaveBar, {
      props: { dirty: false, changes: [], cleanLabel: "Rien à enregistrer" },
    });
    expect(w.text()).toContain("Rien à enregistrer");
  });

  test("bouton plein désactivé : contour estompé, sans fond ni opacité", () => {
    const w = mount(Button, { attrs: { disabled: true }, slots: { default: "Enregistrer" } });
    const cls = w.classes();
    expect(cls).toContain("disabled:border-outline-dim");
    expect(cls).toContain("disabled:bg-transparent");
    expect(cls).toContain("disabled:opacity-100");
    expect(cls).not.toContain("disabled:opacity-50");
  });

  test("compact : Annuler discret, une seule ligne", () => {
    const w = mount(SaveBar, { props: { dirty: true, changes: [], compact: true } });
    const cancel = w.findAll("button").find((b) => b.text() === "Annuler les modifications")!;
    expect(cancel.classes()).not.toContain("bg-secondary");
    expect(cancel.classes()).not.toContain("bg-primary");
    expect(w.classes()).not.toContain("flex-wrap");
    expect(w.find(".ml-auto").classes()).not.toContain("flex-wrap");
  });

  test("non compact : Annuler secondaire, conteneur qui passe à la ligne", () => {
    const w = mount(SaveBar, { props: { dirty: true, changes: [] } });
    const cancel = w.findAll("button").find((b) => b.text() === "Annuler les modifications")!;
    expect(cancel.classes()).toContain("bg-secondary");
    expect(w.classes()).toContain("flex-wrap");
  });
});
