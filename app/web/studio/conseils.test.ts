import { describe, expect, test } from "vitest";
import type { Conseil } from "../../domain/conseil";
import {
  conseilPayload,
  conseilToForm,
  groupConseils,
  sameConseilForm,
  suggestSlug,
} from "./conseils";

const studio = {
  exercises: [
    { slug: "planche", name: "Planche" },
    { slug: "pont", name: "Pont fessier" },
  ],
  seances: [{ slug: "renfo", title: "Renfo de base" }],
} as never;

const c = (slug: string, over: Partial<Conseil> = {}): Conseil => ({
  slug,
  text: `t ${slug}`,
  source: "moi",
  anchor: { exercice: "planche" },
  date: "2026-11-01",
  active: true,
  notes: "",
  ...over,
});

describe("groupConseils", () => {
  test("exercices puis séances, libellé = nom ou titre", () => {
    const g = groupConseils(
      [
        c("a", { anchor: { seance: "renfo" } }),
        c("b", { anchor: { exercice: "pont" } }),
        c("d", { anchor: { exercice: "planche" } }),
      ],
      studio,
    );
    expect(g.map((x) => x.label)).toEqual(["Planche", "Pont fessier", "Renfo de base"]);
    expect(g.at(-1)?.anchor).toEqual({ seance: "renfo" });
  });

  test("dans un groupe : soignant, moi, coach, date décroissante", () => {
    const [g] = groupConseils(
      [
        c("coach", { source: "coach" }),
        c("vieux", { date: "2026-10-01" }),
        c("soin", { source: "soignant" }),
        c("recent", { date: "2026-11-20" }),
      ],
      studio,
    );
    expect(g!.items.map((x) => x.slug)).toEqual(["soin", "recent", "vieux", "coach"]);
  });

  test("ancre inconnue : le slug sert de libellé", () => {
    const [g] = groupConseils([c("a", { anchor: { exercice: "fantome" } })], studio);
    expect(g!.label).toBe("fantome");
  });
});

test("suggestSlug : premier numéro libre", () => {
  expect(suggestSlug({ exercice: "planche" }, ["planche-1", "planche-2"])).toBe("planche-3");
  expect(suggestSlug(null, [])).toBe("");
});

test("payload : ref vide absente, active seulement si faux", () => {
  const f = conseilToForm(c("a"));
  expect(conseilPayload(f).data).toEqual({
    text: "t a",
    source: "moi",
    anchor: { exercice: "planche" },
    date: "2026-11-01",
  });
  expect(conseilPayload({ ...f, active: false, ref: " x " }).data).toMatchObject({
    active: false,
    ref: "x",
  });
});

test("sameConseilForm : égalité profonde, ordre des clés indifférent", () => {
  const f = conseilToForm(c("a"));
  const reordered = Object.fromEntries(Object.entries(f).reverse()) as typeof f;
  expect(sameConseilForm(f, reordered)).toBe(true);
  expect(sameConseilForm(f, { ...reordered, text: "autre" })).toBe(false);
});
