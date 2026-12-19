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
  o: {
    value?: number | null;
    current?: number | null;
    last?: { value: number; amount?: number };
    canGoBack?: boolean;
    caution?: boolean;
  } = {},
) {
  const step: PlanStep & { repere: Repere } = {
    step: { id: "t1", label: "", repere: repere.slug },
    phase: "Bilan",
    repere,
    adjusted: false,
    caution: o.caution ?? false,
    segments: [],
  };
  w = mount(BilanStep, {
    props: {
      step,
      value: o.value ?? null,
      ...(o.current !== undefined && { current: o.current }),
      ...(o.last && { last: o.last }),
      canGoBack: o.canGoBack ?? true,
    },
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

  test("gabarit fixe : plaque en tête, zone de réponse qui contient les choix", async () => {
    show(steps(4, img(4)));
    expect(w.find("[data-testid=cover] [data-testid=plate-icon]").exists()).toBe(true);
    expect(w.find("[data-testid=answer-zone] [data-testid=ladder]").exists()).toBe(true);
    await w.get("[aria-label=Consignes]").trigger("click");
    expect(w.find("[data-testid=cover] [data-testid=hints]").exists()).toBe(true);
  });

  test("deux paliers, deux images : deux lignes de niveau, sans « Pas encore »", async () => {
    show(steps(2, img(2)));
    expect(w.find("[data-testid=choices-pair]").exists()).toBe(true);
    expect(w.findAll("[data-testid=palier-tile]")).toHaveLength(2);
    expect(w.findAll("[data-testid=level-rank]").map((r) => r.text())).toEqual(["1", "2"]);
    expect(w.find("[data-testid=none]").exists()).toBe(false);
    await w.findAll("input[type=radio]")[1]!.setValue();
    expect(valider().element.disabled).toBe(false);
    await valider().trigger("click");
    expect(answers()).toEqual([2]);
  });

  test("quatre images : l'échelle des versions et « Pas encore » = 0", async () => {
    show(steps(4, img(4)));
    expect(w.find("[data-testid=ladder]").exists()).toBe(true);
    expect(w.findAll("[data-testid=ladder-row]")).toHaveLength(4);
    await w.get("[data-testid=none]").trigger("click");
    expect(w.get("[data-testid=none]").attributes("aria-pressed")).toBe("true");
    await valider().trigger("click");
    expect(answers()).toEqual([0]);
  });

  test("version de la dernière fois : marquée, choisie à l'ouverture, « Valider » l'émet", async () => {
    show(steps(4, img(4)), { current: 3 });
    await flushPromises();
    expect(w.get("[data-testid=ladder]").text()).toContain("La dernière fois");
    expect(w.findAll("[data-testid=ladder-row]")[2]!.attributes("aria-pressed")).toBe("true");
    expect(valider().element.disabled).toBe(false);
    await valider().trigger("click");
    expect(answers()).toEqual([3]);
  });

  test("réponse déjà donnée dans ce bilan : elle l'emporte sur la dernière fois", async () => {
    show(steps(4, img(4)), { current: 3, value: 1 });
    await valider().trigger("click");
    expect(answers()).toEqual([1]);
  });

  test("toucher une version : « Valider » émet son rang", async () => {
    show(steps(4, img(4)));
    await w.findAll("[data-testid=ladder-row]")[3]!.trigger("click");
    await valider().trigger("click");
    expect(answers()).toEqual([4]);
    expect(w.emitted<[number, number?]>("answer")![0]).toEqual([4]);
  });

  test.each([
    ["fois", 1, "fois"],
    ["secondes", 5, "s"],
  ] as const)(
    "repère en %s : « Combien ? » après le choix, émis avec la valeur",
    async (amount, step, unit) => {
      show({ ...steps(4, img(4)), amount } as Repere);
      expect(w.find("[data-testid=amount]").exists()).toBe(false);
      await w.findAll("[data-testid=ladder-row]")[2]!.trigger("click");
      const how = w.get("footer [data-testid=amount]");
      expect(how.text()).toContain("Combien ?");
      expect(how.text()).toContain(`0 ${unit}`);
      await how.get("button[aria-label^=Augmenter]").trigger("click");
      await valider().trigger("click");
      expect(w.emitted("answer")![0]).toEqual([3, step]);
    },
  );

  test("« Pas encore » avec un repère à combien : pas de « Combien ? », valeur seule", async () => {
    show({ ...steps(4, img(4)), amount: "fois" } as Repere);
    await w.get("[data-testid=none]").trigger("click");
    expect(w.find("[data-testid=amount]").exists()).toBe(false);
    await valider().trigger("click");
    expect(w.emitted("answer")![0]).toEqual([0]);
  });

  test("une image absente : la ligne garde le texte du palier", async () => {
    show(steps(4, ["a.png", null, "c.png", "d.png"]));
    await w.findAll("[data-testid=ladder-row]")[1]!.trigger("click");
    expect(w.findAll("[data-testid=ladder-row]")[1]!.text()).toContain("Marche 2");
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
    expect(w.find("[data-testid=chrono-start]").exists()).toBe(kind === "temps");
    await w.get("[data-testid=releve-value]").setValue("12");
    await valider().trigger("click");
    expect(answers()).toEqual([12]);
  });

  test("retour sur un test validé dans ce bilan : le choix est remis", () => {
    show(steps(4, img(4)), { value: 3 });
    expect(w.findAll("[data-testid=ladder-row]")[2]!.attributes("aria-pressed")).toBe("true");
    expect(valider().element.disabled).toBe(false);
  });

  test("« Passer » répond `null` ; « Précédent » éteint au début", async () => {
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
  const tenue = { ...steps(4, img(4)), amount: "secondes" } as Repere;
  const clock = () => w.get("[data-testid=chrono-clock]").text();
  const phase = () => w.get("[data-testid=chrono]").attributes("data-phase");
  const tap = (id: string) => w.get(`[data-testid=${id}]`).trigger("click");
  /** Choisit la version `n`, ouvre la mesure et lance le chrono. */
  async function run(n = 2) {
    await w.findAll("[data-testid=ladder-row]")[n - 1]!.trigger("click");
    await tap("chrono-start");
    await tap("primary");
  }

  test("rien à chronométrer sans secondes, ni avant d'avoir choisi une version", async () => {
    show({ ...steps(4, img(4)), amount: "fois" } as Repere);
    await w.findAll("[data-testid=ladder-row]")[1]!.trigger("click");
    expect(w.find("[data-testid=chrono-start]").exists()).toBe(false);
    w.unmount();
    show(tenue);
    expect(w.find("[data-testid=chrono-start]").exists()).toBe(false);
  });

  test("5 s pour se placer, le temps monte, toucher arrête, « Valider » émet les secondes", async () => {
    vi.useFakeTimers();
    show(tenue, { last: { value: 2, amount: 30 } });
    await w.findAll("[data-testid=ladder-row]")[1]!.trigger("click");
    await tap("chrono-start");
    expect(w.emitted("measuring")).toEqual([[true]]);
    expect(phase()).toBe("idle");
    expect(w.text()).not.toContain("Dernière fois");
    await tap("primary");
    expect(phase()).toBe("prep");
    expect(clock()).toBe(String(PREP_SECONDS));
    await vi.advanceTimersByTimeAsync(PREP_SECONDS * 1000 + 37_250);
    expect(phase()).toBe("run");
    expect(clock()).toBe("0:37");
    await tap("chrono-stop");
    expect(clock()).toBe("37 s");
    expect(w.get("[data-testid=chrono-hint]").text()).toBe("Dernière fois : 30 s");
    await tap("chrono-less");
    expect(answers()).toBeUndefined();
    await valider().trigger("click");
    expect(w.emitted("answer")![0]).toEqual([2, 36]);
  });

  test("autre version que la dernière fois : son temps n'est pas rappelé", async () => {
    vi.useFakeTimers();
    show(tenue, { last: { value: 3, amount: 30 } });
    await run(2);
    await vi.advanceTimersByTimeAsync(PREP_SECONDS * 1000 + 4_000);
    await tap("chrono-stop");
    expect(w.text()).not.toContain("Dernière fois");
  });

  test("test en temps : la mesure est la valeur", async () => {
    vi.useFakeTimers();
    show(measure("temps"));
    await tap("chrono-start");
    await tap("primary");
    await vi.advanceTimersByTimeAsync(PREP_SECONDS * 1000 + 12_000);
    await tap("chrono-stop");
    await valider().trigger("click");
    expect(w.emitted("answer")![0]).toEqual([12]);
  });

  test("le rond pendant la préparation annule ; « Préc. » rend les choix", async () => {
    vi.useFakeTimers();
    show(tenue);
    await w.findAll("[data-testid=ladder-row]")[1]!.trigger("click");
    await tap("chrono-start");
    // Lecture de l'image finie : il ne reste que les minuteurs du chrono à compter.
    await vi.advanceTimersByTimeAsync(100);
    const idle = vi.getTimerCount();
    await tap("primary");
    expect(vi.getTimerCount()).toBe(idle + 1);
    await tap("primary");
    expect(phase()).toBe("idle");
    expect(vi.getTimerCount()).toBe(idle);
    await tap("action-back");
    expect(w.emitted("previous")).toBeUndefined();
    expect(w.findAll("[data-testid=ladder-row]")[1]!.attributes("aria-pressed")).toBe("true");
  });

  test("menu ouvert pendant la tenue : le chrono s'arrête, le temps reste", async () => {
    vi.useFakeTimers();
    show(tenue);
    await run();
    await vi.advanceTimersByTimeAsync(PREP_SECONDS * 1000 + 9_000);
    await w.setProps({ held: true });
    expect(phase()).toBe("done");
    expect(clock()).toBe("9 s");
  });

  test("« Suiv. » passe le test ; l'avertissement reste visible", async () => {
    show(tenue, { caution: true });
    await w.findAll("[data-testid=ladder-row]")[0]!.trigger("click");
    await tap("chrono-start");
    expect(w.get("[data-testid=caution]").text()).toContain("Passer à la moindre douleur");
    await tap("action-skip");
    expect(answers()).toEqual([null]);
  });

  test("démonté (changement d'étape, sortie) : le chrono s'arrête", async () => {
    vi.useFakeTimers();
    show(tenue);
    await w.findAll("[data-testid=ladder-row]")[1]!.trigger("click");
    await tap("chrono-start");
    // Lecture de l'image finie : il ne reste que les minuteurs du chrono à compter.
    await vi.advanceTimersByTimeAsync(100);
    const idle = vi.getTimerCount();
    await tap("primary");
    expect(vi.getTimerCount()).toBe(idle + 1);
    w.unmount();
    await flushPromises();
    expect(vi.getTimerCount()).toBeLessThanOrEqual(idle);
  });
});

describe("zones stables", () => {
  test("marque les zones stables", async () => {
    show(steps(2, img(2)));
    await flushPromises();
    expect(w.get("[data-stable=image]").attributes("data-testid")).toBe("choices-pair");
    expect(w.get("[data-stable=nom]").element.parentElement).toBe(
      w.get("[data-stable=info]").element,
    );
    expect(w.find("[data-stable=bouton]").exists()).toBe(true);
    expect(w.find("[data-stable=actions]").exists()).toBe(true);
    w.unmount();
    vi.useFakeTimers();
    show(measure("temps"));
    await flushPromises();
    await w.get("[data-testid=chrono-start]").trigger("click");
    expect(w.find("[data-stable=chiffre][data-chiffre^=chrono]").exists()).toBe(true);
    vi.useRealTimers();
  });
});

describe("test noté par côté (lot 20)", () => {
  const sided = (n: number, o: object = {}) =>
    ({ ...steps(n, img(n)), sides: true, ...o }) as Repere;
  const side = (key: "left" | "right", row: number) =>
    w.findAll(`[data-testid=side-${key}]`)[row]!.trigger("click");

  test("« Valider » attend les deux côtés ; le niveau retenu est le moins haut", async () => {
    show(sided(2));
    expect(w.findAll("[data-testid=side-row]")).toHaveLength(2);
    await side("left", 1);
    expect(valider().element.disabled).toBe(true);
    await side("right", 0);
    await valider().trigger("click");
    expect(w.emitted("answer")).toEqual([[1, undefined, { left: 2, right: 1 }]]);
  });

  test("« Pas encore » se choisit par côté, pas deux fois à l'écran", async () => {
    show(sided(4));
    expect(w.findAll("[data-testid=side-row]")).toHaveLength(5);
    expect(w.find("[data-testid=none]").exists()).toBe(false);
    await side("left", 4);
    await side("right", 2);
    await valider().trigger("click");
    expect(w.emitted("answer")).toEqual([[0, undefined, { left: 0, right: 3 }]]);
  });

  test("version tenue en secondes : le chrono s'ouvre une fois les deux côtés choisis", async () => {
    show(sided(4, { amount: "secondes" }));
    expect(w.find("[data-testid=chrono-start]").exists()).toBe(false);
    await side("left", 1);
    await side("right", 1);
    expect(w.find("[data-testid=chrono-start]").exists()).toBe(true);
  });
});
