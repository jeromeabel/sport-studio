import { describe, expect, test } from "vitest";
import type { StudioState } from "./api";
import { dayOf, daysText, navGroups, openingSeance, seanceImages } from "./nav";

const step = (slug: string) => ({ id: `${slug}1`, slug, label: slug });
const seance = (slug: string, over: Record<string, unknown> = {}) => ({
  slug,
  title: slug.toUpperCase(),
  notes: "",
  phases: [{ title: "Corps", steps: [step("pompe")] }],
  ...over,
});
const exo = (slug: string) => ({
  slug,
  name: slug,
  private: false,
  postures: [{ image: `${slug}.png`, label: "" }],
});
const programme = {
  slug: "p",
  name: "P",
  notes: "",
  start: "2026-11-30",
  weeks: 2,
  rules: [],
  blocks: [
    {
      weeks: 2,
      days: {
        lun: { items: [{ seance: "bas" }] },
        jeu: { items: [{ seance: "haut" }, { seance: "pause" }] },
        ven: { items: [{ seance: "bas" }] },
      },
      changes: [],
    },
  ],
};
const state = (over: Record<string, unknown> = {}) =>
  ({
    studio: {
      seances: [seance("haut"), seance("bas"), seance("autre"), seance("pause", { quick: true })],
      exercises: ["pompe", "a", "b", "c"].map(exo),
      programmes: [programme],
      conseils: [],
      reperes: [],
    },
    invalid: [],
    ...over,
  }) as unknown as StudioState;

describe("navGroups", () => {
  test("la semaine dans l'ordre des jours, une ligne par séance, aujourd'hui en mot", () => {
    const g = navGroups(state(), {}, [], "2026-12-03"); // jeudi
    expect(g.week.map((r) => r.slug)).toEqual(["bas", "haut", "pause"]);
    expect(g.week[0]!.line).toMatch(/^\d+ min · lun\., ven\.$/);
    expect(g.week[1]!.line).toMatch(/· aujourd'hui$/);
    expect(g.week.map((r) => r.today)).toEqual([false, true, true]);
    expect(g.others.map((r) => r.slug)).toEqual(["autre"]);
    expect(g.old).toEqual([]);
  });

  test("avant le début : première semaine, sans « aujourd'hui » ; après la fin : rien de prévu", () => {
    expect(navGroups(state(), {}, [], "2026-11-26").week.map((r) => r.today)).toEqual([
      false,
      false,
      false,
    ]);
    const after = navGroups(state(), {}, [], "2027-01-10");
    expect(after.week.map((r) => r.slug)).toEqual(["pause"]);
    expect(after.old.map((r) => r.slug)).toEqual(["bas", "haut"]);
  });

  test("le brouillon donne le titre ; une séance neuve et une note illisible ont leur place", () => {
    const draft = (title: string) =>
      ({ draft: { form: { ...seance("x"), title }, dehors: false } }) as never;
    const g = navGroups(
      state({ invalid: [{ path: "data/seances/cassee.md", text: "", errors: ["titre absent"] }] }),
      { haut: draft("Haut neuf"), neuve: { ...(draft("Zoé") as object), slug: "neuve" } as never },
      ["haut", "neuve"],
      "2026-12-03",
    );
    expect(g.week[1]).toMatchObject({ title: "Haut neuf", dirty: true });
    expect(g.others.find((r) => r.slug === "neuve")).toMatchObject({ title: "Zoé", dirty: true });
    expect(g.others.find((r) => r.slug === "cassee")).toMatchObject({
      unreadable: true,
      line: "titre absent",
    });
  });
});

describe("openingSeance", () => {
  const at = (today: string) => openingSeance(state().studio, today);
  test("aujourd'hui, sinon la prochaine de la semaine, sinon la première", () => {
    expect(at("2026-12-03")).toBe("haut");
    expect(at("2026-12-01")).toBe("haut"); // mardi → jeudi
    expect(at("2026-12-05")).toBe("bas"); // samedi : plus rien, début de semaine
    expect(at("2027-01-10")).toBe("autre");
  });
  test("aucune séance : rien", () => {
    expect(openingSeance({ ...state().studio, seances: [] }, "2026-12-03")).toBeNull();
  });
});

test("images : le corps d'abord, trois au plus, sans doublon", () => {
  const phases = [
    { title: "Échauffement", steps: [step("a")] },
    { title: "Corps", steps: [step("b"), step("b"), step("c")] },
    { title: "Retour au calme", steps: [step("pompe")] },
  ];
  expect(seanceImages(phases, state().studio).map((u) => u.split("/").at(-1))).toEqual([
    "b.png",
    "c.png",
    "a.png",
  ]);
});

test("jours", () => {
  expect(dayOf("2026-12-22")).toBe("mar");
  expect(daysText(["lun", "mar"], "mar")).toBe("lun., aujourd'hui");
});
