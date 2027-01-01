import { describe, expect, test } from "vitest";
import { zipSync } from "fflate";
import { buildBundle } from "./bundle";
import { bundleFixture } from "../test/fixtures/bundle";
import { markRemoved } from "./gestures";
import { isHeldDay } from "./held";
import { entryToNote, noteFileName, noteToEntry } from "./journal-note";
import { readBundle } from "./read-bundle";
import { checkStudio } from "./studio";
import type { JournalEntry, ReleveEntry } from "./journal";
import { JournalEntry as Entry } from "./journal";
import {
  newPalier,
  parseValue,
  releveEntry,
  RepereFrontmatter,
  imageOf,
  releveAt,
  relevesOf,
  releveChanges,
  isOldMeasure,
  isValidValue,
  repereQuestion,
  repereView,
  repereViews,
  reperePart,
  valueText,
  weekTest,
  repereGroups,
  palierDates,
  type Repere,
} from "./reperes";

const make = (slug: string, data: object): Repere => ({
  ...RepereFrontmatter.parse({ label: slug, ...data }),
  slug,
});
const pompes = make("pompes", { kind: "nombre", paliers: [5, 10, 15] });
const marche = make("marche", { kind: "palier", paliers: ["Assis", "Debout"], every: 2 });
const pesee = make("pesee", { kind: "poids", paliers: [0.5, 1, 2] });
const pause = make("pause", { kind: "nombre", paliers: [1], status: "paused" });

const at = (repere: Repere, date: string, value: number): JournalEntry =>
  releveEntry({ repere, date, value, now: `${date}T10:00:00.000Z` });

describe("note de repère", () => {
  test("paliers croissants, clé inconnue refusée", () => {
    const base = { label: "x", kind: "nombre" };
    expect(RepereFrontmatter.safeParse({ ...base, paliers: [5, 5] }).success).toBe(false);
    expect(RepereFrontmatter.safeParse({ ...base, paliers: [1, 2], zut: 1 }).success).toBe(false);
    expect(RepereFrontmatter.safeParse({ ...base, paliers: ["a"] }).success).toBe(false);
  });
});

describe("lignes de repère", () => {
  const poidsBase = { label: "x", kind: "poids", paliers: [1, 2] };
  const lignes = [
    { valeur: 70, libelle: "Ligne basse" },
    { valeur: 80, libelle: "Ligne haute" },
  ];
  test("poids avec deux lignes : valide ; palier avec lignes : refusé", () => {
    expect(RepereFrontmatter.safeParse({ ...poidsBase, lignes }).success).toBe(true);
    expect(
      RepereFrontmatter.safeParse({ label: "x", kind: "palier", paliers: ["a"], lignes }).success,
    ).toBe(false);
  });
  test("bornes : 1 à 3 lignes, valeur > 0, libellé non vide, clé inconnue refusée", () => {
    const ok = (l: unknown) => RepereFrontmatter.safeParse({ ...poidsBase, lignes: l }).success;
    expect(ok([{ valeur: 5, libelle: "a" }])).toBe(true);
    expect(ok([])).toBe(false);
    expect(ok([...lignes, { valeur: 90, libelle: "c" }, { valeur: 95, libelle: "d" }])).toBe(false);
    expect(ok([{ valeur: 0, libelle: "a" }])).toBe(false);
    expect(ok([{ valeur: 5, libelle: " " }])).toBe(false);
    expect(ok([{ valeur: 5, libelle: "a", zut: 1 }])).toBe(false);
  });
});

