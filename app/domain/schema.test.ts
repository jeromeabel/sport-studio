import { describe, expect, it } from "vitest";
import {
  Dose,
  ExerciseFrontmatter,
  ProgrammeFrontmatter,
  SeanceFrontmatter,
  formatZodError,
} from "./schema.ts";

const exercise = {
  name: "Pompe",
  type: "renfo",
  postures: [{ image: "pompe.png", label: "Position haute" }],
  private: false,
};

const step = (id: string, extra: object = {}) => ({ id, label: "Étape", ...extra });
const seance = (steps: object[]) => ({ title: "Séance", phases: [{ title: "Corps", steps }] });

const programme = (over: object = {}) => ({
  name: "Programme",
  start: "2026-11-23",
  weeks: 4,
  goal: "",
  blocks: [{ weeks: 4, days: {} }],
  ...over,
});

const messages = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  (r.error?.issues ?? []).map((i) => i.message).join(" | ");

describe("ExerciseFrontmatter", () => {
  it("accepte un exercice minimal", () => {
    const r = ExerciseFrontmatter.safeParse(exercise);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.zones).toEqual([]);
  });
  it("accepte cardio et équilibre, refuse un type inconnu", () => {
    for (const type of ["cardio", "equilibre"])
      expect(ExerciseFrontmatter.safeParse({ ...exercise, type }).success).toBe(true);
    expect(ExerciseFrontmatter.safeParse({ ...exercise, type: "agilite" }).success).toBe(false);
  });
  it("refuse une clé inconnue", () => {
    expect(ExerciseFrontmatter.safeParse({ ...exercise, status: "paused" }).success).toBe(false);
  });
  it("accepte postures vide ou absent (image à faire)", () => {
    expect(ExerciseFrontmatter.safeParse({ ...exercise, postures: [] }).success).toBe(true);
    const rest: Record<string, unknown> = { ...exercise };
    delete rest.postures;
    const r = ExerciseFrontmatter.safeParse(rest);
    expect(r.success && r.data.postures).toEqual([]);
  });
  it("exige private", () => {
    const rest: Record<string, unknown> = { ...exercise };
    delete rest.private;
    expect(ExerciseFrontmatter.safeParse(rest).success).toBe(false);
  });
});

describe("Dose", () => {
  it("refuse [5, 4]", () => {
    expect(Dose.safeParse({ reps: [5, 4] }).success).toBe(false);
  });
  it("accepte [4, 5]", () => {
    expect(Dose.safeParse({ reps: [4, 5] }).success).toBe(true);
  });
  it("refuse 0 et les non-entiers", () => {
    expect(Dose.safeParse({ sets: 0 }).success).toBe(false);
    expect(Dose.safeParse({ hold: 1.5 }).success).toBe(false);
  });
  it("refuse une clé inconnue", () => {
    expect(Dose.safeParse({ reps: 5, foo: 1 }).success).toBe(false);
  });
});

describe("SeanceFrontmatter", () => {
  it("accepte une séance valide", () => {
    expect(SeanceFrontmatter.safeParse(seance([step("abc123"), step("def456")])).success).toBe(
      true,
    );
  });
  it("plan : nom court, but, étape clé et image pour la page Plan", () => {
    const plan = {
      court: "Haut du corps",
      but: "Pousser et tirer",
      cle: ["abc123"],
      mot: "pompes",
    };
    const r = SeanceFrontmatter.safeParse({ ...seance([step("abc123")]), plan });
    expect(r.success && r.data.plan).toEqual(plan);
  });
  it("plan : refuse un nom trop long et une étape clé absente", () => {
    const court = { ...seance([step("abc123")]), plan: { court: "x".repeat(25) } };
    expect(SeanceFrontmatter.safeParse(court).success).toBe(false);
    const cle = SeanceFrontmatter.safeParse({ ...seance([step("abc123")]), plan: { cle: ["zz"] } });
    expect(cle.success).toBe(false);
    expect(messages(cle)).toContain("zz");
  });
  it("refuse deux étapes de même id, message avec l'id", () => {
    const r = SeanceFrontmatter.safeParse(seance([step("abc123"), step("abc123")]));
    expect(r.success).toBe(false);
    expect(messages(r)).toContain("abc123");
  });
  it("refuse un statut inconnu, au bon chemin", () => {
    const r = SeanceFrontmatter.safeParse(seance([step("abc123", { status: "stop" })]));
    if (r.success) throw new Error("attendu : échec");
    expect(r.error.issues.map((i) => i.path.join("."))).toContain("phases.0.steps.0.status");
  });
  it("refuse un jour inconnu", () => {
    expect(SeanceFrontmatter.safeParse(seance([step("abc123", { days: ["lundi"] })])).success).toBe(
      false,
    );
  });
  it("refuse un id trop court", () => {
    expect(SeanceFrontmatter.safeParse(seance([step("ab")])).success).toBe(false);
  });
  it("ignore les clés inconnues du haut niveau", () => {
    expect(SeanceFrontmatter.safeParse({ ...seance([step("abc123")]), tags: ["x"] }).success).toBe(
      true,
    );
  });
});

