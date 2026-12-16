// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import AdjustDialog from "./AdjustDialog.vue";

const click = async (el: Element | null | undefined) => {
  (el as HTMLElement).click();
  await flushPromises();
};
const dose = { sets: 3, reps: 10, rest: 60 };

afterEach(() => {
  document.body.innerHTML = "";
});

describe("AdjustDialog", () => {
  test('sans `scoped` : pas de choix de portée, « Enregistrer » émet "always"', async () => {
    const w = mount(AdjustDialog, {
      props: { open: true, label: "Pompes", planned: dose, current: dose, adjusted: false },
      attachTo: document.body,
    });
    await flushPromises();
    expect(document.querySelector("input[type=radio]")).toBeNull();
    const buttons = [...document.querySelectorAll("button")].map((b) => b.textContent?.trim());
    expect(buttons.filter((t) => t === "Enregistrer")).toHaveLength(1);
    await click(document.querySelector("[aria-label='Diminuer : Séries']"));
    await click(document.querySelector("[data-testid=adjust-validate]"));
    expect(w.emitted("validate")?.[0]).toEqual([{ sets: 2, reps: 10, rest: 60 }, "always"]);
  });

  test("`scoped` : « Cette fois » cochée par défaut, « Les prochaines fois aussi » au choix", async () => {
    const w = mount(AdjustDialog, {
      props: {
        open: true,
        label: "Pompes",
        planned: dose,
        current: dose,
        adjusted: false,
        scoped: true,
      },
      attachTo: document.body,
    });
    await flushPromises();
    expect(document.body.textContent).toContain("Cette fois");
    expect(document.body.textContent).toContain("Les prochaines fois aussi");
    expect(document.querySelector<HTMLInputElement>("input[value=once]")!.checked).toBe(true);
    await click(document.querySelector("[data-testid=adjust-validate]"));
    expect(w.emitted("validate")?.[0]?.[1]).toBe("once");
    w.unmount();

    const v = mount(AdjustDialog, {
      props: {
        open: true,
        label: "Pompes",
        planned: dose,
        current: dose,
        adjusted: false,
        scoped: true,
      },
      attachTo: document.body,
    });
    await flushPromises();
    await click(document.querySelector("input[value=always]"));
    await click(document.querySelector("[data-testid=adjust-validate]"));
    expect(v.emitted("validate")?.[0]?.[1]).toBe("always");
  });

  test("poignée en tête, comme les autres feuilles", async () => {
    mount(AdjustDialog, {
      props: { open: true, label: "Pompes", planned: dose, current: dose, adjusted: false },
      attachTo: document.body,
    });
    await flushPromises();
    expect(
      document.querySelector("[data-testid=adjust-sheet] [data-testid=sheet-handle]"),
    ).not.toBeNull();
  });
});
