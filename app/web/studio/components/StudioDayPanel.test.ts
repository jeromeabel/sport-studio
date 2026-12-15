// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import type { Seance } from "../../../domain/schema";
import type { DayPanelModel } from "../day";
import StudioDayPanel from "./StudioDayPanel.vue";

const seances: Seance[] = [
  { slug: "renfo", title: "Renfo", notes: "", phases: [] },
  { slug: "bureau", title: "Pause bureau", notes: "", phases: [] },
];

const model: DayPanelModel = {
  title: "Jeudi 3 décembre",
  subtitle: "Aujourd'hui · semaine 1 · bloc 1 (semaines 1 et 2)",
  blockIndex: 0,
  main: {
    slug: "renfo",
    title: "Renfo",
    type: "renfo",
    count: 2,
    doses: [
      { label: "Planche", dose: "2 × 40 s", changedBy: 2, caution: false, paused: false },
      { label: "Gainage", dose: "1 × 20 s", caution: true, paused: false },
      { label: "Rêve", dose: "1 × 5", caution: false, paused: true },
    ],
  },
  optionals: [{ index: 1, label: "Pause bureau" }],
  note: "Doucement",
  tests: [],
};

const mountPanel = (m: DayPanelModel = model) =>
  mount(StudioDayPanel, {
    props: { model: m, seances },
    slots: { bar: '<p data-testid="host-bar">barre</p>' },
  });

describe("StudioDayPanel", () => {
  test("étape en pause sans dose : pas de case de dose vide", () => {
    const w = mountPanel({
      ...model,
      main: { ...model.main!, doses: [{ label: "Rêve", dose: "", caution: false, paused: true }] },
    });
    expect(
      w
        .get("[data-testid=doses] li")
        .findAll("span")
        .map((x) => x.text()),
    ).toEqual(["Rêve", "en pause"]);
  });

  test("sections, marques et slot", () => {
    const w = mountPanel();
    const t = w.text();
    expect(t).toContain("Jeudi 3 décembre");
    expect(t).toContain("Séance principale · clé du jour");
    expect(t).toContain("Dose de cette semaine");
    expect(t).toContain("Optionnels");
    expect(t).toContain("Note du jour");
    expect(t).toContain("bloc 2");
    expect(t).toContain("prudence");
    expect(t).toContain("en pause");
    expect(w.find('[data-testid="host-bar"]').exists()).toBe(true);
    const note = w.find("[data-field=note]");
    expect((note.element as HTMLInputElement).placeholder).toBe(
      "Une ligne affichée sous la séance, au téléphone",
    );
    expect((note.element as HTMLInputElement).value).toBe("Doucement");
  });

  test("événements : fermer, ouvrir, retirer, note", async () => {
    const w = mountPanel();
    await w.find("[data-action=close]").trigger("click");
    await w.find("[data-action=open-seance]").trigger("click");
    await w.find("[data-action=remove-optional]").trigger("click");
    await w.find("[data-field=note]").setValue("Lent");
    expect(w.emitted("close")).toHaveLength(1);
    expect(w.emitted("open-seance")).toEqual([["renfo"]]);
    expect(w.emitted("remove-optional")).toEqual([[1]]);
    expect(w.emitted("set-note")).toEqual([["Lent"]]);
  });

  test("Changer la séance : sélecteur puis set-main", async () => {
    const w = mountPanel();
    await w.find("[data-action=change-main]").trigger("click");
    await w.find('[data-pick="bureau"]').trigger("click");
    expect(w.emitted("set-main")).toEqual([["bureau"]]);
    expect(w.find('[data-pick="bureau"]').exists()).toBe(false);
  });

  test("Ajouter un optionnel : séance ou activité", async () => {
    const w = mountPanel();
    await w.find("[data-action=add-optional]").trigger("click");
    await w.find("[data-field=optional-choice]").setValue("s:bureau");
    await w.find("[data-action=add-optional]").trigger("click");
    await w.find("[data-field=optional-choice]").setValue("a:marche");
    expect(w.emitted("add-optional")).toEqual([
      [{ seance: "bureau" }],
      [{ activity: "marche", label: "Marche" }],
    ]);
  });

  test("tests prévus : section lue seulement quand il y en a", () => {
    expect(mountPanel().find("[data-testid=day-tests]").exists()).toBe(false);
    const w = mountPanel({ ...model, tests: ["pompes"] });
    expect(w.find("[data-testid=day-tests]").text()).toContain("pompes");
  });

  test("jour sans clé : « Rien de prévu » et « Choisir une séance »", async () => {
    const w = mountPanel({ ...model, main: undefined, optionals: [], note: "" });
    expect(w.text()).toContain("Rien de prévu");
    await w.find("[data-action=change-main]").trigger("click");
    expect(w.text()).not.toContain("Changer la séance");
    expect(w.find('[data-pick="renfo"]').exists()).toBe(true);
  });

  test("clé = activité : son nom sous la clé, sans dose ni « Ouvrir la séance »", () => {
    const w = mountPanel({
      ...model,
      main: undefined,
      mainActivity: { label: "Marche 30 min" },
      optionals: [],
    });
    expect(w.text()).toContain("Marche 30 min");
    expect(w.text()).not.toContain("Rien de prévu");
    expect(w.text()).toContain("Changer la séance");
    expect(w.find("[data-action=open-seance]").exists()).toBe(false);
    expect(w.find("[data-testid=doses]").exists()).toBe(false);
  });
});
