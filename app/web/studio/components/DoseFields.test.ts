// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import DoseFields from "./DoseFields.vue";

describe("DoseFields", () => {
  test("affiche la dose reçue dans les champs", () => {
    const w = mount(DoseFields, { props: { modelValue: { sets: 3, reps: [8, 12], side: true } } });
    expect((w.find("[data-field=sets]").element as HTMLInputElement).value).toBe("3");
    expect((w.find("[data-field=reps]").element as HTMLInputElement).value).toBe("8-12");
    expect((w.find("[data-field=side]").element as HTMLInputElement).checked).toBe(true);
  });

  test("12-8 dans reps : erreur sous le champ, valid faux, v-model inchangé", async () => {
    const w = mount(DoseFields, { props: { modelValue: { reps: 10 } } });
    await w.find("[data-field=reps]").setValue("12-8");
    expect(w.text()).toContain("croissant");
    expect(w.emitted("valid")?.at(-1)).toEqual([false]);
    expect(w.emitted("update:modelValue")).toBeUndefined();
  });

  test("saisie valide : dose émise, valid vrai", async () => {
    const w = mount(DoseFields, { props: { modelValue: undefined } });
    await w.find("[data-field=reps]").setValue("8-12");
    await w.find("[data-field=rest]").setValue("60");
    expect(w.emitted("update:modelValue")?.at(-1)).toEqual([{ reps: [8, 12], rest: 60 }]);
    expect(w.emitted("valid")?.at(-1)).toEqual([true]);
  });

  test("repos : un intervalle est refusé (secondes entières)", async () => {
    const w = mount(DoseFields, { props: { modelValue: undefined } });
    await w.find("[data-field=rest]").setValue("30-60");
    expect(w.emitted("valid")?.at(-1)).toEqual([false]);
    expect(w.find("[data-error=rest]").exists()).toBe(true);
  });

  test("tous les champs vidés : undefined", async () => {
    const w = mount(DoseFields, { props: { modelValue: { sets: 3, side: true } } });
    await w.find("[data-field=sets]").setValue("");
    await w.find("[data-field=side]").setValue(false);
    expect(w.emitted("update:modelValue")?.at(-1)).toEqual([undefined]);
    expect(w.emitted("valid")?.at(-1)).toEqual([true]);
  });

  test("saisie invalide puis nouvelle dose de l'extérieur : valid réémis à vrai", async () => {
    const w = mount(DoseFields, { props: { modelValue: { reps: 10 } } });
    await w.find("[data-field=reps]").setValue("12-8");
    expect(w.emitted("valid")?.at(-1)).toEqual([false]);
    await w.setProps({ modelValue: { reps: 8 } });
    expect((w.find("[data-field=reps]").element as HTMLInputElement).value).toBe("8");
    expect(w.emitted("valid")?.at(-1)).toEqual([true]);
    expect(w.find("[data-error=reps]").exists()).toBe(false);
  });

  test("même dose, autre ordre des clés : rien n'est émis", async () => {
    const w = mount(DoseFields, { props: { modelValue: { hold: 30, sets: 2 } } });
    await w.find("[data-field=sets]").setValue("2");
    expect(w.emitted("update:modelValue")).toBeUndefined();
  });
});

describe("DoseFields — dose venue de l'extérieur", () => {
  const repsValue = (w: ReturnType<typeof mount>) =>
    (w.find("[data-field=reps]").element as HTMLInputElement).value;

  test("une dose autre venue du parent remplit les champs", async () => {
    const w = mount(DoseFields, { props: { modelValue: { reps: 10 } } });
    await w.setProps({ modelValue: { reps: 15 } });
    expect(repsValue(w)).toBe("15");
  });

  test("sa propre émission ne réécrit pas la saisie en cours", async () => {
    const w = mount(DoseFields, { props: { modelValue: { reps: 10 } } });
    await w.find("[data-field=reps]").setValue("8-");
    await w.setProps({ modelValue: { reps: 10 } });
    expect(repsValue(w)).toBe("8-");
  });

  test("rechargement à dose identique après saisie invalide : retour à la dose", async () => {
    const w = mount(DoseFields, { props: { modelValue: { reps: 10 }, resetKey: 0 } });
    await w.find("[data-field=reps]").setValue("abc");
    expect(w.emitted("valid")?.at(-1)).toEqual([false]);
    await w.setProps({ modelValue: { reps: 10 }, resetKey: 1 });
    expect(repsValue(w)).toBe("10");
    expect(w.emitted("valid")?.at(-1)).toEqual([true]);
  });
});

describe("DoseFields — en ligne", () => {
  test("six champs courts sans libellé visible, nommés pour le lecteur d'écran", () => {
    const w = mount(DoseFields, { props: { modelValue: { sets: 2, hold: 30 }, inline: true } });
    expect(w.findAll("label")).toHaveLength(0);
    const fields = w.findAll("[data-field]");
    expect(fields.map((f) => f.attributes("data-field"))).toEqual([
      "sets",
      "reps",
      "hold",
      "rest",
      "duration",
      "side",
    ]);
    expect(fields.map((f) => f.attributes("aria-label"))).toEqual([
      "Séries",
      "Répétitions",
      "Tenue (s)",
      "Repos (s)",
      "Durée (s)",
      "Un côté puis l'autre",
    ]);
    expect(w.text()).not.toContain("Un côté puis l'autre");
    expect((w.find("[data-field=hold]").element as HTMLInputElement).value).toBe("30");
  });

  test("saisie en ligne : même validation, même émission", async () => {
    const w = mount(DoseFields, { props: { modelValue: { duration: 60 }, inline: true } });
    await w.find("[data-field=duration]").setValue("120");
    expect(w.emitted("update:modelValue")?.at(-1)).toEqual([{ duration: 120 }]);
    await w.find("[data-field=reps]").setValue("12-8");
    expect(w.emitted("valid")?.at(-1)).toEqual([false]);
    expect(w.find("[data-field=reps]").attributes("aria-invalid")).toBe("true");
    expect(w.find("[data-error=reps]").text()).toContain("croissant");
  });
});
