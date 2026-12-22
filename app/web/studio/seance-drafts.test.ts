// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { withDose } from "../../domain/dose-edit";
import { removeStep } from "../../domain/seance-edit";
import { droppedText, useSeanceDrafts } from "./seance-drafts";
import type { SeanceForm } from "./seance";
import { useStudioStore } from "./store";

const api = vi.hoisted(() => ({ saveSeance: vi.fn(), getState: vi.fn() }));
vi.mock("./api", () => api);

const A = "data/seances/a.md";
const seance = (slug: string, title: string) => ({
  slug,
  title,
  notes: "",
  phases: [
    {
      title: "Corps",
      steps: [
        {
          id: "aaa",
          slug: "pompe",
          label: "Pompe",
          detail: "3 fois dix",
          dose: { sets: 3, reps: 10 },
        },
        { id: "bbb", slug: "squat", label: "Squat", dose: { sets: 3, reps: 10 } },
      ],
    },
  ],
});
const state = (
  versions: Record<string, string> = { [A]: "a1", "data/seances/b.md": "b1" },
  titleA = "A",
) =>
  ({
    studio: {
      seances: [seance("a", titleA), seance("b", "B")],
      exercises: [],
      programmes: [{ slug: "p" }],
    },
    versions: { ...versions, "data/programmes/p.md": "p1" },
    comments: {},
    materiel: { state: "ok", value: { interieur: [], exterieur: [], dehors: [] }, version: "m1" },
    propositions: [],
  }) as never;

const setTitle = (title: string) => (f: SeanceForm) => ({ ...f, title });

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
  useStudioStore().apply(state());
});