describe("ProgrammeFrontmatter", () => {
  it("accepte un programme valide", () => {
    expect(ProgrammeFrontmatter.safeParse(programme()).success).toBe(true);
  });
  it("refuse une somme de semaines fausse", () => {
    const r = ProgrammeFrontmatter.safeParse(
      programme({
        blocks: [
          { weeks: 2, days: {} },
          { weeks: 1, days: {} },
        ],
      }),
    );
    expect(r.success).toBe(false);
    expect(messages(r)).toContain("3 semaines au lieu de 4");
  });
  it("cles : 2 à 4 repères, sans doublon", () => {
    const ok = (cles: string[]) => ProgrammeFrontmatter.safeParse(programme({ cles })).success;
    expect(ok(["a-demo", "b-demo"])).toBe(true);
    expect(ok(["a-demo", "b-demo", "c-demo", "d-demo"])).toBe(true);
    expect(ok(["a-demo"])).toBe(false);
    expect(ok(["a", "b", "c", "d", "e"])).toBe(false);
    const r = ProgrammeFrontmatter.safeParse(programme({ cles: ["a-demo", "a-demo"] }));
    expect(r.success).toBe(false);
    expect(messages(r)).toContain("test clé « a-demo » en double");
  });
  it("refuse un start qui n'est pas un lundi", () => {
    const r = ProgrammeFrontmatter.safeParse(programme({ start: "2026-11-24" }));
    expect(r.success).toBe(false);
    expect(messages(r)).toContain("lundi");
  });
  it("refuse une date impossible", () => {
    expect(ProgrammeFrontmatter.safeParse(programme({ start: "2026-02-30" })).success).toBe(false);
  });
  describe("tests prévus", () => {
    const t = (week: number, day: string, repere = "a") => ({ week, day, repere });
    const parse = (tests: unknown[]) => ProgrammeFrontmatter.safeParse({ ...programme(), tests });
    it("accepte deux tests par semaine", () => {
      expect(parse([t(1, "lun"), t(1, "jeu"), t(4, "lun")]).success).toBe(true);
    });
    it("refuse trois tests la même semaine", () => {
      const r = parse([t(1, "lun"), t(1, "mar"), t(1, "jeu")]);
      expect(r.success).toBe(false);
      expect(messages(r)).toContain("au plus deux tests par semaine");
    });
    it("refuse deux tests le même jour", () => {
      const r = parse([t(2, "lun", "a"), t(2, "lun", "b")]);
      expect(r.success).toBe(false);
      expect(messages(r)).toContain("un seul test par jour");
    });
    it("refuse une semaine après la fin", () => {
      const r = parse([t(5, "lun")]);
      expect(r.success).toBe(false);
      expect(messages(r)).toContain("après la fin");
    });
    it("refuse une liste vide et un champ inconnu", () => {
      expect(parse([]).success).toBe(false);
      expect(parse([{ ...t(1, "lun"), x: 1 }]).success).toBe(false);
    });
  });
  it("refuse deux main le même jour", () => {
    const day = {
      items: [
        { seance: "a", main: true },
        { seance: "b", main: true },
      ],
    };
    expect(
      ProgrammeFrontmatter.safeParse(programme({ blocks: [{ weeks: 4, days: { lun: day } }] }))
        .success,
    ).toBe(false);
  });
  it("accepte un main par jour et une activité", () => {
    const day = {
      items: [
        { seance: "a", main: true },
        { activity: "velo", label: "Vélo" },
      ],
    };
    expect(
      ProgrammeFrontmatter.safeParse(programme({ blocks: [{ weeks: 4, days: { lun: day } }] }))
        .success,
    ).toBe(true);
  });
  it("accepte des changes dans le premier bloc", () => {
    const changes = [{ seance: "a", step: "abc123", dose: { reps: 5 } }];
    expect(
      ProgrammeFrontmatter.safeParse(programme({ blocks: [{ weeks: 4, days: {}, changes }] }))
        .success,
    ).toBe(true);
  });
  it("durée visée d'une activité : deux entiers dans l'ordre", () => {
    const ok = (minutes: unknown) =>
      ProgrammeFrontmatter.safeParse(
        programme({
          blocks: [
            {
              weeks: 4,
              days: { lun: { items: [{ activity: "velo", label: "Vélo", minutes }] } },
            },
          ],
        }),
      ).success;
    expect(ok([35, 40])).toBe(true);
    expect(ok([30, 30])).toBe(true);
    for (const bad of [[40, 35], [0, 5], [10, 601], [10.5, 20], [10]]) expect(ok(bad)).toBe(false);
  });
  it("tours d'un bloc : 1 à 20", () => {
    const ok = (count: number) =>
      ProgrammeFrontmatter.safeParse(
        programme({
          blocks: [{ weeks: 4, days: {}, rounds: [{ seance: "a", step: "x", count }] }],
        }),
      ).success;
    expect([0, 1, 20, 21, 1.5].map(ok)).toEqual([false, true, true, false, false]);
  });
  it("objectifs et voulu : facultatifs, gardés", () => {
    const plain = ProgrammeFrontmatter.parse(programme({}));
    expect(plain).not.toHaveProperty("objectifs");
    expect(plain).not.toHaveProperty("voulu");
    const extra = { objectifs: [{ id: "o1", cibles: ["force"] }], voulu: ["regle:x"] };
    expect(ProgrammeFrontmatter.parse(programme(extra))).toMatchObject(extra);
  });
  it("accepte des changes dans le second bloc", () => {
    const changes = [{ seance: "a", step: "abc123", dose: { reps: 5 } }];
    expect(
      ProgrammeFrontmatter.safeParse(
        programme({
          blocks: [
            { weeks: 2, days: {} },
            { weeks: 2, days: {}, changes },
          ],
        }),
      ).success,
    ).toBe(true);
  });
});