describe("relevé", () => {
  test("entrée valide, un par jour et par repère", () => {
    const e = at(pompes, "2026-11-02", 7);
    expect(Entry.parse(e)).toEqual(e);
    expect(e.id).toBe("releve-2026-11-02-pompes");
    expect(e).toMatchObject({ text: "7 fois" });
  });

  test("valeurs en texte", () => {
    const t = make("t", { kind: "temps", paliers: [30] });
    const d = make("d", { kind: "distance", paliers: [1] });
    expect([45, 60, 65].map((v) => valueText(t, v))).toEqual(["45 s", "1 min", "1 min 05"]);
    expect(valueText(d, 2.5)).toBe("2,5 km");
    expect([0, 1, 2].map((v) => valueText(marche, v))).toEqual(["Pas encore", "Assis", "Debout"]);
  });

  test("saisie : virgule ou point, rien d'autre", () => {
    expect([" 60,2 ", "60.2", "", "abc", "-3"].map(parseValue)).toEqual([
      60.2,
      60.2,
      null,
      null,
      null,
    ]);
  });
});

describe("chemin", () => {
  test("sans relevé : rien d'atteint, premier palier devant, à faire", () => {
    expect(repereView(pompes, [], "2026-11-02")).toMatchObject({
      reached: 0,
      next: "5 fois",
      due: true,
    });
  });

  test("un palier atteint n'est jamais repris", () => {
    const j = [at(pompes, "2026-11-02", 11), at(pompes, "2026-11-09", 4)];
    const v = repereView(pompes, j, "2026-11-09");
    expect(v).toMatchObject({ reached: 2, next: "15 fois", due: false });
    expect(v.last?.value).toBe(4);
  });

  test("au bout : plus de prochain palier", () => {
    const v = repereView(marche, [at(marche, "2026-11-02", 2)], "2026-11-03");
    expect(v.reached).toBe(2);
    expect(v.next).toBeUndefined();
  });

  test("poids : kilos en moins depuis le premier relevé, aux dixièmes", () => {
    const j = [at(pesee, "2026-11-02", 60.2), at(pesee, "2026-11-09", 59.7)];
    expect(repereView(pesee, j, "2026-11-09")).toMatchObject({
      reached: 1,
      next: "1 kg en moins",
    });
  });

  test("nouveau palier : dit une fois, pas au relevé suivant", () => {
    const j = [
      at(pompes, "2026-11-02", 4),
      at(pompes, "2026-11-09", 12),
      at(pompes, "2026-11-16", 12),
    ];
    expect(j.map((e) => newPalier(pompes, j, e.id))).toEqual([null, "10 fois", null]);
  });
});

describe("test de la semaine", () => {
  const pick = (j: JournalEntry[], today: string, all = [pompes, marche, pesee, pause]) =>
    weekTest({ bundle: { ...bundleFixture, reperes: all }, entries: j, today })?.repere.slug ??
    null;

  test("un seul, dans l'ordre des notes ; puis la pesée ; puis rien", () => {
    const j: JournalEntry[] = [];
    expect(pick(j, "2026-11-02")).toBe("pompes");
    j.push(at(pompes, "2026-11-02", 5));
    expect(pick(j, "2026-11-03")).toBe("pesee");
    j.push(at(pesee, "2026-11-03", 60));
    expect(pick(j, "2026-11-04")).toBeNull();
  });

  test("semaine suivante : celui qui attend le plus", () => {
    const j = [at(pompes, "2026-11-02", 5), at(pesee, "2026-11-03", 60)];
    expect(pick(j, "2026-11-09")).toBe("marche");
    expect(pick(j, "2026-11-10")).toBe("pesee");
  });

  test("une ancienne mesure ne compte pas : le test converti est à refaire", () => {
    const old = { ...at(marche, "2026-11-02", 1), unit: "temps", text: "25 s" } as ReleveEntry;
    expect(repereView(marche, [old], "2026-11-02").due).toBe(true);
    expect(pick([old], "2026-11-02", [marche])).toBe("marche");
  });

  test("valeur permise : une marche existante, un poids non nul", () => {
    expect(isValidValue(marche, 2)).toBe(true);
    expect(isValidValue(marche, 3)).toBe(false);
    expect(isValidValue(marche, 0)).toBe(false);
    expect(isValidValue(pesee, 0)).toBe(false);
    expect(isValidValue(pompes, 0)).toBe(true);
  });

  test("jamais un repère en pause", () => {
    expect(pick([], "2026-11-02", [pause])).toBeNull();
  });
});

