// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import type { Exercise, Step } from "../../../domain/schema";
import { DOSE_COL } from "../layout";
import StepRow from "./StepRow.vue";

const exo = (slug: string, name: string, image = true): Exercise => ({
  slug,
  name,
  type: "renfo",
  zones: [],
  equipment: [],
  postures: image ? [{ image: `${slug}.png`, label: "Départ" }] : [],
  private: false,
  cues: [],
  notes: "",
});
const exercises = [exo("planche", "Planche"), exo("quadrupedie", "Quadrupédie croisée", false)];

const planche: Step = {
  id: "planche",
  slug: "planche",
  label: "Planche",
  detail: "2 × 30 s, repos 60 s",
  dose: { sets: 2, hold: 30, rest: 60 },
};
const marche: Step = {
  id: "marche",
  label: "Marche sur place",
  detail: "1 minute",
  dose: { duration: 60 },
};

const make = (step: Step, extra: Record<string, unknown> = {}) =>
  mount(StepRow, {
    props: { step, exercises, isNew: false, open: false, errors: {}, ...extra },
  });

const value = (w: ReturnType<typeof make>, field: string) =>
  (w.find(`[data-field=${field}]`).element as HTMLInputElement).value;

describe("StepRow", () => {
  test("ligne : nom, texte affiché, six champs de dose", () => {
    const w = make(planche);
    expect(w.find("[data-testid=step-name]").text()).toBe("Planche");
    expect(w.text()).toContain("2 × 30 s, repos 60 s");
    expect(value(w, "sets")).toBe("2");
    expect(value(w, "hold")).toBe("30");
    expect(value(w, "rest")).toBe("60");
    expect(w.findAll("[data-field=sets],[data-field=reps],[data-field=hold]")).toHaveLength(3);
    expect(w.find("[data-field=side]").exists()).toBe(true);
  });

  test("colonne de dose : largeur fixe partagée avec l'en-tête", () => {
    const w = make(planche);
    expect(w.get("fieldset").classes()).toContain(DOSE_COL);
  });

  test("étape en texte seul : « Texte seul » sous le nom, pas de lien d'exercice", () => {
    const w = make(marche);
    expect(w.text()).toContain("Texte seul · 1 minute");
    expect(w.find("[data-action=open-exercise]").exists()).toBe(false);
  });

  test("marques « Nouveau », « Sans image », « prudence », « en pause »", () => {
    const w = make(
      { id: "q", slug: "quadrupedie", label: "Quadrupédie croisée", status: "caution" },
      { isNew: true },
    );
    const marks = w.findAll("[data-mark]").map((m) => m.text());
    expect(marks).toEqual(["Nouveau", "Sans image", "prudence"]);
    const paused = make({ ...planche, status: "paused" });
    expect(paused.findAll("[data-mark]").map((m) => m.text())).toEqual(["en pause"]);
  });

  test("image de posture absente du disque : pas d'<img>, « Sans image »", () => {
    const w = make(planche, { imageMissing: true });
    expect(w.find("img").exists()).toBe(false);
    expect(w.findAll("[data-mark]").map((m) => m.text())).toEqual(["Sans image"]);
    expect(make(planche).find("img").exists()).toBe(true);
  });

  test("avertissements glissés dans la ligne : dans le <li> de l'étape", () => {
    const w = mount(StepRow, {
      props: { step: planche, exercises, isNew: false, open: false, errors: {} },
      slots: { default: '<p data-testid="rule-warning">Attention</p>' },
    });
    expect(w.get("li").find("[data-testid=rule-warning]").exists()).toBe(true);
  });

  test("nom d'un exercice : émet open-exercise avec le slug", async () => {
    const w = make(planche);
    await w.find("[data-action=open-exercise]").trigger("click");
    expect(w.emitted("open-exercise")).toEqual([["planche"]]);
  });

  test("replié : pas de détails ; le bouton émet toggle", async () => {
    const w = make(planche);
    expect(w.find("[data-testid=step-details]").exists()).toBe(false);
    const btn = w.find("[data-action=toggle]");
    expect(btn.attributes("aria-expanded")).toBe("false");
    await btn.trigger("click");
    expect(w.emitted("toggle")).toHaveLength(1);
  });

  test("déplié : Jours, Statut, Texte affiché, Exercice et id, Monter / Descendre / Retirer", async () => {
    const w = make(planche, { open: true });
    const det = w.find("[data-testid=step-details]");
    expect(w.find("[data-action=toggle]").attributes("aria-expanded")).toBe("true");
    expect(det.text()).toContain("Jours");
    expect(det.text()).toContain("Tous les jours");
    expect(det.text()).toContain("Statut");
    const status = det.find("select[data-field=status]");
    expect(status.findAll("option").map((o) => o.text())).toEqual([
      "Aucun",
      "en pause (masquée au téléphone)",
      "prudence (avertissement)",
    ]);
    expect(det.text()).toContain("Texte affiché");
    expect(det.find("[data-action=fill-detail]").text()).toBe("Remplir depuis la dose");
    expect(det.text()).toContain("Exercice");
    expect(det.find("[data-field=id]").text()).toBe("id planche");
    expect(det.findAll("[data-action]").map((b) => b.text())).toEqual(
      expect.arrayContaining(["Monter", "Descendre", "Retirer"]),
    );
    await det.find("[data-action=step-up]").trigger("click");
    await det.find("[data-action=step-down]").trigger("click");
    await det.find("[data-action=remove-step]").trigger("click");
    expect(w.emitted("up")).toHaveLength(1);
    expect(w.emitted("down")).toHaveLength(1);
    expect(w.emitted("remove")).toHaveLength(1);
  });

  test("dose changée sur la ligne : update:step avec l'étape entière", async () => {
    const w = make(marche);
    await w.find("[data-field=duration]").setValue("120");
    expect(w.emitted("update:step")?.at(-1)).toEqual([{ ...marche, dose: { duration: 120 } }]);
  });

  test("« Remplir depuis la dose » et statut : update:step ; « Aucun » retire le statut", async () => {
    const w = make({ ...planche, detail: undefined, status: "caution" }, { open: true });
    await w.find("[data-action=fill-detail]").trigger("click");
    expect(w.emitted("update:step")?.at(-1)?.[0]).toMatchObject({
      detail: "2 × 30 s · repos 60 s",
    });
    await w.find("select[data-field=status]").setValue("");
    const last = w.emitted("update:step")?.at(-1)?.[0] as Step;
    expect("status" in last).toBe(false);
  });

  test("erreurs de champ affichées sous la ligne", () => {
    const w = make(planche, { errors: { label: "texte attendu" } });
    expect(w.text()).toContain("label : texte attendu");
  });
});
