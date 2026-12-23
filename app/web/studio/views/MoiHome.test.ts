// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from "@vue/test-utils";
import MoiHome from "./MoiHome.vue";

const api = vi.hoisted(() => ({ getProfilNote: vi.fn() }));
vi.mock("../api", async (orig) => ({ ...(await orig<object>()), ...api }));
enableAutoUnmount(afterEach);

const NOTES: Record<string, object> = {
  objectifs: {
    data: {
      objectifs: [
        { id: "a", texte: "Toucher le sol", rang: "prioritaire" },
        { id: "b", texte: "Dormir", rang: "general" },
      ],
    },
    body: "",
  },
  "avis-soignants": {
    text: "# Avis\n\n## 2026-01-02 — Dr A\n\nAncien.\n\n## 2026-03-04 — Dr B\n\nRécent, tel quel.\n",
  },
  "points-faibles": { text: "# Points\n\n## Épaule\n\nx\n" },
};

beforeEach(() => {
  setActivePinia(createPinia());
  api.getProfilNote.mockImplementation((name: string) =>
    Promise.resolve({ ok: true, data: { name, present: true, version: "1", ...NOTES[name] } }),
  );
});

async function open() {
  const w = mount(MoiHome, { global: { stubs: { RouterLink: RouterLinkStub } } });
  await flushPromises();
  return w;
}

describe("Moi, vue d'ensemble", () => {
  test("objectifs prioritaires seuls, zones, avis datés du plus récent au plus ancien", async () => {
    const w = await open();
    expect(w.get("[data-testid=home-goals]").text()).toContain("Toucher le sol");
    expect(w.get("[data-testid=home-goals]").text()).not.toContain("Dormir");
    expect(w.get("[data-testid=home-zones]").text()).toBe("Épaule");
    const avis = w.findAll("[data-testid=home-avis]");
    expect(avis.map((a) => a.get("summary").text())).toEqual([
      "4 mars 2026 · Dr B",
      "2 janvier 2026 · Dr A",
    ]);
    expect(avis.map((a) => (a.element as HTMLDetailsElement).open)).toEqual([true, false]);
    expect(avis[0]!.text()).toContain("Récent, tel quel.");
  });

  test("aucun lien de la colonne de gauche n'est redit", async () => {
    const w = await open();
    const to = w.findAllComponents(RouterLinkStub).map((l) => l.props("to"));
    expect(to).toEqual(["/studio/programme"]);
  });

  test("notes vides ou illisibles : dit, sans rien inventer", async () => {
    api.getProfilNote.mockImplementation((name: string) =>
      Promise.resolve(
        name === "avis-soignants"
          ? { ok: false, status: 500, error: "note illisible" }
          : { ok: true, data: { name, present: false, version: null, text: "", body: "" } },
      ),
    );
    const w = await open();
    expect(w.find("[data-testid=home-zones]").exists()).toBe(false);
    expect(w.get("[role=alert]").text()).toBe("note illisible");
  });
});
