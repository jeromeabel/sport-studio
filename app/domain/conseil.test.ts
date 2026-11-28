import { describe, expect, test } from "vitest";
import { ConseilFrontmatter } from "./conseil.ts";

const ok = {
  text: "Souffler à l'effort",
  source: "moi",
  anchor: { exercice: "planche" },
  date: "2026-12-01",
};

describe("ConseilFrontmatter", () => {
  test("valide minimal : active vaut true par défaut", () => {
    expect(ConseilFrontmatter.parse(ok).active).toBe(true);
  });
  test("text de 121 caractères refusé", () => {
    expect(ConseilFrontmatter.safeParse({ ...ok, text: "a".repeat(121) }).success).toBe(false);
    expect(ConseilFrontmatter.safeParse({ ...ok, text: "a".repeat(120) }).success).toBe(true);
  });
  test("text multiligne refusé", () => {
    const r = ConseilFrontmatter.safeParse({ ...ok, text: "a\nb" });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain("une seule ligne, 120 caractères au plus");
  });
  test("text avec retour chariot refusé", () => {
    expect(ConseilFrontmatter.safeParse({ ...ok, text: "a\rb" }).success).toBe(false);
  });
  test("anchor à deux clés refusé", () => {
    expect(
      ConseilFrontmatter.safeParse({ ...ok, anchor: { exercice: "a", seance: "b" } }).success,
    ).toBe(false);
  });
  test("anchor vide refusé", () => {
    expect(ConseilFrontmatter.safeParse({ ...ok, anchor: {} }).success).toBe(false);
  });
  test("source kine refusée", () => {
    expect(ConseilFrontmatter.safeParse({ ...ok, source: "kine" }).success).toBe(false);
  });
  test("clé inconnue refusée", () => {
    expect(ConseilFrontmatter.safeParse({ ...ok, extra: 1 }).success).toBe(false);
  });
});