describe("clés inconnues", () => {
  it("refuse chnages dans un bloc", () => {
    const r = ProgrammeFrontmatter.safeParse(
      programme({ blocks: [{ weeks: 4, days: {}, chnages: [] }] }),
    );
    expect(r.success).toBe(false);
  });
  it("refuse stesp dans une phase", () => {
    const r = SeanceFrontmatter.safeParse({
      title: "S",
      phases: [{ title: "P", steps: [], stesp: [] }],
    });
    expect(r.success).toBe(false);
  });
});

describe("formatZodError", () => {
  it("formate fichier : chemin : message", () => {
    const r = SeanceFrontmatter.safeParse(seance([step("abc123"), step("x")]));
    if (r.success) throw new Error("attendu : échec");
    const lines = formatZodError("x.md", r.error);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^x\.md : phases\.0\.steps\.1\.id : .+/);
  });
  it("utilise (racine) pour un chemin vide", () => {
    const r = SeanceFrontmatter.safeParse(null);
    if (r.success) throw new Error("attendu : échec");
    expect(formatZodError("x.md", r.error)[0]).toMatch(/^x\.md : \(racine\) : .+/);
  });
});

describe("matériel et lieu", () => {
  const base = exercise;
  it("equipment : défaut [], valeurs de la liste seulement, pas de doublon", () => {
    expect(ExerciseFrontmatter.parse(base).equipment).toEqual([]);
    expect(ExerciseFrontmatter.safeParse({ ...base, equipment: ["halteres"] }).success).toBe(false);
    const dup = ExerciseFrontmatter.safeParse({ ...base, equipment: ["mur", "mur"] });
    expect(dup.success).toBe(false);
    expect(messages(dup)).toContain("matériel en double : mur");
  });
  it("place : interieur | exterieur, facultatif", () => {
    expect(ExerciseFrontmatter.parse(base).place).toBeUndefined();
    expect(ExerciseFrontmatter.parse({ ...base, place: "exterieur" }).place).toBe("exterieur");
    expect(ExerciseFrontmatter.safeParse({ ...base, place: "salle" }).success).toBe(false);
  });
});