describe("useSeanceDrafts", () => {
  test("note à commentaires : la perte est demandée avant d'écrire", async () => {
    useStudioStore().apply({ ...(state() as object), comments: { [A]: true } } as never);
    const ask = vi.spyOn(window, "confirm").mockReturnValue(false);
    const d = useSeanceDrafts();
    d.open("a");
    d.editForm("a", setTitle("A2"));
    expect(await d.save("a")).toBe(false);
    expect(ask).toHaveBeenCalledOnce();
    expect(api.saveSeance).not.toHaveBeenCalled();
    expect(d.dirty).toEqual(["a"]);
    api.saveSeance.mockResolvedValue({ ok: true, data: { state: state(), dropped: [] } });
    ask.mockReturnValue(true);
    expect(await d.save("a")).toBe(true);
  });

  test("passer à une autre note garde le brouillon", () => {
    const d = useSeanceDrafts();
    d.open("a");
    d.editForm("a", setTitle("A2"));
    d.open("b");
    expect(d.open("a")?.draft.form.title).toBe("A2");
    expect(d.dirty).toEqual(["a"]);
  });

  test("annuler rend le texte de dose effacé", () => {
    const d = useSeanceDrafts();
    d.open("a");
    d.editForm("a", (f) => ({
      ...f,
      phases: f.phases.map((p) => ({
        ...p,
        steps: p.steps.map((s) => (s.id === "aaa" ? withDose(s, { sets: 4, reps: 10 }) : s)),
      })),
    }));
    expect(d.get("a")!.draft.form.phases[0]!.steps[0]!.detail).toBeUndefined();
    expect(d.undo("a")).toBe(true);
    expect(d.get("a")!.draft.form.phases[0]!.steps[0]!.detail).toBe("3 fois dix");
    expect(d.dirty).toEqual([]);
    expect(d.undo("a")).toBe(false);
  });

  test("la frappe dans un champ s'annule d'un coup", () => {
    const d = useSeanceDrafts();
    d.open("a");
    for (const t of ["Ax", "Axy", "Axyz"]) d.editForm("a", setTitle(t), { merge: "title" });
    d.undo("a");
    expect(d.get("a")!.draft.form.title).toBe("A");
  });

  test("« Annuler » disparaît dès qu'un geste plus récent suit", () => {
    const d = useSeanceDrafts();
    d.open("a");
    d.editForm("a", (f) => ({ ...f, ...removeStep(f, "aaa") }), { toast: "Pompe retiré" });
    expect(d.toast).toMatchObject({ slug: "a", undo: true });
    d.editForm("a", setTitle("Z"));
    expect(d.toast).toBeNull();
  });

  test("enregistrer : versions envoyées, historique vidé, doses de programme dites", async () => {
    const d = useSeanceDrafts();
    d.open("a");
    d.edit("a", (x) => ({ form: { ...x.form, title: "A2" }, dehors: true }));
    api.saveSeance.mockResolvedValue({
      ok: true,
      data: { state: state({ [A]: "a2" }, "A2"), dropped: [{ programme: "P", label: "Pompe" }] },
    });
    expect(await d.save("a")).toBe(true);
    expect(api.saveSeance).toHaveBeenCalledWith(
      "a",
      expect.objectContaining({
        base: "a1",
        dehors: true,
        bases: { "data/programmes/p.md": "p1", "data/profil/materiel.md": "m1" },
      }),
    );
    expect(d.dirty).toEqual([]);
    expect(d.get("a")).toMatchObject({ base: "a2", past: [] });
    expect(d.toast?.text).toBe("Le programme ne change plus la dose de Pompe.");
  });

  test("409 : conflit, brouillon gardé, rien ne repart tout seul", async () => {
    const d = useSeanceDrafts();
    d.open("a");
    d.editForm("a", setTitle("Mienne"));
    api.saveSeance.mockResolvedValue({ ok: false, status: 409, error: "x", path: A });
    expect(await d.save("a")).toBe(false);
    expect(d.get("a")).toMatchObject({ conflict: true });
    expect(d.get("a")!.draft.form.title).toBe("Mienne");
    expect(await d.save("a")).toBe(false);
    expect(api.saveSeance).toHaveBeenCalledTimes(1);

    api.getState.mockResolvedValue({ ok: true, data: state({ [A]: "a9" }, "Ailleurs") });
    await d.keepMine("a");
    expect(d.get("a")).toMatchObject({ base: "a9", conflict: false });
    expect(d.dirty).toEqual(["a"]);
    await d.reload("a");
    expect(d.get("a")!.draft.form.title).toBe("Ailleurs");
    expect(d.dirty).toEqual([]);
  });

  test("saisie pendant l'enregistrement : reste à enregistrer", async () => {
    const d = useSeanceDrafts();
    d.open("a");
    d.editForm("a", setTitle("A2"));
    let answer!: (v: unknown) => void;
    api.saveSeance.mockReturnValue(new Promise((r) => (answer = r)));
    const done = d.save("a");
    d.editForm("a", setTitle("A3"));
    answer({ ok: true, data: { state: state({ [A]: "a2" }, "A2"), dropped: [] } });
    await done;
    expect(d.dirty).toEqual(["a"]);
    expect(d.get("a")).toMatchObject({ base: "a2", conflict: false });
    d.undo("a");
    expect(d.get("a")!.draft.form.title).toBe("A2");
    expect(d.dirty).toEqual([]);
  });

  test("note changée ailleurs : relue sans brouillon, conflit avec", () => {
    const d = useSeanceDrafts();
    const store = useStudioStore();
    d.open("a");
    store.apply(state({ [A]: "a2" }, "Obsidian"));
    expect(d.get("a")).toMatchObject({ base: "a2", conflict: false });
    expect(d.get("a")!.draft.form.title).toBe("Obsidian");
    d.editForm("a", setTitle("Mienne"));
    store.apply(state({ [A]: "a3" }, "Encore"));
    expect(d.get("a")).toMatchObject({ conflict: true });
    expect(d.get("a")!.draft.form.title).toBe("Mienne");
  });

  test("nouvelle séance : à enregistrer dès sa création", () => {
    const d = useSeanceDrafts();
    d.create("neuve", { title: "Neuve", phases: [{ title: "Corps", steps: [] }] });
    expect(d.dirty).toEqual(["neuve"]);
    expect(d.get("neuve")!.base).toBeNull();
  });
});

test("droppedText", () => {
  expect(droppedText([])).toBeNull();
  expect(droppedText([{ label: "A" }, { label: "B" }, { label: "A" }])).toBe(
    "Le programme ne change plus la dose de A et B.",
  );
});
