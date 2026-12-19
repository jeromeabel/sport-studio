// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { celebrateQuote } from "../../domain/celebrate";
import type { SeanceEntry } from "../../domain/journal";
import { bundleFixture } from "../../test/fixtures/bundle";
import { useAppStore } from "../stores/app";
import { useCelebrationStore } from "../stores/celebration";
import CelebrationOverlay from "./CelebrationOverlay.vue";

const days = Array.from({ length: 12 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const quoted = days.find((d) => celebrateQuote(d) !== null)!;
const plain = days.find((d) => celebrateQuote(d) === null)!;

function entry(date: string): SeanceEntry {
  return {
    kind: "seance",
    id: "e1",
    date,
    seance: "renfo",
    durationSec: 42 * 60,
    note: "",
    steps: [
      { id: "a", state: "done" },
      { id: "b", state: "done" },
    ],
  } as unknown as SeanceEntry;
}

async function open(date: string): Promise<void> {
  const store = useAppStore();
  store.bundle = bundleFixture as never;
  store.journal = [entry(date)] as never;
  mount(CelebrationOverlay, { attachTo: document.body });
  useCelebrationStore().show("e1");
  await flushPromises();
}

beforeEach(() => {
  setActivePinia(createPinia());
  window.matchMedia ??= (() => ({ matches: true })) as never;
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("CelebrationOverlay (carte postale)", () => {
  test("pas de bouton Note, « Fermer » seul bouton", async () => {
    await open(plain);
    expect(document.querySelector("[data-testid=celebration-note]")).toBeNull();
    const buttons = [...document.querySelectorAll("[data-testid=celebration] button")];
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(["Fermer"]);
    expect(document.querySelectorAll("[data-size=primary-action]")).toHaveLength(1);
  });

  test("citation dans un bloc distinct avec son auteur", async () => {
    await open(quoted);
    const q = document.querySelector("[data-testid=celebration-quote]");
    expect(q).not.toBeNull();
    expect(q!.textContent).toContain(celebrateQuote(quoted)!.text);
    expect(q!.querySelector("[data-testid=celebration-author]")).not.toBeNull();
  });

  test("« Bravo » en titre les deux jours, ni titre de séance ni chiffre affichés", async () => {
    for (const date of [plain, quoted]) {
      await open(date);
      const party = document.querySelector("[data-testid=celebration]")!;
      expect(party.querySelector("h2")!.textContent!.trim()).toBe("Bravo");
      expect(party.querySelectorAll("[data-testid=celebration-fact]")).toHaveLength(0);
      const shown = [...party.querySelectorAll("p")].filter(
        (p) => !p.classList.contains("sr-only"),
      );
      expect(shown).toHaveLength(0);
      document.body.innerHTML = "";
      setActivePinia(createPinia());
    }
  });

  test("sans citation ce jour-là : pas de bloc de citation", async () => {
    await open(plain);
    expect(document.querySelector("[data-testid=celebration-quote]")).toBeNull();
  });
});
