import { describe, expect, test } from "vitest";
import { reactive } from "vue";
import { dropSeanceDraft, hasSeanceDraft, keepSeanceDraft, takeSeanceDraft } from "./draft";
import type { SeanceForm } from "./seance";

const form = (): SeanceForm => ({
  title: "Renfo modifié",
  quick: false,
  daily: false,
  light: false,
  phases: [
    {
      uid: "phase-1",
      title: "Corps",
      steps: [
        { id: "pont", slug: "pont-fessier", label: "Pont", dose: { sets: 2, reps: [8, 10] } },
      ],
    },
  ],
  body: "",
});

describe("brouillon de séance", () => {
  test("gardé puis repris tel quel (formulaire réactif), une seule fois", () => {
    const f = reactive(form());
    keepSeanceDraft("seance:renfo", {
      form: f,
      base: "v1",
      slug: "",
      invalidDoses: [],
      invalidText: {},
    });
    f.title = "Changé après";
    expect(hasSeanceDraft("seance:renfo")).toBe(true);
    expect(takeSeanceDraft("seance:renfo", "v1")?.form).toEqual(form());
    expect(hasSeanceDraft("seance:renfo")).toBe(false);
    expect(takeSeanceDraft("seance:renfo", "v1")).toBeNull();
  });

  test("base différente (note changée entre-temps) → null, brouillon oublié", () => {
    keepSeanceDraft("seance:renfo", {
      form: form(),
      base: "v1",
      slug: "",
      invalidDoses: [],
      invalidText: {},
    });
    expect(takeSeanceDraft("seance:renfo", "v2")).toBeNull();
    expect(hasSeanceDraft("seance:renfo")).toBe(false);
  });

  test("une clé par séance ou proposition ; dropSeanceDraft l'oublie", () => {
    keepSeanceDraft("seance:a", {
      form: form(),
      base: "v1",
      slug: "",
      invalidDoses: [],
      invalidText: {},
    });
    keepSeanceDraft("proposition:a", {
      form: { ...form(), title: "Proposée" },
      base: null,
      slug: "a",
      invalidDoses: ["pont"],
      invalidText: {},
    });
    const taken = takeSeanceDraft("proposition:a", null);
    expect(taken?.form.title).toBe("Proposée");
    expect(taken?.slug).toBe("a");
    expect(taken?.invalidDoses).toEqual(["pont"]);
    dropSeanceDraft("seance:a");
    expect(takeSeanceDraft("seance:a", "v1")).toBeNull();
  });

  test("texte des doses invalides : rendu tel quel, copié (pas partagé)", () => {
    const invalidText = { pont: { reps: "3x" } };
    keepSeanceDraft("seance:renfo", {
      form: form(),
      base: "v1",
      slug: "",
      invalidDoses: ["pont"],
      invalidText,
    });
    invalidText.pont.reps = "changé après";
    expect(takeSeanceDraft("seance:renfo", "v1")?.invalidText).toEqual({ pont: { reps: "3x" } });
  });

  test("slug tapé à la main : gardé dans le brouillon ; absent (ancien brouillon) → undefined", () => {
    keepSeanceDraft("seance:a", {
      form: form(),
      base: null,
      slug: "renfo-modifie",
      slugTouched: true,
      invalidDoses: [],
      invalidText: {},
    });
    expect(takeSeanceDraft("seance:a", null)?.slugTouched).toBe(true);
    keepSeanceDraft("seance:b", {
      form: form(),
      base: null,
      slug: "",
      invalidDoses: [],
      invalidText: {},
    });
    expect(takeSeanceDraft("seance:b", null)?.slugTouched).toBeUndefined();
  });
});
