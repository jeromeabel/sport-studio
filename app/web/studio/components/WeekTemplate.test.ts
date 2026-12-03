// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import WeekTemplate from "./WeekTemplate.vue";

describe("WeekTemplate", () => {
  test("« principal » marqué par inversion, jamais en bouton plein", () => {
    const w = mount(WeekTemplate, {
      props: {
        days: { lun: { items: [{ activity: "karate", label: "Karaté", main: true }] } },
        seances: [],
      },
    });
    const cls = w.get("[data-action=main]").classes();
    expect(cls).toContain("aria-pressed:bg-select");
    expect(cls.join(" ")).not.toContain("bg-primary");
  });

  test("nouvelle activité : libellé français, pas le slug", async () => {
    const w = mount(WeekTemplate, { props: { days: {}, seances: [] } });
    const select = w.find('[data-template-day="lun"] [data-field=add-item]');
    expect(select.find('option[value="a:karate"]').text()).toBe("Karaté");
    await select.setValue("a:karate");
    expect(w.emitted("update:days")?.at(-1)).toEqual([
      { lun: { items: [{ activity: "karate", label: "Karaté" }] } },
    ]);
  });
});
