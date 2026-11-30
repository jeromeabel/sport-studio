// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import { HEALTH_LINE } from "../../domain/imprevu";
import NoteSheet from "./NoteSheet.vue";

const byText = (t: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === t);
const click = async (el: Element | null | undefined) => {
  (el as HTMLElement).click();
  await flushPromises();
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("NoteSheet", () => {
  test("douleur 5 : ligne soignant, puis enregistrement", async () => {
    const w = mount(NoteSheet, { props: { open: true, note: "dur" }, attachTo: document.body });
    await flushPromises();
    expect(document.body.textContent).not.toContain(HEALTH_LINE);
    await click(document.querySelector('[data-testid="pain-5"]'));
    expect(document.body.textContent).toContain("En cas de doute, voir avec le soignant.");
    await click(byText("Enregistrer"));
    expect(w.emitted("save")?.[0]).toEqual([{ note: "dur", pain: 5 }]);
  });

  test("douleur facultative et effaçable", async () => {
    const w = mount(NoteSheet, {
      props: { open: true, note: "ok", pain: 2 },
      attachTo: document.body,
    });
    await flushPromises();
    await click(byText("Effacer la douleur"));
    await click(byText("Enregistrer"));
    expect(w.emitted("save")?.[0]).toEqual([{ note: "ok" }]);
  });
});

describe("NoteSheet, boutons pleins", () => {
  test("après le choix d'une douleur, au plus un bouton plein", async () => {
    mount(NoteSheet, { props: { open: true, note: "" }, attachTo: document.body });
    await flushPromises();
    await click(document.querySelector('[data-testid="pain-5"]'));
    expect(document.querySelectorAll('[data-variant="default"]').length).toBeLessThanOrEqual(1);
  });
});
