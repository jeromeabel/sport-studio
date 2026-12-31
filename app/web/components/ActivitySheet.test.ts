// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { Bike } from "@lucide/vue";
import { afterEach, describe, expect, test, vi } from "vitest";
import ActivitySheet from "./ActivitySheet.vue";

const byText = (t: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === t);
const click = async (el: Element | null | undefined) => {
  (el as HTMLElement).click();
  await flushPromises();
};
const sheet = (props: Record<string, unknown> = {}) =>
  mount(ActivitySheet, {
    props: { open: true, label: "Vélo", icon: Bike, ...props },
    attachTo: document.body,
  });

const minutes = () => document.querySelector<HTMLInputElement>('input[aria-label^="Durée"]')!;
const typeMinutes = async (v: string) => {
  minutes().value = v;
  minutes().dispatchEvent(new Event("input"));
  await flushPromises();
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("ActivitySheet", () => {
  test("« Pas fait » : seulement si on peut défaire, sans rien enregistrer", async () => {
    sheet({ minutes: 40, editing: true });
    await flushPromises();
    expect(byText("Pas fait")).toBeUndefined();
    document.body.innerHTML = "";
    const w = sheet({ minutes: 40, editing: true, undoable: true });
    await flushPromises();
    await click(byText("Pas fait"));
    expect(w.emitted("undo")).toHaveLength(1);
    expect(w.emitted("save")).toBeUndefined();
    expect(w.emitted("update:open")?.at(-1)).toEqual([false]);
  });

  test("affiche les minutes données", async () => {
    sheet({ minutes: 40 });
    await flushPromises();
    expect(minutes().value).toBe("40");
  });

  test("nombre exact de minutes, tapé", async () => {
    const w = sheet({ minutes: 40 });
    await flushPromises();
    await typeMinutes("37");
    await click(byText("Fait"));
    expect(w.emitted("save")?.[0]).toEqual([{ durationMin: 37 }]);
  });

  test("clavier ouvert : le champ touché revient sous les yeux", async () => {
    let shrink = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(cb: () => void) {
          shrink = cb;
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    sheet({ minutes: 40 });
    await flushPromises();
    const scroll = vi.fn();
    minutes().scrollIntoView = scroll;
    minutes().focus();
    shrink();
    expect(scroll).toHaveBeenCalledWith({ block: "center" });
    vi.unstubAllGlobals();
  });

  test("champ vidé ou à zéro : la dernière durée valable revient", async () => {
    const w = sheet({ minutes: 40 });
    await flushPromises();
    for (const v of ["", "0"]) {
      await typeMinutes(v);
      minutes().dispatchEvent(new Event("blur"));
      await flushPromises();
      expect(minutes().value).toBe("40");
    }
    await click(byText("Fait"));
    expect(w.emitted("save")?.[0]).toEqual([{ durationMin: 40 }]);
  });

  test("moins 5 puis enregistrer", async () => {
    const w = sheet({ minutes: 40 });
    await flushPromises();
    await click(document.querySelector('[aria-label="Diminuer : Durée"]'));
    await click(byText("Fait"));
    expect(w.emitted("save")?.[0]).toEqual([{ durationMin: 35 }]);
  });

  test("entrée déjà écrite : « Enregistrer »", async () => {
    const w = sheet({ minutes: 40, editing: true });
    await flushPromises();
    await click(byText("Enregistrer"));
    expect(w.emitted("save")?.[0]).toEqual([{ durationMin: 40 }]);
  });

  test("défaut 30 min, sans champ de note", async () => {
    const w = sheet();
    await flushPromises();
    expect(minutes().value).toBe("30");
    expect(document.querySelector("textarea")).toBeNull();
    await click(byText("Fait"));
    expect(w.emitted("save")?.[0]).toEqual([{ durationMin: 30 }]);
  });

  test("poignée et « Annuler » : ferme sans rien enregistrer, un seul bouton plein", async () => {
    const w = sheet();
    await flushPromises();
    expect(document.querySelector("[data-testid=sheet-handle]")).not.toBeNull();
    expect(document.querySelectorAll("[data-size=primary-action]")).toHaveLength(1);
    await click(byText("Annuler"));
    expect(w.emitted("save")).toBeUndefined();
    expect(w.emitted("update:open")?.[0]).toEqual([false]);
  });
});

describe("distance d'un footing", () => {
  const list = {
    defaut: "lac",
    parcours: [
      { id: "lac", nom: "Lac", km: 5, passages: ["Gare", "Lac"] },
      { id: "pont", nom: "Pont", km: 8.5, passages: ["Gare", "Pont"] },
    ],
  };
  const other = () => document.querySelector<HTMLInputElement>('[data-testid="other-km"]')!;
  const type = async (v: string) => {
    other().value = v;
    other().dispatchEvent(new Event("input"));
    await flushPromises();
  };
  const tile = (nom: string) =>
    [...document.querySelectorAll('[role="group"] button')].find((b) =>
      b.textContent?.includes(nom),
    );

  test("parcours par défaut, puis un autre", async () => {
    const w = sheet({ distance: { list, fresh: true } });
    await flushPromises();
    await click(byText("Fait"));
    expect(w.emitted("save")?.[0]).toEqual([{ durationMin: 30, distanceKm: 5, parcours: "lac" }]);
    await w.setProps({ open: false });
    await w.setProps({ open: true });
    await flushPromises();
    await click(tile("Pont"));
    await click(byText("Fait"));
    expect(w.emitted("save")?.[1]).toEqual([
      { durationMin: 30, distanceKm: 8.5, parcours: "pont" },
    ]);
  });

  test("distance tapée : remplace le parcours ; illisible : rien n'est noté", async () => {
    const w = sheet({ distance: { list, fresh: true } });
    await flushPromises();
    await type("abc");
    expect(document.querySelector('[role="alert"] [data-kind="error"]')).not.toBeNull();
    await click(byText("Fait"));
    expect(w.emitted("save")).toBeUndefined();
    await type("7,15");
    await click(byText("Fait"));
    expect(w.emitted("save")?.[0]).toEqual([{ durationMin: 30, distanceKm: 7.15 }]);
  });

  test("footing déjà noté : sa distance reste, même si le parcours a été corrigé", async () => {
    const w = sheet({ distance: { list, km: 4.8, route: "lac" }, editing: true });
    await flushPromises();
    await click(byText("Enregistrer"));
    expect(w.emitted("save")?.[0]).toEqual([{ durationMin: 30, distanceKm: 4.8, parcours: "lac" }]);
  });
});