describe("test de la semaine : tests du programme", () => {
  // Semaine 1 : lundi 2026-11-02 ; mercredi 11-04, vendredi 11-06.
  type PTest = { week: number; day: "lun" | "mer" | "ven"; repere: string };
  const tests: PTest[] = [
    { week: 1, day: "mer", repere: "pompes" },
    { week: 1, day: "ven", repere: "marche" },
  ];
  const bilanSeance = {
    slug: "bilan",
    title: "Bilan",
    phases: [
      {
        title: "Tout",
        steps: [
          { id: "e1", label: "Marche" },
          { id: "t1", repere: "pompes", label: "" },
        ],
      },
    ],
  };
  const bundleWith = (opts: { tests?: PTest[]; bilanOn?: "lun" | "mer"; weigh?: boolean }) =>
    ({
      ...bundleFixture,
      reperes: opts.weigh ? [pompes, marche, pesee, pause] : [pompes, marche, pause],
      seances: [...bundleFixture.seances, bilanSeance],
      programme: {
        ...bundleFixture.programme!,
        ...(opts.tests && { tests: opts.tests }),
        schedule: bundleFixture.programme!.schedule.map((w) =>
          opts.bilanOn && w.week === 1
            ? {
                ...w,
                days: { ...w.days, [opts.bilanOn]: { items: [{ seance: "bilan", main: true }] } },
              }
            : w,
        ),
      },
    }) as unknown as typeof bundleFixture;
  const pick = (opts: Parameters<typeof bundleWith>[0], j: JournalEntry[], today: string) =>
    weekTest({ bundle: bundleWith(opts), entries: j, today })?.repere.slug ?? null;

  test("avant le jour : rien ; le jour, jusqu'au dimanche : le test", () => {
    expect(pick({ tests }, [], "2026-11-03")).toBeNull();
    for (const d of ["2026-11-04", "2026-11-05", "2026-11-08"])
      expect(pick({ tests }, [], d)).toBe("pompes");
  });

  test("deux en attente : le plus ancien ; puis le suivant une fois noté", () => {
    expect(pick({ tests }, [], "2026-11-06")).toBe("pompes");
    expect(pick({ tests }, [at(pompes, "2026-11-06", 5)], "2026-11-06")).toBe("marche");
    expect(pick({ tests }, [at(pompes, "2026-11-06", 5)], "2026-11-05")).toBeNull();
  });

  test("noté un autre jour de la semaine : il ne revient pas", () => {
    expect(pick({ tests }, [at(pompes, "2026-11-03", 5)], "2026-11-04")).toBeNull();
  });

  test("relevé effacé : reproposé", () => {
    const e = at(pompes, "2026-11-04", 5) as ReleveEntry;
    const j = [markRemoved(e, "2026-11-04T11:00:00.000Z")];
    expect(pick({ tests }, j, "2026-11-05")).toBe("pompes");
  });

  test("semaine finie : disparaît ; semaine sans test : rien", () => {
    expect(pick({ tests }, [], "2026-11-09")).toBeNull();
    expect(pick({ tests }, [], "2026-11-12")).toBeNull();
  });

  test("test en pause ignoré", () => {
    const paused = [{ week: 1, day: "mer" as const, repere: "pause" }];
    expect(pick({ tests: paused }, [], "2026-11-05")).toBeNull();
  });

  test("jour de bilan : rien ; bilan décalé ailleurs : le test redevient proposé", () => {
    const t = [{ week: 1, day: "lun" as const, repere: "marche" }];
    expect(
      weekTest({
        bundle: bundleWith({ tests: t, bilanOn: "lun" }),
        entries: [],
        today: "2026-11-02",
      }),
    ).toBeUndefined();
    const moved = {
      kind: "imprevu",
      id: "i1",
      date: "2026-11-02",
      seance: "bilan",
      choice: "moved",
      to: "2026-11-04",
    } as unknown as JournalEntry;
    expect(pick({ tests: t, bilanOn: "lun" }, [moved], "2026-11-02")).toBe("marche");
    expect(pick({ tests: t, bilanOn: "lun" }, [moved], "2026-11-04")).toBeNull();
  });

  test("sans tests au programme : règle actuelle, sans les tests d'une séance de bilan", () => {
    expect(pick({}, [], "2026-11-03")).toBe("pompes");
    expect(pick({ bilanOn: "lun" }, [], "2026-11-03")).toBe("marche");
    const bundle = { ...bundleWith({ bilanOn: "lun" }), reperes: [pompes] };
    expect(weekTest({ bundle, entries: [], today: "2026-11-03" })).toBeUndefined();
  });

  test("la pesée garde sa priorité", () => {
    const j = [at(pesee, "2026-10-26", 60)];
    expect(pick({ tests, weigh: true }, j, "2026-11-02")).toBe("pesee");
    expect(pick({ weigh: true }, j, "2026-11-02")).toBe("pesee");
  });
});

