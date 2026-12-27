// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { removeStep } from "../../domain/seance-edit";
import { useSeanceDrafts } from "./seance-drafts";
import type { SeanceForm } from "./seance";
import { useStudioStore } from "./store";

const api = vi.hoisted(() => ({ saveSeance: vi.fn(), saveNote: vi.fn(), getState: vi.fn() }));
vi.mock("./api", () => api);

const A = "data/seances/a.md";
const P = "data/programmes/p.md";
const state = (a = "a1", more: object = {}) =>
  ({
    studio: {
      seances: ["a", "b"].map((slug) => ({
        slug,
        title: slug.toUpperCase(),
        notes: "",
        phases: [
          {
            title: "Corps",
            steps: [
              { id: "aaa", label: "Pompe", dose: { sets: 3, reps: 10 } },
              { id: "bbb", label: "Squat", dose: { sets: 3, reps: 10 } },
            ],
          },
        ],
      })),
      exercises: [],
      programmes: [{ slug: "p", blocks: [] }],
    },
    versions: { [A]: a, "data/seances/b.md": "b1", [P]: "p1" },
    comments: {},
    materiel: { state: "ok", value: { interieur: [], exterieur: [], dehors: [] }, version: "m1" },
    propositions: [],
    ...more,
  }) as never;
const ok = (version: string, dropped: { label: string }[] = []) => ({
  ok: true,
  data: { state: state(version), dropped },
});
const title = (t: string) => (f: SeanceForm) => ({ ...f, title: t });
const drop = (id: string) => (f: SeanceForm) => ({ ...f, ...removeStep(f, id) });
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const setup = (live = true) => {
  const d = useSeanceDrafts();
  d.live = live;
  d.open("a");
  return d;
};