describe("geste, muscles, articulations", () => {
  const parse = (over: object) => ExerciseFrontmatter.safeParse({ ...exercise, ...over });
  it("facultatifs : absents d'une note plus ancienne", () => {
    const e = ExerciseFrontmatter.parse(exercise);
    expect(e.movement).toBeUndefined();
    expect(e.muscles).toBeUndefined();
    expect(e.joints).toBeUndefined();
  });
  it("accepte les valeurs des listes ; `aide` vide par défaut", () => {
    const e = ExerciseFrontmatter.parse({
      ...exercise,
      movement: "pousser",
      muscles: { principal: ["poitrine"] },
      joints: ["epaules", "coudes"],
    });
    expect(e.movement).toBe("pousser");
    expect(e.muscles).toEqual({ principal: ["poitrine"], aide: [] });
    expect(e.joints).toEqual(["epaules", "coudes"]);
  });
  it("refuse une valeur hors liste", () => {
    expect(parse({ movement: "sauter" }).success).toBe(false);
    expect(parse({ muscles: { principal: ["pectoraux"] } }).success).toBe(false);
    expect(parse({ muscles: { principal: ["bras"], aide: ["dos"] } }).success).toBe(false);
    expect(parse({ muscles: { principal: ["bras"], autre: [] } }).success).toBe(false);
    expect(parse({ joints: ["orteils"] }).success).toBe(false);
  });
  it("muscles : 1 à 3 principaux, 4 en aide au plus", () => {
    expect(parse({ muscles: { principal: [] } }).success).toBe(false);
    const three = ["poitrine", "epaules", "bras"];
    expect(parse({ muscles: { principal: three } }).success).toBe(true);
    expect(parse({ muscles: { principal: [...three, "ventre"] } }).success).toBe(false);
    const four = ["ventre", "flancs", "nuque", "mollets"];
    expect(parse({ muscles: { principal: ["bras"], aide: four } }).success).toBe(true);
    expect(parse({ muscles: { principal: ["bras"], aide: [...four, "ischios"] } }).success).toBe(
      false,
    );
  });
  it("refuse un doublon, aussi entre principal et aide", () => {
    expect(messages(parse({ muscles: { principal: ["bras", "bras"] } }))).toContain(
      "muscle en double : bras",
    );
    expect(messages(parse({ muscles: { principal: ["bras"], aide: ["bras"] } }))).toContain(
      "muscle en double : bras",
    );
    expect(messages(parse({ joints: ["genoux", "genoux"] }))).toContain(
      "articulation en double : genoux",
    );
  });
  it("geste : renfo seulement", () => {
    const r = parse({ type: "mobilite", movement: "tirer" });
    expect(messages(r)).toContain("geste réservé au renfo");
    expect(r.error?.issues[0]?.path).toEqual(["movement"]);
  });
});

describe("SeanceFrontmatter : type et variantOf", () => {
  it("accepte type et variantOf", () => {
    const r = SeanceFrontmatter.safeParse({
      ...seance([step("aaa")]),
      type: "mobilite",
      variantOf: "renfo-base",
    });
    expect(r.success).toBe(true);
  });
  it("refuse un type inconnu et un variantOf mal formé", () => {
    expect(SeanceFrontmatter.safeParse({ ...seance([step("aaa")]), type: "yoga" }).success).toBe(
      false,
    );
    expect(
      SeanceFrontmatter.safeParse({ ...seance([step("aaa")]), variantOf: "Renfo Base" }).success,
    ).toBe(false);
  });
});

describe("étape qui vise un test", () => {
  it("accepte repere seul", () => {
    expect(SeanceFrontmatter.safeParse(seance([step("abc123", { repere: "t" })])).success).toBe(
      true,
    );
  });
  it("refuse slug et repere ensemble", () => {
    const r = SeanceFrontmatter.safeParse(seance([step("abc123", { repere: "t", slug: "x" })]));
    expect(r.success).toBe(false);
    expect(messages(r)).toContain("ne vont pas ensemble");
  });
});