describe("bundle et journal", () => {
  const files = (notes: { path: string; text: string }[]) =>
    checkStudio({ notes, images: new Set() });
  const note = {
    path: "data/reperes/pompes.md",
    text: "---\nlabel: Pompes\nkind: nombre\npaliers: [5, 10]\n---\n",
  };

  test("note lue, écrite dans le bundle, relue", () => {
    const { studio, errors } = files([note]);
    expect(errors).toEqual([]);
    const built = buildBundle(studio, "2026-11-02", "2026-11-02T08:00:00.000Z");
    const read = readBundle(zipSync(built.files));
    expect(read.ok && read.bundle.reperes).toMatchObject([{ slug: "pompes", paliers: [5, 10] }]);
  });

  test("objectifs servis : jamais dans le bundle ; gestes et décision, oui", () => {
    const extra = "decides: Plus dur ensuite.\nmovements: [pousser]\nobjectifs: [force]\n---\n";
    const { studio, errors } = files([{ ...note, text: note.text.replace(/---\n$/, extra) }]);
    expect(errors).toEqual([]);
    expect(studio.reperes?.[0]?.objectifs).toEqual(["force"]);
    const built = buildBundle(studio, "2026-11-02", "2026-11-02T08:00:00.000Z");
    const read = readBundle(zipSync(built.files));
    const r = read.ok ? read.bundle.reperes?.[0] : undefined;
    expect(r).toMatchObject({ decides: "Plus dur ensuite.", movements: ["pousser"] });
    expect(r).not.toHaveProperty("objectifs");
  });

  test("lignes : gardées dans le bundle ; sans lignes, aucune clé", () => {
    const poids = (extra: string) => ({
      path: "data/reperes/poids-demo.md",
      text: `---\nlabel: Poids demo\nkind: poids\npaliers: [1, 2]\n${extra}---\n`,
    });
    const lire = (extra: string) => {
      const { studio, errors } = files([poids(extra)]);
      expect(errors).toEqual([]);
      const built = buildBundle(studio, "2026-11-02", "2026-11-02T08:00:00.000Z");
      const read = readBundle(zipSync(built.files));
      return read.ok ? read.bundle.reperes?.[0] : undefined;
    };
    expect(
      lire("lignes:\n  - { valeur: 70, libelle: Bas }\n  - { valeur: 80, libelle: Haut }\n"),
    ).toMatchObject({
      lignes: [
        { valeur: 70, libelle: "Bas" },
        { valeur: 80, libelle: "Haut" },
      ],
    });
    expect(lire("")).not.toHaveProperty("lignes");
  });

  test("studio sans repère : bundle lisible, sans la clé", () => {
    const built = buildBundle(files([]).studio, "2026-11-02", "2026-11-02T08:00:00.000Z");
    expect(Object.keys(built.files)).not.toContain("reperes.json");
    const read = readBundle(zipSync(built.files));
    expect(read.ok && read.bundle.reperes).toBeUndefined();
  });

  test("note invalide : erreur qui nomme le fichier", () => {
    const { errors } = files([{ ...note, text: note.text.replace("[5, 10]", "[10, 5]") }]);
    expect(errors.join()).toContain("data/reperes/pompes.md");
  });

  test("note de journal : aller-retour", () => {
    const e = at(pompes, "2026-11-02", 7);
    expect(noteFileName(e)).toBe("2026-11-02-releve-2026-11-02-pompes.md");
    expect(entryToNote(e)).toContain("7 fois");
    expect(noteToEntry(entryToNote(e))).toEqual(e);
  });

  test("un relevé ne tient pas le jour", () => {
    expect(isHeldDay("2026-11-02", [at(pompes, "2026-11-02", 7)], null)).toBe(false);
  });
});

