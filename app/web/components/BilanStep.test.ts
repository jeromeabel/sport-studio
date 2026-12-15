// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, test, vi } from "vitest";
import { PREP_SECONDS, type PlanStep } from "../../domain/player";
import type { Repere } from "../../domain/reperes";
import { makeDb } from "../db";
import { appDeps } from "../stores/app";
import BilanStep from "./BilanStep.vue";

appDeps.db = makeDb(crypto.randomUUID());
const base = { how: ["Une consigne.", "Une autre."], every: 1, order: 1 };
const steps = (n: number, images?: (string | null)[]): Repere => ({
  ...base,
  slug: "marches",
  kind: "palier",
  label: "Marches",
  question: "Quelle marche ?",
  paliers: Array.from({ length: n }, (_, i) => `Marche ${i + 1}`),
  ...(images && { images }),
});
const measure = (kind: "nombre" | "temps"): Repere => ({
  ...base,
  slug: kind,
  kind,
  label: `Test en ${kind}`,
  paliers: [10, 20],
});
const img = (n: number) => Array.from({ length: n }, (_, i) => `p${i}.png`);

let w: VueWrapper;
function show(
  repere: Repere,
  o: { value?: number | null; hold?: number; canGoBack?: boolean; caution?: boolean } = {},
) {
  const step: PlanStep & { repere: Repere } = {
    step: { id: "t1", label: "", repere: repere.slug },
    phase: "Bilan",
    repere,
    ...(o.hold !== undefined && { dose: { hold: o.hold } }),
    adjusted: false,
    caution: o.caution ?? false,
    segments: [],
  };
  w = mount(BilanStep, {
    props: { step, value: o.value ?? null, canGoBack: o.canGoBack ?? true },
    attachTo: document.body,
  });
  return w;
}
const valider = () => w.get<HTMLButtonElement>("[data-testid=primary]");
const answers = () => w.emitted<[number | null]>("answer")?.map((a) => a[0]);

afterEach(() => {
  w?.unmount();
  vi.useRealTimers();
});

describe("écran d'un test", () => {
  test("question en titre, une consigne, rien de choisi, « Valider » inactif", async () => {
    show(steps(4, img(4)));
    expect(w.get("[data-testid=name]").text()).toBe("Quelle marche ?");
    expect(w.get("[data-testid=cue]").text()).toBe("Une consigne.");
    expect(w.findAll("input:checked")).toHaveLength(0);
    expect(valider().element.disabled).toBe(true);
  });

  test("deux paliers, deux images : deux grandes images, sans « Pas encore »", async () => {
    show(steps(2, img(2)));
    expect(w.find("[data-testid=choices-pair]").exists()).toBe(true);
    expect(w.findAll("[data-testid=palier-tile]")).toHaveLength(2);
    expect(w.find("[data-testid=none]").exists()).toBe(false);
    await w.findAll("input[type=radio]")[1]!.setValue();
    expect(valider().element.disabled).toBe(false);
    await valider().trigger("click");
    expect(answers()).toEqual([2]);
  });

  test("quatre images : vignettes en deux colonnes et « Pas encore » = 0", async () => {
    show(steps(4, img(4)));
    expect(w.findAll("[data-testid=palier-tile]")).toHaveLength(4);
    expect(w.find("fieldset").classes()).toContain("grid-cols-2");
    // Les vignettes se partagent la hauteur : l'écran tient sans défiler.
    expect(w.find("fieldset").classes()).toContain("flex-1");
    expect(w.html()).not.toContain("aspect-[4/3]");
    await w.get("[data-testid=none]").trigger("click");
    expect(w.get("[data-testid=none]").attributes("aria-pressed")).toBe("true");
    await valider().trigger("click");
    expect(answers()).toEqual([0]);
  });

  test("six images : trois colonnes", () => {
    show(steps(6, img(6)));
    expect(w.find("fieldset").classes()).toContain("grid-cols-3");
  });

  test("une image absente : le texte du palier sur la plaque", () => {
    show(steps(4, ["a.png", null, "c.png", "d.png"]));
    expect(w.findAll("[data-testid=palier-text]").map((t) => t.text())).toEqual(["Marche 2"]);
  });

  test("paliers sans image : liste, « Pas encore » compris", async () => {
    show(steps(3));
    const radios = w.findAll("input[type=radio]");
    expect(radios).toHaveLength(4);
    await radios[0]!.setValue();
    await valider().trigger("click");
    expect(answers()).toEqual([0]);
  });

  test.each(["nombre", "temps"] as const)("test en %s : la saisie d'une mesure", async (kind) => {
    show(measure(kind));
    expect(valider().element.disabled).toBe(true);
    await w.get("[data-testid=releve-value]").setValue("12");
    await valider().trigger("click");
    expect(answers()).toEqual([12]);
  });

  test("retour sur un test validé dans ce bilan : le choix est remis", () => {
    show(steps(4, img(4)), { value: 3 });
    expect((w.findAll("input[type=radio]")[2]!.element as HTMLInputElement).checked).toBe(true);
    expect(valider().element.disabled).toBe(false);
  });

  test("« Je passe » répond `null` ; « Précédent » éteint au début", async () => {
    show(steps(2, img(2)), { canGoBack: false });
    expect(w.get<HTMLButtonElement>("[data-testid=action-back]").element.disabled).toBe(true);
    await w.get("[data-testid=action-skip]").trigger("click");
    expect(answers()).toEqual([null]);
  });

  test("« Précédent » émis quand il y a une étape avant", async () => {
    show(steps(2, img(2)));
    await w.get("[data-testid=action-back]").trigger("click");
    expect(w.emitted("previous")).toHaveLength(1);
  });

  test("`caution` : l'avertissement dans le pied", () => {
    show(steps(2, img(2)), { caution: true });
    expect(w.get("footer [data-testid=caution]").text()).toContain("Passer à la moindre douleur");
  });

  test("ⓘ : toutes les consignes et la note", async () => {
    show(steps(2, img(2)));
    await w.get("[aria-label=Consignes]").trigger("click");
    expect(w.get("[data-testid=hints]").text()).toContain("Une autre.");
    await w.get("[data-testid=hint-note]").trigger("click");
    expect(w.emitted("note")).toHaveLength(1);
  });
});

