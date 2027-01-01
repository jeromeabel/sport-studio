// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { describe, expect, test } from "vitest";
import type { RepereView } from "../../domain/reperes";
import WeekTestRow from "./WeekTestRow.vue";

const view = (next?: string) =>
  ({
    repere: { slug: "pompes", label: "Pompes" },
    ...(next ? { next } : {}),
  }) as unknown as RepereView;

describe("WeekTestRow", () => {
  test("nom, prochain palier avec espace insécable, sans signe", () => {
    const w = mount(WeekTestRow, { props: { view: view("Tenir 20 s") } });
    const row = w.get("[data-testid=weekly-test]");
    expect(row.element.tagName).toBe("BUTTON");
    expect(row.text()).toContain("Pompes");
    expect(row.text()).toContain("Prochain palier : Tenir 20\u00a0s");
    expect(row.find("svg.lucide-chevron-right").exists()).toBe(false);
  });

  test("sans palier suivant : « Une minute, sans forcer »", () => {
    const w = mount(WeekTestRow, { props: { view: view() } });
    expect(w.text()).toContain("Une minute, sans forcer");
  });

  test("longueur : la dernière mesure, jamais « sans forcer »", () => {
    const tour = (last?: string) =>
      ({
        repere: { slug: "tour", label: "Tour", kind: "longueur" },
        ...(last ? { last: { text: last } } : {}),
      }) as unknown as RepereView;
    const done = mount(WeekTestRow, { props: { view: tour("90,5 cm") } }).text();
    expect(done).toContain("Dernière fois : 90,5\u00a0cm");
    const never = mount(WeekTestRow, { props: { view: tour() } }).text();
    expect(never).toContain("Pas encore fait");
    expect(done + never).not.toContain("sans forcer");
  });

  test("toucher la rangée émet open", async () => {
    const w = mount(WeekTestRow, { props: { view: view() } });
    await w.get("[data-testid=weekly-test]").trigger("click");
    expect(w.emitted("open")).toHaveLength(1);
  });
});
