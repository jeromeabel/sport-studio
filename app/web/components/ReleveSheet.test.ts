// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import { releveEntry, repereView, type Repere } from "../../domain/reperes";
import { makeDb } from "../db";
import { appDeps } from "../stores/app";
import ReleveSheet from "./ReleveSheet.vue";

const TODAY = "2026-12-02";
const base = { how: [], every: 1, order: 1 };
const lacets = (n: number, images?: (string | null)[]): Repere => ({
  ...base,
  slug: "lacets",
  kind: "palier",
  label: "Lacets",
  paliers: Array.from({ length: n }, (_, i) => `Marche ${i + 1}`),
  ...(images && { images }),
});
const pompes: Repere = { ...base, slug: "pompes", kind: "nombre", label: "Pompes", paliers: [5] };

let w: VueWrapper;
appDeps.db = makeDb(crypto.randomUUID());
async function show(
  repere: Repere,
  extra: { entries?: ReturnType<typeof releveEntry>[]; editing?: number } = {},
) {
  const entries = extra.entries ?? [];
  const view = repereView(repere, entries, TODAY);
  w = mount(ReleveSheet, {
    props: {
      open: true,
      view,
      today: TODAY,
      ...(extra.editing !== undefined && { editing: entries[extra.editing]! }),
    },
    attachTo: document.body,
  });
  await flushPromises();
  return w;
}
const q = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const all = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const set = async (sel: string, v: string) => {
  const el = q<HTMLInputElement>(sel);
  el.value = v;
  el.dispatchEvent(new Event("input"));
  await flushPromises();
};
const saveButton = () =>
  all("button").find((b) => b.textContent?.trim() === "Enregistrer") as HTMLButtonElement;
const mk = (r: Repere, date: string, value: number) =>
  releveEntry({ repere: r, date, value, now: `${date}T08:00:00.000Z` });

afterEach(() => w.unmount());

