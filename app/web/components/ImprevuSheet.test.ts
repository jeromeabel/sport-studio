// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import { HEALTH_LINE, type ImprevuOption } from "../../domain/imprevu";
import type { ImprevuReason } from "../../domain/journal";
import ImprevuSheet from "./ImprevuSheet.vue";

const byText = (t: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === t);
const click = async (el: Element | null | undefined) => {
  (el as HTMLElement).click();
  await flushPromises();
};

const options = (reason: ImprevuReason): ImprevuOption[] =>
  reason === "health"
    ? [{ choice: "rest", label: "Repos" }]
    : [
        { choice: "moved", to: "2026-11-26", label: "Décaler à jeudi" },
        { choice: "dropped", label: "Laisser tomber" },
      ];

function mountSheet(slots: Record<string, string> = {}) {
  return mount(ImprevuSheet, {
    props: { open: true, options },
    slots,
    attachTo: document.body,
  });
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("ImprevuSheet", () => {
  test("raisons d'abord, puis les choix ; le choix est émis et ferme la feuille", async () => {
    const w = mountSheet();
    await flushPromises();
    expect(document.body.textContent).toContain("Imprévu");
    for (const r of ["Pas le temps", "Fatigue", "Santé / douleur", "Autre"])
      expect(byText(r)).toBeDefined();
    expect(byText("Décaler à jeudi")).toBeUndefined();
    await click(byText("Pas le temps"));
    expect(byText("Décaler à jeudi")).toBeDefined();
    expect(document.body.textContent).not.toContain(HEALTH_LINE);
    await click(byText("Décaler à jeudi"));
    expect(w.emitted("choose")).toEqual([
      [
        {
          reason: "time",
          option: { choice: "moved", to: "2026-11-26", label: "Décaler à jeudi" },
        },
      ],
    ]);
    expect(w.emitted("update:open")).toEqual([[false]]);
    w.unmount();
  });

  test("raison santé : ligne soignant ; Retour revient aux raisons", async () => {
    const w = mountSheet();
    await flushPromises();
    await click(byText("Santé / douleur"));
    expect(document.body.textContent).toContain(HEALTH_LINE);
    expect(byText("Repos")).toBeDefined();
    await click(byText("Retour"));
    expect(byText("Fatigue")).toBeDefined();
    expect(byText("Repos")).toBeUndefined();
    w.unmount();
  });

  test("slot extra sous les raisons seulement", async () => {
    const w = mountSheet({ extra: '<p data-testid="extra">Son</p>' });
    await flushPromises();
    expect(document.querySelector("[data-testid=extra]")).not.toBeNull();
    await click(byText("Autre"));
    expect(document.querySelector("[data-testid=extra]")).toBeNull();
    w.unmount();
  });
});
