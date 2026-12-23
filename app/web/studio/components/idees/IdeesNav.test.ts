// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { enableAutoUnmount, mount, RouterLinkStub } from "@vue/test-utils";
import { studioClock } from "../../programme";
import { useStudioStore } from "../../store";
import IdeesNav from "./IdeesNav.vue";

const route = vi.hoisted(() => ({ params: {} as { slug?: string } }));
vi.mock("vue-router", async (orig) => ({ ...(await orig<object>()), useRoute: () => route }));
enableAutoUnmount(afterEach);

const idea = (slug: string, date: string | null) => ({
  slug,
  path: `data/propositions/${slug}.md`,
  errors: date ? [] : ["illisible"],
  proposition: date
    ? { kind: "seance", status: "open", date, summary: `Idée ${date}`, seance: {} }
    : null,
});

beforeEach(() => {
  setActivePinia(createPinia());
  route.params = {};
  vi.spyOn(studioClock, "today").mockReturnValue("2026-12-22");
});

function open(...ideas: ReturnType<typeof idea>[]) {
  useStudioStore().state = {
    propositions: ideas,
    studio: { seances: [], programmes: [] },
    versions: {},
  } as never;
  return mount(IdeesNav, { global: { stubs: { RouterLink: RouterLinkStub } } });
}
const titles = (w: ReturnType<typeof open>) =>
  w.findAll("[data-testid=idea-row] .line-clamp-2").map((t) => t.text());

describe("Idées, colonne de gauche", () => {
  test("récentes d'abord ; les anciennes repliées et comptées", () => {
    const w = open(idea("a", "2026-12-01"), idea("b", "2026-12-18"), idea("c", "2026-12-21"));
    expect(titles(w)).toEqual(["Idée 2026-12-21", "Idée 2026-12-18", "Idée 2026-12-01"]);
    const old = w.get("[data-testid=old-ideas]");
    expect(old.get("summary").text()).toBe("Anciennes (1)");
    expect((old.element as HTMLDetailsElement).open).toBe(false);
  });

  test("l'idée ouverte reste visible : le groupe ancien s'ouvre", () => {
    route.params = { slug: "a" };
    const w = open(idea("a", "2026-12-01"));
    expect((w.get("[data-testid=old-ideas]").element as HTMLDetailsElement).open).toBe(true);
  });

  test("jamais de slug montré", () => {
    const w = open(idea("secret-slug", null));
    expect(w.text()).toContain("Idée illisible");
    expect(w.text()).not.toContain("secret-slug");
  });
});
