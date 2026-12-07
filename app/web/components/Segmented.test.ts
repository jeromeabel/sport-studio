// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import Segmented from "./Segmented.vue";

const options = [
  { id: "mois", label: "Mois" },
  { id: "liste", label: "Liste" },
];

test("un bouton par option, aria-pressed et inversion sur l'actif", () => {
  const w = mount(Segmented, { props: { options, modelValue: "liste" } });
  expect(w.find("[role=group]").exists()).toBe(true);
  const mois = w.get("[data-testid=seg-mois]");
  const liste = w.get("[data-testid=seg-liste]");
  expect(mois.attributes("aria-pressed")).toBe("false");
  expect(liste.attributes("aria-pressed")).toBe("true");
  expect(liste.classes()).toEqual(expect.arrayContaining(["bg-foreground", "text-background"]));
  expect(mois.classes()).not.toContain("bg-foreground");
  expect(liste.classes()).not.toContain("truncate");
});

test("un clic émet update:modelValue avec l'id", async () => {
  const w = mount(Segmented, { props: { options, modelValue: "mois" } });
  await w.get("[data-testid=seg-liste]").trigger("click");
  expect(w.emitted("update:modelValue")).toEqual([["liste"]]);
});
