import { describe, expect, test } from "vitest";
import { reactive } from "vue";
import { dropSeanceDraft, hasSeanceDraft, keepSeanceDraft, takeSeanceDraft } from "./draft";
import type { SeanceForm } from "./seance";

const form = (): SeanceForm => ({
  title: "Renfo modifié",
  quick: false,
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
    keepSeanceDraft("seance:renfo", f, "v1");
    f.title = "Changé après";
    expect(hasSeanceDraft("seance:renfo")).toBe(true);
    expect(takeSeanceDraft("seance:renfo", "v1")).toEqual(form());
    expect(hasSeanceDraft("seance:renfo")).toBe(false);
    expect(takeSeanceDraft("seance:renfo", "v1")).toBeNull();
  });

  test("base différente (note changée entre-temps) → null, brouillon oublié", () => {
    keepSeanceDraft("seance:renfo", form(), "v1");
    expect(takeSeanceDraft("seance:renfo", "v2")).toBeNull();
    expect(hasSeanceDraft("seance:renfo")).toBe(false);
  });

  test("une clé par séance ou proposition ; dropSeanceDraft l'oublie", () => {
    keepSeanceDraft("seance:a", form(), "v1");
    keepSeanceDraft("proposition:a", { ...form(), title: "Proposée" }, null);
    expect(takeSeanceDraft("proposition:a", null)?.title).toBe("Proposée");
    dropSeanceDraft("seance:a");
    expect(takeSeanceDraft("seance:a", "v1")).toBeNull();
  });
});
