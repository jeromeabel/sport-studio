// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { removeStep } from "../../domain/seance-edit";
import { useSeanceDrafts } from "./seance-drafts";
import type { SeanceForm } from "./seance";
import { useStudioStore } from "./store";

const api = vi.hoisted(() => ({ saveSeance: vi.fn(), getState: vi.fn() }));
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
      programmes: [{ slug: "p" }],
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
});
