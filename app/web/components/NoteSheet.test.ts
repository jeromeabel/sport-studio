// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import { HEALTH_LINE } from "../../domain/imprevu";
import NoteSheet from "./NoteSheet.vue";

const byText = (t: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === t);
const click = async (el: Element | null | undefined) => {
  (el as HTMLElement).click();
  await flushPromises();
};
/** L'échelle est repliée : un tap pour l'ouvrir. */
const openPain = () => click(document.querySelector('[data-testid="pain-open"]'));

afterEach(() => {
  document.body.innerHTML = "";
});

describe("NoteSheet", () => {
  test("douleur 5 : ligne soignant, puis enregistrement", async () => {
    const w = mount(NoteSheet, { props: { open: true, note: "dur" }, attachTo: document.body });
    await flushPromises();
    expect(document.body.textContent).not.toContain(HEALTH_LINE);
    await openPain();
    await click(document.querySelector('[data-testid="pain-5"]'));
    expect(document.body.textContent).toContain("En cas de doute, voir avec le soignant.");
    await click(byText("Enregistrer"));
    expect(w.emitted("save")?.[0]).toEqual([{ note: "dur", pain: 5 }]);
  });

  test("douleur facultative et effaçable", async () => {
    const w = mount(NoteSheet, {
      props: { open: true, note: "ok", pain: 2 },
      attachTo: document.body,
    });
    await flushPromises();
    await click(document.querySelector("[data-testid=pain-clear]"));
    await click(byText("Enregistrer"));
    expect(w.emitted("save")?.[0]).toEqual([{ note: "ok" }]);
  });
});

describe("NoteSheet, titre et douleur repliée", () => {
  const open = async (props: { note: string; pain?: number; hidePain?: boolean }) => {
    mount(NoteSheet, { props: { open: true, ...props }, attachTo: document.body });
    await flushPromises();
    return document.querySelector("[data-testid=note-sheet]")!;
  };
  test("note vide : « Ajouter une note », l'échelle attend un tap", async () => {
    const s = await open({ note: "" });
    expect(s.textContent).toContain("Ajouter une note");
    expect(s.querySelector("[role=radiogroup]")).toBeNull();
    await openPain();
    expect(s.querySelector("[role=radiogroup]")).not.toBeNull();
  });
  test("note existante : « Modifier la note » ; douleur notée : échelle ouverte", async () => {
    const s = await open({ note: "dur", pain: 2 });
    expect(s.textContent).toContain("Modifier la note");
    expect(s.querySelector("[role=radiogroup]")).not.toBeNull();
  });
  test("`hidePain` : aucune douleur à noter", async () => {
    const s = await open({ note: "", hidePain: true });
    expect(s.querySelector("[data-testid=pain-open]")).toBeNull();
  });
});

describe("NoteSheet, boutons pleins", () => {
  test("après le choix d'une douleur, au plus un bouton plein", async () => {
    mount(NoteSheet, { props: { open: true, note: "" }, attachTo: document.body });
    await flushPromises();
    await openPain();
    await click(document.querySelector('[data-testid="pain-5"]'));
    expect(document.querySelectorAll('[data-variant="default"]').length).toBeLessThanOrEqual(1);
  });
});

describe("NoteSheet, poignée", () => {
  test("poignée en tête, comme les autres feuilles", async () => {
    mount(NoteSheet, { props: { open: true, note: "" }, attachTo: document.body });
    await flushPromises();
    expect(document.querySelector("[data-testid=note-sheet] [data-testid=sheet-handle]")).not.toBe(
      null,
    );
  });
});

describe("NoteSheet, endroits du corps", () => {
  const coude = { id: "coude", titre: "Coude", said: { text: "" } };
  const genou = { id: "genou", titre: "Genou", said: { text: "raide" } };
  const type = async (v: string) => {
    const t = document.querySelector("textarea")!;
    t.value = v;
    t.dispatchEvent(new Event("input"));
    await flushPromises();
  };
  const open = async (note: string) => {
    const w = mount(NoteSheet, {
      props: { open: true, note, hidePain: true, spots: [coude, genou] },
      attachTo: document.body,
    });
    await flushPromises();
    return w;
  };

  test("les mots tout juste écrits suivent l'endroit, avec sens et intensité", async () => {
    const w = await open("");
    await type("ça tire");
    await click(byText("Coude"));
    expect(document.querySelector("textarea")!.value).toBe("ça tire");
    await click(document.querySelector('[data-testid="trend-mieux"]'));
    await click(document.querySelector('[data-testid="pain-4"]'));
    expect(document.body.textContent).toContain(HEALTH_LINE);
    await click(byText("Enregistrer"));
    expect(w.emitted("save")?.[0]).toEqual([
      {
        note: "",
        spots: [{ endroit: coude, said: { text: "ça tire", trend: "mieux", intensity: 4 } }],
      },
    ]);
  });

  test("une note du jour gardée reste au jour ; l'endroit montre la sienne", async () => {
    const w = await open("bonne journée");
    await click(byText("Genou"));
    expect(document.querySelector("textarea")!.value).toBe("raide");
    await click(byText("Enregistrer"));
    expect(w.emitted("save")?.[0]).toEqual([{ note: "bonne journée" }]);
  });

  test("endroits arrivés après l'ouverture : le détail s'ouvre quand même", async () => {
    const w = mount(NoteSheet, {
      props: { open: true, note: "", hidePain: true, spots: [] as (typeof coude)[] },
      attachTo: document.body,
    });
    await flushPromises();
    await w.setProps({ spots: [coude, genou] });
    await click(byText("Genou"));
    expect(document.querySelector('[data-testid="pain-4"]')).not.toBeNull();
    expect(document.querySelector("textarea")!.value).toBe("raide");
  });
});