describe("enregistrement immédiat (page Séance)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    setActivePinia(createPinia());
    useStudioStore().apply(state());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test("deux gestes rapprochés : une seule écriture, 600 ms après le second", async () => {
    const d = setup();
    api.saveSeance.mockResolvedValue(ok("a2"));
    d.editForm("a", title("X"));
    expect(d.status("a")).toBe("saving");
    await wait(300);
    d.editForm("a", title("Y"));
    await wait(599);
    expect(api.saveSeance).not.toHaveBeenCalled();
    await wait(1);
    expect(api.saveSeance).toHaveBeenCalledTimes(1);
    expect(d.status("a")).toBe("saved");
  });

  test("ancien écran : rien ne s'écrit sans enregistrer", async () => {
    const d = setup(false);
    d.editForm("a", title("X"));
    await wait(20000);
    expect(api.saveSeance).not.toHaveBeenCalled();
  });

  test("« Annuler » reste 8 s après l'écriture, rend l'état d'avant et l'écrit", async () => {
    const d = setup();
    api.saveSeance.mockResolvedValueOnce(ok("a2")).mockResolvedValueOnce(ok("a3"));
    d.editForm("a", title("X"), { toast: "Nom changé." });
    await wait(7999);
    expect(d.toast?.text).toBe("Nom changé.");
    d.undoToast();
    expect(d.get("a")!.draft.form.title).toBe("A");
    await wait(600);
    expect(api.saveSeance).toHaveBeenCalledTimes(2);
    expect(api.saveSeance.mock.calls[1]![1]).toMatchObject({ base: "a2" });
  });

  test("retirer un exercice ne s'écrit qu'une fois « Annuler » passé : le plan garde ses doses", async () => {
    const d = setup();
    api.saveSeance.mockResolvedValue(ok("a2", [{ label: "Pompe" }]));
    d.editForm("a", drop("aaa"), { toast: "Pompe : retiré." });
    await wait(7999);
    expect(api.saveSeance).not.toHaveBeenCalled();
    d.undoToast();
    await wait(20000);
    expect(api.saveSeance).not.toHaveBeenCalled();
    d.editForm("a", drop("aaa"), { toast: "Pompe : retiré." });
    await wait(8000);
    expect(api.saveSeance).toHaveBeenCalledTimes(1);
    expect(d.toast?.text).toBe("Le programme ne change plus la dose de Pompe.");
  });

  test("flush écrit tout de suite, même un retrait", async () => {
    const d = setup();
    api.saveSeance.mockResolvedValue(ok("a2"));
    d.editForm("a", drop("aaa"));
    expect(await d.flush("a")).toBe(true);
    expect(api.saveSeance).toHaveBeenCalledTimes(1);
    await wait(20000);
    expect(api.saveSeance).toHaveBeenCalledTimes(1);
  });

  test("un geste pendant l'écriture part ensuite, avec la nouvelle version", async () => {
    const d = setup();
    let done!: (r: unknown) => void;
    api.saveSeance.mockReturnValueOnce(new Promise((r) => (done = r)));
    api.saveSeance.mockResolvedValue(ok("a3"));
    d.editForm("a", title("X"));
    await wait(600);
    d.editForm("a", title("Y"));
    await wait(1000);
    expect(api.saveSeance).toHaveBeenCalledTimes(1);
    done(ok("a2"));
    await wait(0);
    expect(api.saveSeance.mock.calls[1]![1]).toMatchObject({ base: "a2" });
    d.undo("a");
    expect(d.get("a")!.draft.form.title).toBe("X");
  });

  test("autre note changée entre-temps : relit et réessaie une fois", async () => {
    const d = setup();
    const elsewhere = { ok: false, status: 409, error: "Changé", path: P };
    api.getState.mockResolvedValue({ ok: true, data: state() });
    api.saveSeance.mockResolvedValueOnce(elsewhere).mockResolvedValueOnce(ok("a2"));
    d.editForm("a", title("X"));
    await wait(600);
    expect(api.saveSeance).toHaveBeenCalledTimes(2);
    expect(d.status("a")).toBe("saved");
    // La séance écrite juste avant est bien celle du disque ; seule l'autre note a changé.
    api.getState.mockResolvedValue({ ok: true, data: state("a2") });
    api.saveSeance.mockResolvedValue(elsewhere);
    d.editForm("a", title("Y"));
    await wait(600);
    expect(api.saveSeance).toHaveBeenCalledTimes(4);
    expect(d.status("a")).toBe("error");
  });

  test("409 sur la séance : plus d'écriture avant « garder la mienne »", async () => {
    const d = setup();
    api.saveSeance.mockResolvedValueOnce({ ok: false, status: 409, error: "Changé", path: A });
    d.editForm("a", title("X"));
    await wait(600);
    expect(d.status("a")).toBe("error");
    d.editForm("a", title("Y"));
    await wait(5000);
    expect(api.saveSeance).toHaveBeenCalledTimes(1);
    api.getState.mockResolvedValue({ ok: true, data: state("a5") });
    api.saveSeance.mockResolvedValue(ok("a6"));
    await d.keepMine("a");
    await wait(600);
    expect(api.saveSeance.mock.calls[1]![1]).toMatchObject({ base: "a5" });
  });

  test("commentaires : demandé une fois ; refusé, le geste est défait", async () => {
    const d = setup();
    const comments = { comments: { [A]: true } };
    useStudioStore().apply(state("a1", comments));
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
    d.editForm("a", title("X"));
    await wait(600);
    expect(api.saveSeance).not.toHaveBeenCalled();
    expect(d.get("a")!.draft.form.title).toBe("A");
    api.saveSeance.mockResolvedValue({
      ok: true,
      data: { state: state("a2", comments), dropped: [] },
    });
    d.editForm("a", title("X"));
    await wait(600);
    d.editForm("a", title("Y"));
    await wait(600);
    expect(api.saveSeance).toHaveBeenCalledTimes(2);
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  test("fermeture : écrit sans poser de question", async () => {
    const d = setup();
    api.saveSeance.mockResolvedValue(ok("a2"));
    d.editForm("a", drop("aaa"));
    d.flushQuietly();
    await wait(0);
    expect(api.saveSeance).toHaveBeenCalledTimes(1);
  });

  test("même réglage après 8 s : un « Annuler » chacun", async () => {
    const d = setup();
    api.saveSeance.mockResolvedValue(ok("a2"));
    d.editForm("a", title("X"), { merge: "t" });
    await wait(9000);
    d.editForm("a", title("Y"), { merge: "t" });
    d.undo("a");
    expect(d.get("a")!.draft.form.title).toBe("X");
  });

  test("refaire rend le geste défait ; un nouveau geste oublie ce qui était à refaire", async () => {
    const d = setup();
    api.saveSeance.mockResolvedValue(ok("a2"));
    d.editForm("a", title("X"));
    await wait(600);
    expect([d.canUndo("a"), d.canRedo("a")]).toEqual([true, false]);
    d.undo("a");
    expect([d.canUndo("a"), d.canRedo("a")]).toEqual([false, true]);
    await wait(600);
    expect(d.redo("a")).toBe(true);
    expect(d.get("a")!.draft.form.title).toBe("X");
    await wait(600);
    expect(api.saveSeance).toHaveBeenCalledTimes(3);
    d.undo("a");
    d.editForm("a", title("Y"));
    expect(d.canRedo("a")).toBe(false);
    expect(d.redo("a")).toBe(false);
  });

  describe("doses du plan parties avec une étape", () => {
    const change = { seance: "a", step: "aaa", dose: { sets: 4, reps: 8 } };
    const plan = (slug: string, changes: object[]) => ({
      slug,
      name: slug,
      start: "2026-11-30",
      weeks: 4,
      goal: "Tenir",
      rules: [],
      notes: "Texte",
      blocks: [{ weeks: 4, changes, days: { lun: { items: [{ seance: "a", main: true }] } } }],
    });
    const Q = "data/programmes/q.md";
    /** `p` porte la dose, `q` non ; `q1` : version de l'autre plan. */
    const full = (a: string, p: string, changes: object[], q = "q1") => {
      const s = state(a) as { studio: { programmes: unknown[] }; versions: object };
      s.studio.programmes = [plan("p", changes), plan("q", [])];
      s.versions = { ...s.versions, [P]: p, [Q]: q };
      return s as never;
    };
    const answer = (st: never, dropped: object[] = []) => ({
      ok: true,
      data: { state: st, dropped },
    });
    async function removed(q = "q1") {
      useStudioStore().apply(full("a1", "p1", [change]));
      const d = setup();
      api.saveSeance.mockResolvedValueOnce(
        answer(full("a2", "p2", [], q), [{ programme: "p", label: "Pompe" }]),
      );
      d.editForm("a", drop("aaa"));
      await wait(8000);
      expect(api.saveSeance).toHaveBeenCalledTimes(1);
      return d;
    }

    test("annuler après l'écriture les rend, et seulement au plan touché", async () => {
      const d = await removed("q2");
      api.saveSeance.mockResolvedValueOnce(answer(full("a3", "p2", [], "q2")));
      api.saveNote.mockResolvedValue({ ok: true, data: full("a3", "p3", [change], "q2") });
      d.undo("a");
      await wait(600);
      expect(api.saveNote).toHaveBeenCalledTimes(1);
      const sent = api.saveNote.mock.calls[0]![0];
      expect(sent).toMatchObject({ kind: "programme", slug: "p", base: "p2" });
      expect(sent.data.blocks[0].changes).toEqual([change]);
      expect(d.toast?.text).toBe("Les doses du plan sont revenues aussi.");
      expect(d.status("a")).toBe("saved");
    });

    test("plan modifié depuis : il n'est pas touché, et c'est dit", async () => {
      const d = await removed();
      useStudioStore().apply(full("a2", "p9", []));
      api.saveSeance.mockResolvedValueOnce(answer(full("a3", "p9", [])));
      d.undo("a");
      await wait(600);
      expect(api.saveNote).not.toHaveBeenCalled();
      expect(d.toast?.text).toContain("Le plan a changé depuis");
    });
  });
});
