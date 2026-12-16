// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

import PrevButton from "./PrevButton.vue";

describe("PrevButton", () => {
  it("montre toujours « Précédent » et porte l'aria-label donné", () => {
    const w = mount(PrevButton, { props: { label: "Précédent : revenir à l'étape d'avant" } });
    expect(w.text()).toBe("Précédent");
    expect(w.attributes("aria-label")).toBe("Précédent : revenir à l'étape d'avant");
    expect(w.find(".sr-only").exists()).toBe(false);
  });

  it("émet click, sauf désactivé", async () => {
    const w = mount(PrevButton, { props: { label: "x" } });
    await w.trigger("click");
    expect(w.emitted("click")).toHaveLength(1);
    const off = mount(PrevButton, { props: { label: "x", disabled: true } });
    expect(off.attributes("disabled")).toBeDefined();
    await off.trigger("click");
    expect(off.emitted("click")).toBeUndefined();
  });
});
