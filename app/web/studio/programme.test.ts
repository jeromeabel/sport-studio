import { describe, expect, test } from "vitest";
import type { Block, Programme, Seance } from "../../domain/schema";
import {
  changeTargets,
  currentProgrammeSlug,
  currentWeek,
  mondayOptions,
  programmeForm,
  programmeFrontmatter,
  programmePayload,
  programmeSummary,
  sameProgrammeForm,
  splitProgrammeErrors,
  weekRange,
  type ProgrammeForm,
} from "./programme";

const seances: Seance[] = [
  {
    slug: "renfo",
    title: "Renfo",
    notes: "",
    phases: [
      {
        title: "Corps",
        steps: [
          { id: "planche", label: "Planche", dose: { sets: 2, hold: 30, rest: 60 } },
          { id: "pont", label: "Pont", dose: { sets: 2, reps: 12 }, days: ["jeu"] },
          { id: "texte", label: "Respirer" },
        ],
      },
    ],
  },
];

const block = (over: Partial<Block> = {}): Block => ({
  weeks: 1,
  days: { lun: { items: [{ seance: "renfo", main: true }] } },
  changes: [],
  ...over,
});

const form = (over: Partial<ProgrammeForm> = {}): ProgrammeForm => ({
  name: "Test",
  start: "2026-11-30",
  goal: "Régularité",
  rules: [],
  blocks: [block()],
  body: "",
  ...over,
});

describe("champs du plan", () => {
  const full = (): ProgrammeForm =>
    form({
      objectifs: [{ id: "o1", cibles: ["force", "souffle"] }],
      voulu: ["regle:x"],
      blocks: [
        block({
          days: { mar: { items: [{ activity: "velo", label: "Vélo", minutes: [35, 40] }] } },
          rounds: [{ seance: "renfo", step: "planche", count: 4 }],
        }),
      ],
    });

  test("gardés à l'aller-retour", () => {
    const fm = programmeFrontmatter(full());
    const back = programmeFrontmatter(programmeForm(fm, ""));
    expect(back.objectifs).toEqual(full().objectifs);
    expect(back.voulu).toEqual(["regle:x"]);
    expect(back.blocks).toEqual(full().blocks);
    expect(programmePayload(full()).data.blocks[0]!.rounds).toEqual(full().blocks[0]!.rounds);
  });

  test("absents quand ils sont vides", () => {
    const fm = programmeFrontmatter(
      form({ objectifs: [], voulu: [], blocks: [block({ rounds: [] })] }),
    );
    expect(fm).not.toHaveProperty("objectifs");
    expect(fm).not.toHaveProperty("voulu");
    expect(fm.blocks[0]).not.toHaveProperty("rounds");
  });

  test("chacun compte dans la comparaison", () => {
    expect(sameProgrammeForm(full(), full())).toBe(true);
    const b = full().blocks[0]!;
    const others: Partial<ProgrammeForm>[] = [
      { objectifs: [{ id: "o1", cibles: ["force"] }] },
      { objectifs: [{ id: "o2", cibles: ["force", "souffle"] }] },
      { voulu: [] },
      { blocks: [{ ...b, rounds: [{ seance: "renfo", step: "planche", count: 5 }] }] },
      {
        blocks: [
          {
            ...b,
            days: { mar: { items: [{ activity: "velo", label: "Vélo", minutes: [35, 45] }] } },
          },
        ],
      },
    ];
    for (const o of others) expect(sameProgrammeForm(full(), { ...full(), ...o })).toBe(false);
  });
});

describe("programmePayload", () => {
  test("weeks calculé, jours vides et notes vides retirés, main: false retiré", () => {
    const f = form({
      blocks: [
        block({
          weeks: 2,
          days: {
            lun: { note: "", items: [{ seance: "renfo", main: false }] },
            mar: { items: [] },
            mer: { note: "repos actif", items: [] },
          },
        }),
        block({ weeks: 3 }),
      ],
    });
    const { data } = programmePayload(f);
    expect(data.weeks).toBe(5);
    expect(data.blocks[0]!.days).toEqual({
      lun: { items: [{ seance: "renfo" }] },
      mer: { note: "repos actif", items: [] },
    });
  });

  test("bloc sans changement sérialisé sans `changes`", () => {
    const f = form({
      blocks: [
        block(),
        block({ changes: [{ seance: "renfo", step: "planche", dose: { sets: 3 } }] }),
      ],
    });
    const { data } = programmePayload(f);
    expect(data.blocks[0]).not.toHaveProperty("changes");
    expect(data.blocks[1]!.changes).toEqual([
      { seance: "renfo", step: "planche", dose: { sets: 3 } },
    ]);
  });
});

describe("tests clés", () => {
  test("gardés par le formulaire, jamais édités", () => {
    const cles = ["a-demo", "b-demo"];
    expect(programmePayload(form({ cles })).data.cles).toEqual(cles);
    expect(programmePayload(form()).data).not.toHaveProperty("cles");
    const f = programmeForm(programmeFrontmatter(form({ cles })), "");
    expect(f.cles).toEqual(cles);
    expect(
      programmeFrontmatter(programmeForm(programmeFrontmatter(form({ cles })), "")).cles,
    ).toEqual(cles);
  });
});

