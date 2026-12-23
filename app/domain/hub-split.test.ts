import { describe, expect, test } from "vitest";
import { bundleFixture } from "../test/fixtures/bundle.ts";
import { programmeSeances, splitSeances } from "./hub-split.ts";

const none = new Set<string>();
const list = [
  { slug: "libre" },
  { slug: "prevue" },
  { slug: "matin", daily: true as const },
  { slug: "pause", quick: true as const },
  { slug: "aimee" },
];
const slugs = (l: readonly { slug: string }[]) => l.map((s) => s.slug);

describe("programmeSeances", () => {
  test("les séances des jours, jamais les activités ; rien sans programme", () => {
    expect([...programmeSeances(bundleFixture)]).toEqual(["renfo"]);
    expect(programmeSeances({ programme: null }).size).toBe(0);
    expect(programmeSeances(null).size).toBe(0);
  });
});

describe("splitSeances", () => {
  test("programme, chaque jour, accès rapide et gardées d'abord ; l'ordre reçu ne bouge pas", () => {
    const r = splitSeances(list, { programme: new Set(["prevue"]), keep: new Set(["aimee"]) });
    expect(slugs(r.shown)).toEqual(["prevue", "matin", "pause", "aimee"]);
    expect(slugs(r.others)).toEqual(["libre"]);
  });
  test("rien à montrer d'abord : tout est montré, sans repli", () => {
    const r = splitSeances([{ slug: "a" }, { slug: "b" }], { programme: none, keep: none });
    expect(slugs(r.shown)).toEqual(["a", "b"]);
    expect(r.others).toEqual([]);
  });
});
