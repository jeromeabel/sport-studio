import { describe, expect, test } from "vitest";
import { departDone, departMissing, departParts, departReperes, levels } from "./depart";
import type { JournalEntry } from "./journal";
import { releveEntry, RepereFrontmatter, type Repere } from "./reperes";

const make = (slug: string, data: object): Repere => ({
  ...RepereFrontmatter.parse({ label: slug, ...data }),
  slug,
});
const version = make("demo-version", {
  kind: "palier",
  paliers: ["Facile", "Dur"],
  depart: true,
  part: "force",
  order: 2,
});
const souple = make("demo-souplesse", {
  kind: "temps",
  paliers: [5, 10],
  depart: true,
  part: "souplesse",
  order: 1,
});
const libre = make("demo-libre", { kind: "nombre", paliers: [5] });
const pause = make("demo-pause", {
  kind: "nombre",
  paliers: [5],
  depart: true,
  status: "paused",
});
const all = [version, souple, libre, pause];

const releve = (repere: Repere, date: string, value: number, extra: object = {}): JournalEntry => ({
  ...releveEntry({ repere, date, value, now: `${date}T10:00:00.000Z` }),
  ...extra,
});

describe("repères du départ", () => {
  test("departReperes : depart, pas en pause, tri par order", () => {
    expect(departReperes(all).map((r) => r.slug)).toEqual(["demo-souplesse", "demo-version"]);
  });

  test("departMissing : un relevé passé suffit, le reste manque", () => {
    const e = [releve(version, "2026-12-01", 0, { mode: "passe" })];
    expect(departMissing(all, e).map((r) => r.slug)).toEqual(["demo-souplesse"]);
    expect(departDone(all, e)).toBe(false);
  });

  test("un relevé effacé ne compte pas", () => {
    const e = [releve(version, "2026-12-01", 2, { removed: true })];
    expect(departMissing(all, e)).toHaveLength(2);
  });

  test("un repère en pause après coup sort de la liste", () => {
    expect(departMissing([pause], [])).toEqual([]);
    expect(departDone([pause], [])).toBe(true);
  });

  test("aucun repère depart : rien à faire", () => {
    expect(departMissing([libre], [])).toEqual([]);
    expect(departDone([libre], [])).toBe(true);
  });

  test("relevé orphelin ignoré", () => {
    const orphan = releve(make("ancien", { kind: "nombre", paliers: [5] }), "2026-12-01", 5);
    expect(departMissing(all, [orphan])).toHaveLength(2);
  });

  test("departParts : force et geste déclarés, le reste essayé", () => {
    const parts = departParts(departReperes(all));
    expect(parts.declare.map((r) => r.slug)).toEqual(["demo-version"]);
    expect(parts.essai.map((r) => r.slug)).toEqual(["demo-souplesse"]);
  });
});

describe("levels", () => {
  test("relevé orphelin ignoré", () => {
    const orphan = releve(make("ancien", { kind: "nombre", paliers: [5] }), "2026-12-01", 5);
    expect(levels(all, [orphan])).toEqual([]);
  });

  test("déclaré puis guidé plus bas : le niveau est le guidé", () => {
    const e = [
      releve(version, "2026-12-01", 2, { mode: "declare" }),
      releve(version, "2026-12-08", 1),
    ];
    const [level] = levels(all, e);
    expect(level).toMatchObject({ declared: false, text: "Facile" });
    expect(level!.releve.value).toBe(1);
  });

  test("un relevé déclaré seul : niveau déclaré", () => {
    const [level] = levels(all, [releve(version, "2026-12-01", 2, { mode: "declare" })]);
    expect(level).toMatchObject({ declared: true, text: "Dur" });
  });

  test("relevé effacé ignoré", () => {
    expect(levels(all, [releve(version, "2026-12-01", 2, { removed: true })])).toEqual([]);
  });
});