test("releveEntry garde la nature du test à la saisie", () => {
  expect(at(pompes, "2026-11-03", 8)).toMatchObject({ unit: "nombre" });
  expect(at(marche, "2026-11-03", 1)).toMatchObject({ unit: "palier" });
});

describe("partie, images et question", () => {
  const base = { label: "x", kind: "palier", paliers: ["a", "b"] };

  test("note sans les trois champs : inchangée ; avec : lue", () => {
    const old = RepereFrontmatter.parse(base);
    expect(old).not.toHaveProperty("part");
    expect(old).not.toHaveProperty("images");
    const r = RepereFrontmatter.parse({
      ...base,
      part: "force",
      images: ["a.png", null],
      question: "Où en es-tu ?",
    });
    expect(r).toMatchObject({ part: "force", images: ["a.png", null], question: "Où en es-tu ?" });
  });

  test("partie inconnue, images vides, question vide : refusées", () => {
    expect(RepereFrontmatter.safeParse({ ...base, part: "cardio" }).success).toBe(false);
    expect(RepereFrontmatter.safeParse({ ...base, images: [] }).success).toBe(false);
    expect(RepereFrontmatter.safeParse({ ...base, images: [""] }).success).toBe(false);
    expect(RepereFrontmatter.safeParse({ ...base, question: " " }).success).toBe(false);
  });

  test("question et partie par défaut", () => {
    expect(repereQuestion(marche)).toBe("marche");
    expect(repereQuestion({ ...marche, question: "Jusqu'où ?" })).toBe("Jusqu'où ?");
    expect(reperePart(marche)).toBe("mesure");
    expect(reperePart({ ...marche, part: "geste" })).toBe("geste");
  });

  test("image du palier atteint : rang à partir de 1, 0 = aucun", () => {
    const r: Repere = { ...marche, images: ["a.png", null] };
    expect([0, 1, 2, 3].map((v) => imageOf(r, v))).toEqual([null, "a.png", null, null]);
    expect(imageOf(marche, 1)).toBeNull();
  });

  test("image d'un test chiffré : palier atteint par la valeur", () => {
    const r: Repere = { ...pompes, images: ["p5.png", "p10.png", "p15.png"] };
    expect([0, 4, 5, 12, 20].map((v) => imageOf(r, v))).toEqual([
      null,
      null,
      "p5.png",
      "p10.png",
      "p15.png",
    ]);
  });

  test("ancienne mesure : quatre cas", () => {
    const rel = (r: Repere, over: object): ReleveEntry =>
      ({ ...at(r, "2026-11-02", 1), ...over }) as ReleveEntry;
    // unité présente : différente du type du test
    expect(isOldMeasure(marche, rel(marche, { unit: "temps" }))).toBe(true);
    expect(isOldMeasure(marche, rel(marche, { unit: "palier" }))).toBe(false);
    // unité absente : seulement pour un palier dont le texte n'est celui d'aucun palier
    const bare = (r: Repere, text: string) => {
      return { ...at(r, "2026-11-02", 1), unit: undefined, text } as ReleveEntry;
    };
    expect(isOldMeasure(marche, bare(marche, "45 s"))).toBe(true);
    expect(isOldMeasure(marche, bare(marche, "Assis"))).toBe(false);
    expect(isOldMeasure(pompes, bare(pompes, "45 s"))).toBe(false);
  });

  test("une ancienne mesure plus haute ne compte pas comme palier atteint", () => {
    const old = { ...at(marche, "2026-11-02", 9), unit: "temps" } as ReleveEntry;
    const j = [old, at(marche, "2026-11-09", 1)];
    const v = repereView(marche, j, "2026-11-09");
    expect(v.reached).toBe(1);
    expect(v.releves).toHaveLength(2);
    expect(newPalier(marche, j, j[1]!.id)).toBe("Assis");
    expect(repereView(marche, [old], "2026-11-09").reached).toBe(0);
  });
});

