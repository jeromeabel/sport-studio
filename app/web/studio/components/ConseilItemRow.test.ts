// @vitest-environment jsdom
import { afterEach, expect, test } from "vitest";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import type { ConseilItem } from "../../../domain/proposition";
import ConseilItemRow from "./ConseilItemRow.vue";

enableAutoUnmount(afterEach);

const props = {
  anchor: "",
  refs: [],
  errors: [],
  locked: false,
  busy: false,
};

test("désactiver : affiche le slug et le texte du conseil visé", () => {
  const w = mount(ConseilItemRow, {
    props: {
      ...props,
      item: { id: "c2", action: "deactivate", target: "vieux", why: "Acquis", refs: [] },
      targetText: "Souffler en montant",
    },
  });
  expect(w.text()).toContain("vieux");
  expect(w.find("[data-testid=target-text]").text()).toBe("Souffler en montant");
});

test("désactiver : sans texte connu, seul le slug", () => {
  const w = mount(ConseilItemRow, {
    props: {
      ...props,
      item: { id: "c2", action: "deactivate", target: "vieux", why: "Acquis", refs: [] },
    },
  });
  expect(w.find("[data-testid=target-text]").exists()).toBe(false);
});

const addItem: ConseilItem = { id: "c1", action: "add", text: "Souffler", why: "Test", refs: [] };

test("le champ suit item.final quand la prop change après montage", async () => {
  const w = mount(ConseilItemRow, { props: { ...props, item: addItem } });
  await w.find("[data-action=modify]").trigger("click");
  expect((w.find("[data-field=final]").element as HTMLInputElement).value).toBe("Souffler");
  await w.setProps({ item: { ...addItem, decision: "modified", final: "Expirer" } });
  expect((w.find("[data-field=final]").element as HTMLInputElement).value).toBe("Expirer");
});

test("locked : ni boutons ni champ (non actionnable)", () => {
  const w = mount(ConseilItemRow, { props: { ...props, locked: true, item: addItem } });
  expect(w.find("button").exists()).toBe(false);
  expect(w.find("[data-field=final]").exists()).toBe(false);
});

test("un item neuf mais égal ne écrase pas la saisie en cours", async () => {
  const w = mount(ConseilItemRow, { props: { ...props, item: addItem } });
  await w.find("[data-action=modify]").trigger("click");
  await w.find("[data-field=final]").setValue("Ma saisie");
  await w.setProps({ item: { ...addItem } });
  expect((w.find("[data-field=final]").element as HTMLInputElement).value).toBe("Ma saisie");
});