describe("tests prévus", () => {
  const tests = [{ week: 1, day: "mer" as const, repere: "planche" }];
  test("gardés à l'enregistrement, absents quand il n'y en a pas", () => {
    expect(programmePayload(form({ tests })).data.tests).toEqual(tests);
    expect(programmePayload(form({ tests: [] })).data).not.toHaveProperty("tests");
    expect(programmePayload(form()).data).not.toHaveProperty("tests");
  });
  test("lus dans le formulaire ; retirés avec la semaine qui saute", () => {
    const f = programmeForm(programmeFrontmatter(form({ tests })), "");
    expect(f.tests).toEqual(tests);
    const far = [...tests, { week: 3, day: "ven" as const, repere: "planche" }];
    expect(programmePayload(form({ tests: far })).data.tests).toEqual(tests);
  });
  test("comptent pour « modifié »", () => {
    expect(sameProgrammeForm(form({ tests }), form({ tests: [] }))).toBe(false);
    expect(sameProgrammeForm(form({ tests }), form({ tests }))).toBe(true);
  });
});

describe("sameProgrammeForm", () => {
  test("doses comparées champ par champ, ordre des clés indifférent", () => {
    const a = form({
      blocks: [
        block(),
        block({ changes: [{ seance: "renfo", step: "planche", dose: { sets: 2, hold: 40 } }] }),
      ],
    });
    const b = form({
      blocks: [
        block(),
        block({ changes: [{ seance: "renfo", step: "planche", dose: { hold: 40, sets: 2 } }] }),
      ],
    });
    expect(sameProgrammeForm(a, b)).toBe(true);
    const c = structuredClone(b);
    c.blocks[1]!.changes[0]!.dose.hold = 45;
    expect(sameProgrammeForm(a, c)).toBe(false);
  });

  test("main et note du jour comptent", () => {
    const a = form();
    const b = structuredClone(a);
    delete b.blocks[0]!.days.lun!.items[0]!.main;
    expect(sameProgrammeForm(a, b)).toBe(false);
    expect(sameProgrammeForm(a, form({ blocks: [block()] }))).toBe(true);
  });
});

describe("mondayOptions", () => {
  test("lundis seulement, autour d'aujourd'hui, valeur actuelle incluse", () => {
    const opts = mondayOptions("2026-11-27", "2020-01-06");
    expect(opts.every((o) => new Date(`${o.value}T00:00:00Z`).getUTCDay() === 1)).toBe(true);
    expect(opts.map((o) => o.value)).toContain("2026-11-23");
    expect(opts.map((o) => o.value)).toContain("2026-11-30");
    expect(opts[0]!.value).toBe("2020-01-06");
    expect(opts.find((o) => o.value === "2026-11-30")!.label).toBe("lun. 30/11/2026");
  });
});

describe("changeTargets", () => {
  test("seulement les étapes avec dose", () => {
    expect(changeTargets(seances)).toEqual([
      {
        slug: "renfo",
        title: "Renfo",
        steps: [
          { id: "planche", label: "Planche" },
          { id: "pont", label: "Pont" },
        ],
      },
    ]);
  });
});

describe("splitProgrammeErrors", () => {
  test("par bloc, par champ, le reste à part", () => {
    expect(
      splitProgrammeErrors({
        start: "doit être un lundi",
        "blocks.1.changes.0.dose": "requis",
        "blocks.0.weeks": "trop petit",
        "rules.0.title": "requis",
      }),
    ).toEqual({
      fields: { start: "doit être un lundi" },
      blocks: { 0: ["weeks : trop petit"], 1: ["changes.0.dose : requis"] },
      other: [["rules.0.title", "requis"]],
    });
  });
});

describe("currentWeek", () => {
  const p = { start: "2026-11-02", weeks: 4 };
  test("pendant : numéro de la semaine", () => {
    expect(currentWeek(p, "2026-11-02")).toBe(1);
    expect(currentWeek(p, "2026-11-15")).toBe(2);
    expect(currentWeek(p, "2026-11-29")).toBe(4);
  });
  test("avant ou après : null", () => {
    expect(currentWeek(p, "2026-11-01")).toBeNull();
    expect(currentWeek(p, "2026-11-30")).toBeNull();
  });
});

describe("currentProgrammeSlug", () => {
  const prog = (slug: string, start: string, weeks: number) =>
    ({ slug, name: slug, start, weeks, rules: [], blocks: [], notes: "" }) as unknown as Programme;
  const ps = [prog("p2", "2027-01-04", 4), prog("p1", "2026-11-30", 4)];
  test("dans P1 → P1 ; entre les deux → P2 ; après tout → dernier ; vide → null", () => {
    expect(currentProgrammeSlug(ps, "2026-12-10")).toBe("p1");
    expect(currentProgrammeSlug(ps, "2026-12-31")).toBe("p2");
    expect(currentProgrammeSlug(ps, "2027-06-01")).toBe("p2");
    expect(currentProgrammeSlug([ps[1]!], "2027-06-01")).toBe("p1");
    expect(currentProgrammeSlug([], "2026-12-10")).toBeNull();
  });
});

describe("textes de la page Programme", () => {
  test("résumé : semaines, du … au …, objectif en minuscule", () => {
    expect(programmeSummary({ start: "2026-11-30", weeks: 4, goal: "Régularité" })).toBe(
      "4 semaines · du lundi 30 novembre au dimanche 27 décembre 2026 · objectif : régularité",
    );
    expect(programmeSummary({ start: "2026-12-28", weeks: 1 })).toBe(
      "1 semaine · du lundi 28 décembre 2026 au dimanche 3 janvier 2027",
    );
  });

  test("dates d'une semaine : mois répété seulement s'il change", () => {
    expect(weekRange("2026-11-30")).toBe("30 nov. – 6 déc.");
    expect(weekRange("2026-12-07")).toBe("7 – 13 déc.");
  });
});