describe("chrono d'un test", () => {
  test("pas de tenu : pas de chrono", () => {
    show(steps(4, img(4)));
    expect(w.find("[data-testid=chrono-start]").exists()).toBe(false);
  });

  test("préparation, tenu, fin : ne valide rien et ne remplit rien", async () => {
    vi.useFakeTimers();
    show(steps(4, img(4)), { hold: 20 });
    expect(w.get("[data-testid=chrono-start]").text()).toBe("Chrono 20 s");
    await w.get("[data-testid=chrono-start]").trigger("click");
    expect(w.get("[data-testid=chrono]").text()).toContain("PRÊT");
    expect(w.get("[data-testid=chrono-clock]").text()).toBe(String(PREP_SECONDS));
    expect(w.find("[data-testid=primary]").exists()).toBe(false);
    await vi.advanceTimersByTimeAsync(PREP_SECONDS * 1000 + 250);
    expect(w.get("[data-testid=chrono]").text()).toContain("TENIR");
    expect(w.get("[data-testid=chrono-clock]").text()).toBe("20");
    await vi.advanceTimersByTimeAsync(20_000);
    expect(w.find("[data-testid=chrono]").exists()).toBe(false);
    expect(valider().element.disabled).toBe(true);
    expect(answers()).toBeUndefined();
  });

  test("« Arrêter le chrono » rend les choix", async () => {
    vi.useFakeTimers();
    show(steps(4, img(4)), { hold: 20 });
    await flushPromises();
    const idle = vi.getTimerCount();
    await w.get("[data-testid=chrono-start]").trigger("click");
    await vi.advanceTimersByTimeAsync(7_000);
    await w.get("[data-testid=chrono-stop]").trigger("click");
    expect(w.find("[data-testid=chrono]").exists()).toBe(false);
    expect(w.findAll("[data-testid=palier-tile]")).toHaveLength(4);
    expect(vi.getTimerCount()).toBe(idle);
  });

  test("démonté (changement d'étape, sortie) : le chrono s'arrête", async () => {
    vi.useFakeTimers();
    show(steps(4, img(4)), { hold: 20 });
    await flushPromises();
    const idle = vi.getTimerCount();
    await w.get("[data-testid=chrono-start]").trigger("click");
    expect(vi.getTimerCount()).toBe(idle + 1);
    w.unmount();
    await flushPromises();
    expect(vi.getTimerCount()).toBeLessThanOrEqual(idle);
  });
});
