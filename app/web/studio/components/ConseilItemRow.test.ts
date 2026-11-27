// @vitest-environment jsdom
import { afterEach, expect, test } from "vitest";
import { enableAutoUnmount, mount } from "@vue/test-utils";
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
