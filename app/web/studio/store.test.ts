// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useStudioStore } from "./store";

const state = {
  studio: { exercises: [], seances: [], programmes: [] },
  errors: ["une erreur"],
  invalid: [],
  versions: { "catalogue/a.md": "abc" },
  comments: {},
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

  test("imageUrl selon le dossier", () => {
    const s = useStudioStore();
    expect(s.imageUrl({ private: false }, "a.png")).toBe("/api/studio/image/public/a.png");
    expect(s.imageUrl({ private: true }, "a.png")).toBe("/api/studio/image/private/a.png");
  });
});
