// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { Bike } from "@lucide/vue";
import { afterEach, describe, expect, test } from "vitest";
import ActivitySheet from "./ActivitySheet.vue";

const byText = (t: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === t);
const click = async (el: Element | null | undefined) => {
  (el as HTMLElement).click();
  await flushPromises();
};
const sheet = (props: Record<string, unknown> = {}) =>
  mount(ActivitySheet, {
    props: { open: true, label: "Vélo", icon: Bike, ...props },
    attachTo: document.body,
  });

afterEach(() => {
  document.body.innerHTML = "";
});

describe("ActivitySheet", () => {
  test("affiche les minutes données", async () => {
    sheet({ minutes: 40 });
    await flushPromises();
    expect(document.body.textContent).toContain("40 min");
  });

  test("moins 5 puis enregistrer", async () => {
    const w = sheet({ minutes: 40 });
    await flushPromises();
    await click(document.querySelector('[aria-label="Diminuer : Durée"]'));
    await click(byText("C'est fait"));
    expect(w.emitted("save")?.[0]).toEqual([{ durationMin: 35 }]);
  });

  test("entrée déjà écrite : « Enregistrer »", async () => {
    const w = sheet({ minutes: 40, editing: true });
    await flushPromises();
    await click(byText("Enregistrer"));
    expect(w.emitted("save")?.[0]).toEqual([{ durationMin: 40 }]);
  });

  test("défaut 30 min, note saisie", async () => {
    const w = sheet();
    await flushPromises();
    expect(document.body.textContent).toContain("30 min");
    const ta = document.querySelector("textarea") as HTMLTextAreaElement;
    ta.value = " bien ";
    ta.dispatchEvent(new Event("input"));
    await click(byText("C'est fait"));
    expect(w.emitted("save")?.[0]).toEqual([{ durationMin: 30, note: "bien" }]);
  });

  test("poignée et « Annuler » : ferme sans rien enregistrer, un seul bouton plein", async () => {
    const w = sheet();
    await flushPromises();
    expect(document.querySelector("[data-testid=sheet-handle]")).not.toBeNull();
    expect(document.querySelectorAll("[data-size=primary-action]")).toHaveLength(1);
    await click(byText("Annuler"));
    expect(w.emitted("save")).toBeUndefined();
    expect(w.emitted("update:open")?.[0]).toEqual([false]);
  });
});
