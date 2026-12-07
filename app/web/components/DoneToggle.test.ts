// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import DoneToggle from "./DoneToggle.vue";

test("fait : aria-pressed vrai, inversion, libellé accessible, pas de coupe", () => {
  const w = mount(DoneToggle, { props: { done: true, name: "Une pause très longue à lire" } });
  const b = w.get("button");
  expect(b.attributes("aria-pressed")).toBe("true");
  expect(b.attributes("aria-label")).toBe("Fait : Une pause très longue à lire");
  expect(b.classes()).toEqual(
    expect.arrayContaining(["bg-foreground", "text-background", "min-h-12", "min-w-16"]),
  );
  expect(b.classes()).not.toContain("truncate");
  expect(b.text()).toBe("Fait");
});

test("pas fait : aria-pressed faux, bord franc, pas d'inversion ; libellé au choix", () => {
  const w = mount(DoneToggle, { props: { done: false, name: "Marche", label: "Tenu" } });
  const b = w.get("button");
  expect(b.attributes("aria-pressed")).toBe("false");
  expect(b.attributes("aria-label")).toBe("Tenu : Marche");
  expect(b.classes()).toContain("border-border-strong");
  expect(b.classes()).not.toContain("bg-foreground");
});

test("un clic émet toggle", async () => {
  const w = mount(DoneToggle, { props: { done: false, name: "x" } });
  await w.get("button").trigger("click");
  expect(w.emitted("toggle")).toHaveLength(1);
});
