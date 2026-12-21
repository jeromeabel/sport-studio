import { describe, expect, test } from "vitest";
import type { Block, Programme, Seance } from "../../domain/schema";
import {
  addDayItem,
  blockLabel,
  blockRemovalBlocker,
  blockSummary,
  changeTargets,
  currentProgrammeSlug,
  currentWeek,
  gridModel,
  mondayOptions,
  programmeForm,
  programmeFrontmatter,
  programmePayload,
  programmeSummary,
  removeDayItem,
  sameProgrammeForm,
  setDayMain,
  setDayNote,
  splitProgrammeErrors,
  weekRange,
  weekSummary,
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

describe("blockRemovalBlocker", () => {
  test("bloc 1 refusé tant que le bloc 2 a des changes, avec la raison", () => {
    const blocks = [
      block(),
      block({ changes: [{ seance: "renfo", step: "planche", dose: { sets: 3 } }] }),
    ];
    expect(blockRemovalBlocker(blocks, 0)).toMatch(/bloc 2 a des changements/);
    expect(blockRemovalBlocker(blocks, 1)).toBeNull();
    expect(blockRemovalBlocker([block(), block()], 0)).toBeNull();
  });

  test("dernier bloc restant : refusé", () => {
    expect(blockRemovalBlocker([block()], 0)).toMatch(/au moins un bloc/);
  });
});

describe("gridModel", () => {
  test("doses résolues, étapes filtrées par jour, cellule changée marquée", () => {
    const { weeks, errors } = gridModel(
      {
        slug: "p",
        notes: "",
        ...programmeFrontmatter(
          form({
            blocks: [
              block({
                days: {
                  lun: { items: [{ seance: "renfo", main: true }] },
                  jeu: { items: [{ seance: "renfo" }] },
                },
              }),
              block({
                days: {
                  lun: { items: [{ seance: "renfo", main: true }] },
                  mer: { items: [{ activity: "marche", label: "Marche 30 min" }] },
                },
                changes: [{ seance: "renfo", step: "planche", dose: { sets: 2, hold: 40 } }],
              }),
            ],
          }),
        ),
      },
      seances,
    );
    expect(errors).toEqual([]);
    expect(weeks).toHaveLength(2);
    const lun1 = weeks[0]!.cells.find((c) => c.day === "lun")!;
    expect(lun1.changed).toBe(false);
    expect(lun1.items[0]!.steps.map((s) => s.id)).toEqual(["planche"]);
    expect(lun1.items[0]!.steps[0]!.dose).toBe("2 × 30 s · repos 60 s");
    const jeu1 = weeks[0]!.cells.find((c) => c.day === "jeu")!;
    expect(jeu1.items[0]!.steps.map((s) => s.id)).toEqual(["planche", "pont"]);
    // Clé = même règle que le téléphone (`principalItem`) : sans `main`, le premier élément.
    expect(jeu1.items[0]!.main).toBe(true);
    const lun2 = weeks[1]!.cells.find((c) => c.day === "lun")!;
    expect(lun2.changed).toBe(true);
    expect(lun2.items[0]!.steps[0]).toMatchObject({ changed: true, dose: "2 × 40 s" });
    const mer2 = weeks[1]!.cells.find((c) => c.day === "mer")!;
    expect(mer2.items[0]).toMatchObject({ label: "Marche 30 min", steps: [] });
    expect(lun2.items[0]!.main).toBe(true);
    expect(weeks[1]!.cells.find((c) => c.day === "mar")!.items).toEqual([]);
  });

  test("étape `paused` absente de la grille", () => {
    const paused = structuredClone(seances);
    paused[0]!.phases[0]!.steps[0]!.status = "paused";
    const { weeks } = gridModel({ slug: "p", notes: "", ...programmeFrontmatter(form()) }, paused);
    const lun = weeks[0]!.cells.find((c) => c.day === "lun")!;
    expect(lun.items[0]!.steps.map((s) => s.id)).toEqual([]);
  });

  test("étape introuvable : erreur de résolution remontée", () => {
    const { errors } = gridModel(
      {
        slug: "p",
        notes: "",
        ...programmeFrontmatter(
          form({
            blocks: [block(), block({ changes: [{ seance: "renfo", step: "x", dose: {} }] })],
          }),
        ),
      },
      seances,
    );
    expect(errors).toEqual(["data/programmes/p.md : bloc 2 : étape renfo/x introuvable"]);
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

describe("éléments du jour", () => {
  test("ajouter, retirer, note ; jour vidé retiré", () => {
    let days: Block["days"] = {};
    days = addDayItem(days, "mar", { activity: "velo", label: "Vélo" });
    expect(days.mar).toEqual({ items: [{ activity: "velo", label: "Vélo" }] });
    days = setDayNote(days, "mar", "tranquille");
    expect(days.mar?.note).toBe("tranquille");
    days = removeDayItem(days, "mar", 0);
    expect(days.mar).toEqual({ note: "tranquille", items: [] });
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

describe("weekSummary", () => {
  const prog = (start: string) => ({
    slug: "p",
    notes: "",
    ...programmeFrontmatter(
      form({
        start,
        goal: "Tenir",
        blocks: [
          block({
            weeks: 2,
            days: {
              lun: { items: [{ seance: "renfo", main: true }] },
              mer: {
                items: [{ activity: "marche", label: "Marche" }, { seance: "renfo" }],
              },
            },
          }),
        ],
      }),
    ),
  });

  test("aucun programme : null", () => {
    expect(weekSummary([], seances, "2026-11-30")).toBeNull();
  });

  test("pendant : semaine en cours, dates, clé de chaque jour, autres éléments comptés", () => {
    const s = weekSummary([prog("2026-11-23")], seances, "2026-12-02")!;
    expect(s).toMatchObject({ name: expect.any(String), goal: "Tenir", phase: "during", week: 2 });
    expect(s.of).toBe(2);
    expect(s.days.map((d) => d.date)).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
    expect(s.days[0]).toMatchObject({ day: "lun", key: "Renfo", others: 0 });
    expect(s.days[1]).toMatchObject({ day: "mar", others: 0 });
    expect(s.days[1]!.key).toBeUndefined();
    expect(s.days[2]).toMatchObject({ day: "mer", key: "Marche", others: 1 });
  });

  test("avant le début : semaine 1 ; après la fin : pas de jours", () => {
    expect(weekSummary([prog("2026-12-07")], seances, "2026-11-30")).toMatchObject({
      phase: "before",
      week: 1,
    });
    const after = weekSummary([prog("2026-11-02")], seances, "2026-11-30")!;
    expect(after.phase).toBe("after");
    expect(after.week).toBeUndefined();
    expect(after.days).toEqual([]);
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

  test("bloc : semaines et nombre de changements ; semaine type en jours longs", () => {
    const blocks = [
      block({ weeks: 2 }),
      block({
        weeks: 2,
        days: { lun: { items: [] }, jeu: { items: [{ seance: "renfo", main: true }] } },
        changes: [{ seance: "renfo", step: "planche", dose: { sets: 2 } }],
      }),
    ];
    expect(blockLabel(blocks, 0)).toBe("Bloc 1 · semaines 1 et 2");
    expect(blockLabel(blocks, 1)).toBe("Bloc 2 · semaines 3 et 4 · 1 changement");
    expect(blockSummary(blocks, 1)).toBe("semaines 3 et 4 · semaine type : jeudi · 1 changement");
  });
});

describe("setDayMain", () => {
  test("remplace la clé à sa place ; jour vide → nouvelle clé", () => {
    const days = {
      jeu: { items: [{ seance: "pause" }, { seance: "renfo", main: true }] },
    };
    expect(setDayMain(days, "jeu", "circuit").jeu!.items).toEqual([
      { seance: "pause" },
      { seance: "circuit", main: true },
    ]);
    expect(setDayMain(days, "mar", "circuit").mar!.items).toEqual([
      { seance: "circuit", main: true },
    ]);
  });
});