describe("saisie d'un résultat", () => {
  const now = "2026-12-10T09:00:00.000Z";
  const mk = (date: string, value: number) =>
    releveEntry({ repere: pompes, date, value, now: `${date}T10:00:00.000Z` });
  const old = mk("2026-12-05", 8);

  test("même date : une seule entrée", () => {
    const out = releveChanges({ repere: pompes, date: "2026-12-05", value: 9, editing: old, now });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: old.id, value: 9, updatedAt: now });
  });

  test("date changée : la nouvelle, puis l'ancienne effacée", () => {
    const out = releveChanges({ repere: pompes, date: "2026-12-07", value: 8, editing: old, now });
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ id: "releve-2026-12-07-pompes", value: 8 });
    expect(out[1]).toMatchObject({ id: old.id, removed: true, updatedAt: now });
  });

  test("date occupée : même id, remplacé", () => {
    const other = mk("2026-12-07", 4);
    const out = releveChanges({ repere: pompes, date: "2026-12-07", value: 8, editing: old, now });
    expect(out[0]!.id).toBe(other.id);
    expect(releveAt([old, other], "pompes", "2026-12-07")).toBe(other);
  });

  test("une nouvelle saisie sans correction n'efface rien", () => {
    const out = releveChanges({ repere: pompes, date: "2026-12-07", value: 8, now });
    expect(out).toHaveLength(1);
    expect(out[0]).not.toHaveProperty("removed");
  });

  test("effacé puis renoté le même jour : revit", () => {
    const gone = { ...old, removed: true as const };
    expect(releveAt([gone], "pompes", old.date)).toBeUndefined();
    const out = releveChanges({ repere: pompes, date: old.date, value: 6, now });
    expect(out[0]).not.toHaveProperty("removed");
    expect(out[0]!.id).toBe(old.id);
  });

  test("releveAt ne regarde que ce test", () => {
    expect(releveAt([old], "lacets", old.date)).toBeUndefined();
    expect(releveAt([old], "pompes", old.date)).toBe(old);
  });
});

describe("Mes tests par partie", () => {
  const views = (all: Repere[]) => repereViews(all, [], "2026-11-02");
  const titles = (all: Repere[]) => repereGroups(views(all)).map((g) => g.title);

  test("ordre fixe, groupe vide absent", () => {
    const force = make("f", { kind: "nombre", paliers: [1], part: "force" });
    const souple = make("s", { kind: "temps", paliers: [10], part: "souplesse" });
    const geste = make("g", { kind: "palier", paliers: ["A"], part: "geste" });
    expect(titles([souple, force])).toEqual(["Force", "Souplesse"]);
    expect(titles([souple, geste, force])).toEqual(["Force", "Gestes", "Souplesse"]);
  });

  test("sans partie : Mesures ; en pause : à part", () => {
    expect(titles([pompes, pause])).toEqual(["Mesures"]);
    expect(repereGroups(views([pompes, pause]))[0]!.views.map((v) => v.repere.slug)).toEqual([
      "pompes",
    ]);
  });
});

describe("date de chaque palier", () => {
  test("la première date où il est atteint ; jamais repris, ancienne mesure ignorée", () => {
    const j = [
      at(pompes, "2026-11-02", 6),
      at(pompes, "2026-11-09", 4),
      at(pompes, "2026-11-16", 11),
    ];
    expect(palierDates(pompes, relevesOf(j, "pompes"))).toEqual([
      "2026-11-02",
      "2026-11-16",
      undefined,
    ]);
    const old = { ...at(pompes, "2026-10-01", 15), unit: "temps" } as ReleveEntry;
    expect(palierDates(pompes, [old])).toEqual([undefined, undefined, undefined]);
  });
});

