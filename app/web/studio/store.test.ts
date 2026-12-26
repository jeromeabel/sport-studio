// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useStudioStore } from "./store";

const state = {
  studio: { exercises: [], seances: [], programmes: [], conseils: [] },
  errors: ["une erreur"],
  warnings: [],
  invalid: [],
  versions: { "catalogue/a.md": "abc" },
  comments: {},
  propositions: [],
  journal: [],
  bundle: null,
  unsent: null,
  root: "/racine",
  materiel: { state: "absent" as const, value: null, version: null },
  objectifs: [],
  modeles: { items: [], errors: [] },
  regles: { items: [], errors: [] },
  cibles: { sources: [], savoir: [] },
};

beforeEach(() => setActivePinia(createPinia()));

describe("useStudioStore", () => {
  test("load() remplit state", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(state))),
    );
    const s = useStudioStore();
    await s.load();
    expect(s.state?.errors).toEqual(["une erreur"]);
    expect(s.error).toBeNull();
    expect(s.version("catalogue/a.md")).toBe("abc");
    expect(s.version("x.md")).toBeNull();
  });

  test("erreur réseau : message français", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
    );
    const s = useStudioStore();
    await s.load();
    expect(s.state).toBeNull();
    expect(s.error).toMatch(/serveur de dev/);
  });

  test("erreur HTTP : message du serveur", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "refusé" }), { status: 403 })),
    );
    const s = useStudioStore();
    await s.load();
    expect(s.error).toContain("refusé");
  });

  test("chargements qui se chevauchent : la dernière requête l'emporte", async () => {
    const resolvers: ((r: Response) => void)[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((r) => resolvers.push(r))),
    );
    const s = useStudioStore();
    const older = s.load();
    const newer = s.load();
    resolvers[1](new Response(JSON.stringify({ ...state, versions: { "catalogue/a.md": "new" } })));
    await newer;
    resolvers[0](new Response(JSON.stringify({ ...state, versions: { "catalogue/a.md": "old" } })));
    await older;
    expect(s.version("catalogue/a.md")).toBe("new");
  });

  test("apply() l'emporte sur un chargement en cours", async () => {
    let resolve: (r: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((r) => (resolve = r))),
    );
    const s = useStudioStore();
    const pending = s.load();
    s.apply({ ...state, versions: { "catalogue/a.md": "written" } });
    resolve(new Response(JSON.stringify({ ...state, versions: { "catalogue/a.md": "old" } })));
    await pending;
    expect(s.version("catalogue/a.md")).toBe("written");
  });

  test("imageUrl selon le dossier", () => {
    const s = useStudioStore();
    expect(s.imageUrl({ private: false }, "a.png")).toBe("/api/studio/image/public/a.png");
    expect(s.imageUrl({ private: true }, "a.png")).toBe("/api/studio/image/private/a.png");
  });
});