describe("feuille de saisie", () => {
  test("la question ne répète pas le titre", async () => {
    await show(pompes);
    expect(document.querySelector("[data-testid=releve-question]")).toBeNull();
    w.unmount();
    await show({ ...pompes, question: "Combien de pompes fais-tu ?" });
    expect(q("[data-testid=releve-question]").textContent).toContain("Combien de pompes");
  });

  test("« Enregistrer » est inactif sans valeur", async () => {
    await show(pompes);
    expect(saveButton().disabled).toBe(true);
    await set('[data-testid="releve-value"]', "8");
    expect(saveButton().disabled).toBe(false);
  });

  test("date future ou vide : refusée", async () => {
    await show(pompes);
    await set('[data-testid="releve-value"]', "8");
    await set('[data-testid="releve-date"]', "2026-12-03");
    expect(saveButton().disabled).toBe(true);
    await set('[data-testid="releve-date"]', "");
    expect(saveButton().disabled).toBe(true);
    await set('[data-testid="releve-date"]', "2026-12-01");
    expect(saveButton().disabled).toBe(false);
  });

  test("charge utile avec la date, aujourd'hui par défaut", async () => {
    await show(pompes);
    await set('[data-testid="releve-value"]', "8");
    saveButton().click();
    await flushPromises();
    expect(w.emitted("save")).toEqual([[{ value: 8, date: TODAY }]]);
  });

  test("autre résultat à cette date : message ; pas pour celui qu'on corrige", async () => {
    const entries = [mk(pompes, "2026-11-12", 4)];
    await show(pompes, { entries });
    await set('[data-testid="releve-date"]', "2026-11-12");
    expect(q('[data-testid="releve-replaces"]').textContent).toContain("12 nov.");
    w.unmount();
    await show(pompes, { entries, editing: 0 });
    expect(document.querySelector('[data-testid="releve-replaces"]')).toBeNull();
    expect(q('[data-testid="releve-remove"]')).toBeTruthy();
  });

  test("plein écran : nom du test, question, dernière fois ; retour sans enregistrer", async () => {
    await show(
      { ...pompes, question: "Combien de pompes ?" },
      { entries: [mk(pompes, "2026-11-12", 4)] },
    );
    const sheet = q('[data-testid="releve-sheet"]');
    expect(sheet.className).toContain("h-dvh");
    expect(sheet.textContent).toContain("Pompes");
    expect(sheet.textContent).toContain("Combien de pompes ?");
    expect(q('[data-testid="releve-last"]').textContent).toContain(
      "Dernière fois : 4 fois, 12 nov.",
    );
    q('[data-testid="releve-close"]').click();
    await flushPromises();
    expect(w.emitted("update:open")).toEqual([[false]]);
    expect(w.emitted("save")).toBeUndefined();
  });

  describe("pesée : heure et à jeun", () => {
    const poids: Repere = {
      ...base,
      slug: "poids",
      kind: "poids",
      label: "Pesée",
      paliers: [1],
    };
    const time = () => q<HTMLInputElement>('[data-testid="releve-time"]');
    const fasting = () => q<HTMLInputElement>('[data-testid="releve-fasting"]');

    test("l'heure est proposée, « À jeun » jamais coché ; une autre date vide l'heure", async () => {
      await show(poids);
      expect(time().value).toMatch(/^\d{2}:\d{2}$/);
      expect(fasting().checked).toBe(false);
      await set('[data-testid="releve-value"]', "70");
      await set('[data-testid="releve-date"]', "2026-12-01");
      expect(time().value).toBe("");
      saveButton().click();
      await flushPromises();
      expect(w.emitted("save")).toEqual([[{ value: 70, date: "2026-12-01" }]]);
    });

    test("les deux partent avec la pesée", async () => {
      await show(poids);
      await set('[data-testid="releve-value"]', "70");
      await set('[data-testid="releve-time"]', "07:30");
      fasting().click();
      await flushPromises();
      saveButton().click();
      await flushPromises();
      expect(w.emitted("save")).toEqual([
        [{ value: 70, date: TODAY, time: "07:30", fasting: true }],
      ]);
    });

    test("la dernière fois et la correction les reprennent", async () => {
      const e = releveEntry({
        repere: poids,
        date: "2026-11-12",
        value: 70,
        time: "07:30",
        fasting: true,
        now: "2026-11-12T08:00:00.000Z",
      });
      await show(poids, { entries: [e] });
      expect(q('[data-testid="releve-last"]').textContent).toContain("12 nov., 07:30, à jeun");
      expect(fasting().checked).toBe(false);
      w.unmount();
      await show(poids, { entries: [e], editing: 0 });
      expect(time().value).toBe("07:30");
      expect(fasting().checked).toBe(true);
    });

    test("un autre test ne demande que la date", async () => {
      await show(pompes);
      expect(time()).toBeNull();
      expect(fasting()).toBeNull();
    });
  });

  describe("longueur, en centimètres", () => {
    const tour: Repere = {
      ...base,
      slug: "tour",
      kind: "longueur",
      label: "Tour de taille",
      paliers: [],
    };

    test("l'unité est « cm », ni heure ni « À jeun »", async () => {
      await show(tour);
      const input = q('[data-testid="releve-value"]');
      expect(input.getAttribute("aria-label")).toBe("Tour de taille, en cm");
      expect(q('[data-testid="releve-sheet"]').textContent).toContain("cm");
      expect(q('[data-testid="releve-time"]')).toBeNull();
      expect(q('[data-testid="releve-fasting"]')).toBeNull();
    });

    test("« 90,5 » passe ; vide et « 0 » laissent « Enregistrer » inactif", async () => {
      await show(tour);
      expect(saveButton().disabled).toBe(true);
      await set('[data-testid="releve-value"]', "0");
      expect(saveButton().disabled).toBe(true);
      await set('[data-testid="releve-value"]', "90,5");
      expect(saveButton().disabled).toBe(false);
      saveButton().click();
      await flushPromises();
      expect(w.emitted("save")).toEqual([[{ value: 90.5, date: TODAY }]]);
    });
  });

  test("« Ajouter une note » ouvre le champ", async () => {
    await show(pompes);
    expect(document.querySelector("textarea")).toBeNull();
    all("button")
      .find((b) => b.getAttribute("aria-label") === "Ajouter une note")!
      .click();
    await flushPromises();
    expect(document.querySelector("textarea")).not.toBeNull();
  });

  test.each([
    ["kilos", { kind: "poids" as const, paliers: [1] }],
    ["temps", { kind: "temps" as const, paliers: [30] }],
    ["distance", { kind: "distance" as const, paliers: [1] }],
  ])("test à %s : un champ chiffré, virgule acceptée", async (_n, over) => {
    await show({ ...pompes, ...over });
    await set('[data-testid="releve-value"]', "7,5");
    saveButton().click();
    await flushPromises();
    expect(w.emitted("save")![0]![0]).toMatchObject({ value: 7.5 });
  });

  test("poids à zéro : refusé", async () => {
    await show({ ...pompes, kind: "poids", paliers: [1] });
    await set('[data-testid="releve-value"]', "0");
    expect(saveButton().disabled).toBe(true);
  });
});