describe("départ : depart, amount, debut, mode", () => {
  const base = { label: "x", kind: "palier", paliers: ["Genoux", "Complètes", "Lestées"] };
  const demo = make("demo-version", { ...base, amount: "fois" });

  test("repère palier : champs lus ; refusés ailleurs", () => {
    expect(
      RepereFrontmatter.parse({ ...base, depart: true, amount: "fois", debut: 2 }),
    ).toMatchObject({ depart: true, amount: "fois", debut: 2 });
    expect(RepereFrontmatter.parse({ ...base, amount: "secondes" })).toMatchObject({
      amount: "secondes",
    });
    expect(
      RepereFrontmatter.safeParse({ label: "x", kind: "nombre", paliers: [5], amount: "fois" })
        .success,
    ).toBe(false);
    expect(RepereFrontmatter.safeParse({ ...base, debut: 0 }).success).toBe(false);
    expect(RepereFrontmatter.safeParse({ ...base, amount: "km" }).success).toBe(false);
    expect(RepereFrontmatter.parse(base)).not.toHaveProperty("depart");
  });

  test("relevé : mode et amount lus, mode inconnu refusé", () => {
    const e = { ...at(demo, "2026-11-02", 1), mode: "passe", amount: 15 };
    expect(Entry.parse(e)).toMatchObject({ mode: "passe", amount: 15 });
    expect(Entry.safeParse({ ...e, mode: "autre" }).success).toBe(false);
    expect(Entry.safeParse({ ...e, amount: -1 }).success).toBe(false);
  });

  test("0 accepté pour un palier seulement avec un mode", () => {
    expect(isValidValue(demo, 0)).toBe(false);
    expect(isValidValue(demo, 0, "passe")).toBe(true);
    expect(isValidValue(demo, 4, "declare")).toBe(false);
  });

  test("releveEntry : amount et mode, texte du niveau", () => {
    const e = releveEntry({
      repere: demo,
      date: "2026-11-02",
      value: 2,
      amount: 15,
      mode: "declare",
      now: "2026-11-02T10:00:00.000Z",
    });
    expect(e).toMatchObject({ text: "Complètes, 15 fois", mode: "declare", amount: 15 });
    const t = make("demo-tenue", { ...base, amount: "secondes" });
    expect(valueText(t, 1, 30)).toBe("Genoux, 30 s");
    expect(valueText(demo, 2)).toBe("Complètes");
  });

  test("0 avec un mode : texte du mode ; sans mode : inchangé", () => {
    const text = (mode: "declare" | "inconnu" | "passe") =>
      releveEntry({ repere: demo, date: "2026-11-02", value: 0, mode, now: "x" }).text;
    expect([text("declare"), text("inconnu"), text("passe")]).toEqual([
      "Jamais essayé",
      "Je ne sais pas",
      "Passé",
    ]);
    expect(at(demo, "2026-11-02", 0)).not.toHaveProperty("mode");
    expect(at(demo, "2026-11-02", 0)).toMatchObject({ text: "Pas encore" });
  });

  test("releveChanges passe amount et mode", () => {
    const [e] = releveChanges({
      repere: demo,
      date: "2026-11-02",
      value: 1,
      amount: 10,
      mode: "declare",
      now: "x",
    });
    expect(e).toMatchObject({ amount: 10, mode: "declare" });
  });
});

