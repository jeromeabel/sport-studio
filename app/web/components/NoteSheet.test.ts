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

describe("NoteSheet, passer cet exercice", () => {
  test("`offerSkip` et douleur > 3 : ligne d'arrêt et « Passer cet exercice » plein ; save puis skip", async () => {
    const w = mount(NoteSheet, {
      props: { open: true, note: "", offerSkip: true },
      attachTo: document.body,
    });
    await flushPromises();
    expect(byText("Passer cet exercice")).toBeUndefined();
    await click(document.querySelector('[data-testid="pain-3"]'));
    expect(byText("Passer cet exercice")).toBeUndefined();
    await click(document.querySelector('[data-testid="pain-5"]'));
    expect(document.body.textContent).toContain(
      "Au-delà de 3, on arrête l'exercice, pas la séance.",
    );
    expect(byText("Passer cet exercice")!.getAttribute("data-variant")).toBe("default");
    expect(document.querySelectorAll('[data-variant="default"]')).toHaveLength(1);
    await click(byText("Passer cet exercice"));
    expect(w.emitted("save")?.[0]).toEqual([{ note: "", pain: 5 }]);
    expect(w.emitted("skip")).toHaveLength(1);
  });

  test("sans `offerSkip` : jamais « Passer cet exercice »", async () => {
    mount(NoteSheet, { props: { open: true, note: "" }, attachTo: document.body });
    await flushPromises();
    await click(document.querySelector('[data-testid="pain-6"]'));
    expect(byText("Passer cet exercice")).toBeUndefined();
  });

  test("poignée en tête, comme les autres feuilles", async () => {
    mount(NoteSheet, { props: { open: true, note: "" }, attachTo: document.body });
    await flushPromises();
    expect(document.querySelector("[data-testid=note-sheet] [data-testid=sheet-handle]")).not.toBe(
      null,
    );
  });
});