describe("saisie des marches", () => {
  test.each([2, 4, 6])("%i paliers avec images : une ligne numérotée chacun", async (n) => {
    const images = Array.from({ length: n }, (_, i) => `postures/p${i}.png`);
    await show(lacets(n, images));
    expect(all('[data-testid="palier-tile"]')).toHaveLength(n);
    expect(all('[data-testid="level-rank"]').map((e) => e.textContent?.trim())).toEqual(
      Array.from({ length: n }, (_, i) => String(i + 1)),
    );
  });

  test("image nulle : la ligne garde son texte ; sans image : liste radio", async () => {
    await show(lacets(2, ["postures/a.png", null]));
    expect(all('[data-testid="palier-tile"]')[1]!.textContent).toContain("Marche 2");
    w.unmount();
    await show(lacets(2));
    expect(all('[data-testid="palier-tile"]')).toHaveLength(0);
    expect(all('input[type="radio"]')).toHaveLength(2);
  });

  test("« Comment faire » n'est plus dans la feuille (il est sur la fiche du test)", async () => {
    await show({ ...lacets(2), how: ["Première.", "Seconde."] });
    expect(all('[data-testid="releve-how"]')).toHaveLength(0);
    expect(q('[data-testid="releve-sheet"]').textContent).not.toContain("Comment faire");
  });

  test("la date vient juste sous la question, avant la saisie", async () => {
    await show(pompes);
    const date = q('[data-testid="releve-date"]');
    const field = q('[data-testid="releve-value"]');
    expect(date.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test("choisir une marche active « Enregistrer »", async () => {
    await show(lacets(2, ["postures/a.png", "postures/b.png"]));
    expect(saveButton().disabled).toBe(true);
    expect(q('[data-testid="releve-sheet"]').textContent).not.toContain("Pas encore");
    expect(all('input[type="radio"]:checked')).toHaveLength(0);
    all('input[type="radio"]')[1]!.click();
    await flushPromises();
    saveButton().click();
    await flushPromises();
    expect(w.emitted("save")![0]![0]).toMatchObject({ value: 2 });
  });
});

describe("zones stables", () => {
  test("marque les zones stables", async () => {
    await show(pompes);
    const field = q('[data-testid="releve-value"]');
    expect(field.getAttribute("data-stable")).toBe("chiffre");
    expect(field.getAttribute("data-chiffre")).toBe("mesure");
    expect(q("[data-stable=bouton]").textContent?.trim()).toBe("Enregistrer");
  });
});

describe("test noté par côté (lot 20)", () => {
  const genou = { ...lacets(2, ["a.png", "b.png"]), sides: true } as Repere;
  const side = async (key: "left" | "right", row: number) => {
    all(`[data-testid=side-${key}]`)[row]!.click();
    await flushPromises();
  };

  test("les deux côtés sont demandés ; le niveau retenu est le moins haut", async () => {
    await show(genou);
    expect(all("[data-testid=palier-tile]")).toHaveLength(0);
    await side("left", 1);
    expect(saveButton().disabled).toBe(true);
    await side("right", 0);
    expect(saveButton().disabled).toBe(false);
    saveButton().click();
    await flushPromises();
    expect(w.emitted("save")).toEqual([[{ value: 1, date: TODAY, sides: { left: 2, right: 1 } }]]);
  });

  test("un ancien résultat sans côtés se corrige comme il a été noté", async () => {
    await show(genou, { entries: [mk(genou, "2026-11-30", 2)], editing: 0 });
    expect(document.querySelector("[data-testid=sides]")).toBeNull();
    expect(all("[data-testid=palier-tile]")).toHaveLength(2);
  });

  test("les côtés déjà notés reviennent à la correction", async () => {
    const e = releveEntry({
      repere: genou,
      date: "2026-11-30",
      value: 1,
      sides: { left: 1, right: 2 },
      now: "2026-11-30T08:00:00.000Z",
    });
    await show(genou, { entries: [e], editing: 0 });
    expect(all("[aria-pressed=true]").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Gauche : Marche 1",
      "Droite : Marche 2",
    ]);
  });
});