describe("déclaré n'est jamais acquis (lot 18)", () => {
  const declared = (repere: Repere, date: string, value: number): JournalEntry => ({
    ...releveEntry({ repere, date, value, now: `${date}T10:00:00.000Z` }),
    mode: "declare",
  });
  const decl = [declared(marche, "2026-11-02", 2)];

  test("palier : reached 0, aucune date, aucun palier neuf", () => {
    expect(repereView(marche, decl, "2026-11-03").reached).toBe(0);
    expect(palierDates(marche, relevesOf(decl, "marche"))).toEqual([undefined, undefined]);
    expect(newPalier(marche, decl, decl[0]!.id)).toBeNull();
  });

  test("un test guidé ensuite compte", () => {
    const j = [...decl, at(marche, "2026-11-09", 1)];
    expect(repereView(marche, j, "2026-11-10").reached).toBe(1);
  });
});

describe("test de la semaine et départ manquant (lot 18)", () => {
  const dep = make("dep", { kind: "nombre", paliers: [5], depart: true });
  const bundle = { ...bundleFixture, reperes: [dep, pompes] };
  const pick = (entries: JournalEntry[]) =>
    weekTest({ bundle, entries, today: "2026-11-02" })?.repere.slug ?? null;

  test("départ sans relevé : pas de test", () => {
    expect(pick([])).toBeNull();
  });

  test("départ relevé, même passé : comportement d'avant", () => {
    const passe = { ...at(dep, "2026-11-01", 0), mode: "passe" } as JournalEntry;
    expect(pick([passe])).toBe("pompes");
  });

  test("sans repère depart : inchangé", () => {
    expect(
      weekTest({
        bundle: { ...bundleFixture, reperes: [pompes] },
        entries: [],
        today: "2026-11-02",
      })?.repere.slug,
    ).toBe("pompes");
  });
});

describe("longueur : centimètres, sans paliers", () => {
  const taille = make("taille", {
    kind: "longueur",
    every: 4,
    lignes: [{ valeur: 100, libelle: "repère 100" }],
  });

  test("sans paliers, lignes permises", () => {
    const base = { label: "x", kind: "longueur" };
    expect(taille.paliers).toEqual([]);
    expect(RepereFrontmatter.safeParse(base).success).toBe(true);
    expect(RepereFrontmatter.safeParse({ ...base, paliers: [90] }).success).toBe(false);
    expect(RepereFrontmatter.safeParse({ ...base, lignes: [] }).success).toBe(false);
  });

  test("texte et valeurs acceptées", () => {
    expect(valueText(taille, 90.5)).toBe("90,5 cm");
    expect(isValidValue(taille, 90.5)).toBe(true);
    expect(isValidValue(taille, 0)).toBe(false);
  });

  test("jamais de palier atteint ni suivant", () => {
    const j = [at(taille, "2026-11-02", 91), at(taille, "2026-11-30", 90)];
    const v = repereView(taille, j, "2026-12-01");
    expect(v.reached).toBe(0);
    expect(v.next).toBeUndefined();
    expect(v.due).toBe(false);
    expect(newPalier(taille, j, j[1]!.id)).toBeNull();
  });

  test("semaine : test, puis pesée, puis tour de taille", () => {
    const day = "2026-11-02";
    const pick = (j: JournalEntry[]) =>
      weekTest({
        bundle: { ...bundleFixture, reperes: [taille, pompes, pesee] },
        entries: j,
        today: day,
      })?.repere.slug ?? null;
    const p = at(pompes, day, 6);
    const w = at(pesee, day, 60);
    expect(pick([])).toBe("pompes");
    expect(pick([at(taille, day, 91)])).toBe("pompes"); // ne compte pas comme le test de la semaine
    expect(pick([p])).toBe("pesee");
    expect(pick([p, w])).toBe("taille");
    expect(pick([p, w, at(taille, day, 91)])).toBeNull();
  });

  test("avec les tests du programme : après la pesée", () => {
    const day = "2026-11-03";
    const pick = (j: JournalEntry[]) =>
      weekTest({
        bundle: {
          ...bundleFixture,
          reperes: [taille, pompes, pesee],
          programme: { ...bundleFixture.programme!, tests: [] },
        },
        entries: j,
        today: day,
      })?.repere.slug ?? null;
    expect(pick([])).toBe("pesee");
    expect(pick([at(pesee, day, 60)])).toBe("taille");
  });
});
