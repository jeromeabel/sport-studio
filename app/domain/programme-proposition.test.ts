import { describe, expect, it } from "vitest";
import type { Objectif } from "./profil.ts";
import {
  applySuite,
  crossCheckProgrammes,
  pendingSeances,
  proposedProgramme,
  startedWeeks,
} from "./programme-proposition.ts";
import type { ProgrammeProposition, PropositionNote, SeanceProposition } from "./proposition.ts";
import type {
  Block,
  Exercise,
  ProgrammeFrontmatter,
  Programme,
  Seance,
  SeanceFrontmatter,
} from "./schema.ts";
import type { Studio } from "./studio.ts";

const exo = (slug: string, type: Exercise["type"], zones: string[] = []): Exercise => ({
  slug,
  name: slug,
  type,
  zones,
  equipment: [],
  postures: [{ image: `${slug}.png`, label: slug }],
  private: false,
  cues: [],
  notes: "",
});

const seanceFm = (title: string, phases: SeanceFrontmatter["phases"]): SeanceFrontmatter => ({
  title,
  phases,
});

const mobiliteA: Seance = {
  ...seanceFm("Mobilité A", [
    { title: "Corps", steps: [{ id: "chat-1", slug: "chat-vache", label: "Chat-vache" }] },
  ]),
  slug: "mobilite-a",
  notes: "",
};

const block = (days: Block["days"], weeks = 1, changes: Block["changes"] = []): Block => ({
  weeks,
  days,
  changes,
});
const day = (...items: string[]) => ({
  items: items.map((x, i) =>
    x === "velo"
      ? { activity: "velo" as const, label: "Vélo", ...(i === 0 ? { main: true } : {}) }
      : { seance: x, ...(i === 0 ? { main: true } : {}) },
  ),
});

const programme = (over: Partial<Programme> = {}): Programme => ({
  slug: "automne",
  notes: "",
  name: "Automne",
  start: "2026-11-02",
  weeks: 8,
  goal: "Régularité",
  rules: [],
  blocks: [
    block({ lun: day("mobilite-a") }, 4),
    block({ lun: day("mobilite-a") }, 4, [
      { seance: "mobilite-a", step: "chat-1", dose: { reps: 10 } },
    ]),
  ],
  ...over,
});

const studio = (over: Partial<Studio> = {}): Studio => ({
  exercises: [exo("chat-vache", "mobilite"), exo("squat", "renfo", ["cuisses"])],
  seances: [mobiliteA],
  programmes: [programme()],
  conseils: [],
  ...over,
});

const objectifs: Objectif[] = [
  { id: "souplesse-hanches", texte: "Souplesse des hanches", rang: "prioritaire" },
  { id: "entretien-cardio", texte: "Entretien cardio", rang: "general" },
];

const repartition = [
  { objectif: "souplesse-hanches", ou: ["mobilite-a"] },
  { objectif: "entretien-cardio", ou: ["velo"] },
];

const complet = (over: Partial<ProgrammeFrontmatter> = {}): ProgrammeFrontmatter => ({
  name: "Hiver",
  start: "2026-12-07",
  weeks: 2,
  goal: "Souplesse",
  rules: [],
  blocks: [block({ lun: day("mobilite-a"), mer: day("velo") }, 2)],
  ...over,
});

const progProp = (over: Partial<ProgrammeProposition> = {}): ProgrammeProposition => ({
  kind: "programme",
  date: "2026-12-03",
  status: "open",
  summary: "Programme d'hiver",
  programme: "hiver",
  complet: complet(),
  seances: [],
  repartition,
  sources: [],
  ...over,
});

const seanceProp = (
  slug: string,
  seance: SeanceFrontmatter,
  status: "open" | "done" = "open",
): SeanceProposition => ({
  kind: "seance",
  date: "2026-12-03",
  status,
  summary: "Séance proposée",
  slug,
  seance,
  sources: [],
});

const note = (slug: string, proposition: PropositionNote["proposition"]): PropositionNote => ({
  path: `data/propositions/${slug}.md`,
  slug,
  text: "",
  body: "",
  proposition,
  errors: [],
  blocking: [],
});

const TODAY = "2026-12-03";

describe("startedWeeks", () => {
  const p = { start: "2026-11-02", weeks: 8 };
  it("avant le début : 0", () => expect(startedWeeks(p, "2026-11-01")).toBe(0));
  it("lundi de la semaine 1 : 1", () => expect(startedWeeks(p, "2026-11-02")).toBe(1));
  it("mercredi de la semaine 3 : 3", () => expect(startedWeeks(p, "2026-11-18")).toBe(3));
  it("après la fin : weeks", () => expect(startedWeeks(p, "2027-03-01")).toBe(8));
});

describe("applySuite", () => {
  const next = [block({ lun: day("mobilite-a") }, 2)];

  it("semaine 3 : bloc 1 coupé à 3 semaines", () => {
    const r = applySuite(programme(), next, "2026-11-18");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.programme.blocks.map((b) => b.weeks)).toEqual([3, 2]);
    expect(r.kept).toBe(1);
    expect(r.fromWeek).toBe(4);
    expect(r.programme.weeks).toBe(5);
  });

  it("semaine 4 (fin du bloc 1) : bloc 1 entier", () => {
    const r = applySuite(programme(), next, "2026-11-26");
    expect(r).toMatchObject({ ok: true, kept: 1, fromWeek: 5 });
    if (r.ok) expect(r.programme.blocks.map((b) => b.weeks)).toEqual([4, 2]);
  });

  it("voulu : ceux des semaines remplacées partent", () => {
    const p = programme({ voulu: ["hausse:marche:mar:s2", "hausse:marche:mar:s4"] });
    const r = applySuite(p, next, "2026-11-18");
    expect(r.ok && r.programme.voulu).toEqual(["hausse:marche:mar:s2"]);
  });

  it("cles : absent garde ceux du programme, fourni les remplace", () => {
    const p = programme({ cles: ["a-demo", "b-demo"] });
    const kept = applySuite(p, next, "2026-11-18");
    expect(kept.ok && kept.programme.cles).toEqual(["a-demo", "b-demo"]);
    const replaced = applySuite(p, next, "2026-11-18", [], ["c-demo", "d-demo"]);
    expect(replaced.ok && replaced.programme.cles).toEqual(["c-demo", "d-demo"]);
    const none = applySuite(programme(), next, "2026-11-18");
    expect(none.ok && none.programme).not.toHaveProperty("cles");
  });

  it("pas commencé : seuls les nouveaux blocs", () => {
    const r = applySuite(programme(), next, "2026-10-30");
    expect(r).toMatchObject({ ok: true, kept: 0, fromWeek: 1 });
    if (r.ok) {
      expect(r.programme.blocks).toEqual(next);
      expect(r.programme.weeks).toBe(2);
    }
  });

  it("pas commencé + changes en tête : refusé", () => {
    const withChanges = [
      block({ lun: day("mobilite-a") }, 2, [
        { seance: "mobilite-a", step: "chat-1", dose: { reps: 8 } },
      ]),
    ];
    expect(applySuite(programme(), withChanges, "2026-10-30")).toEqual({
      ok: false,
      reason: "programme pas commencé : le premier bloc ne peut pas avoir de changes",
    });
  });

  describe("tests prévus", () => {
    const t = (week: number, repere = "a") => ({ week, day: "mer" as const, repere });
    const withTests = (...tests: ReturnType<typeof t>[]) => programme({ tests });

    it("semaines commencées : tests gardés ; remplacées : ceux de la suite", () => {
      const r = applySuite(withTests(t(1, "a"), t(6, "old")), next, "2026-11-18", [t(5, "b")]);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.programme.tests).toEqual([t(1, "a"), t(5, "b")]);
    });
    it("suite sans tests : ceux des semaines remplacées partent", () => {
      const r = applySuite(withTests(t(1, "a"), t(6, "old")), next, "2026-11-18");
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.programme.tests).toEqual([t(1, "a")]);
    });
    it("plus aucun test : le champ est absent", () => {
      const r = applySuite(withTests(t(6, "old")), next, "2026-11-18");
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.programme).not.toHaveProperty("tests");
    });
    it("test de la suite sur une semaine commencée : erreur", () => {
      const r = applySuite(programme(), next, "2026-11-18", [t(2)]);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toContain("semaine 2");
    });
    it("test de la suite après la fin : erreur", () => {
      const r = applySuite(programme(), next, "2026-11-18", [t(6)]);
      expect(r.ok).toBe(false);
    });
  });

  it("fini : tous les blocs gardés + nouveaux", () => {
    const r = applySuite(programme(), next, "2027-03-01");
    expect(r).toMatchObject({ ok: true, kept: 2, fromWeek: 9 });
    if (r.ok) {
      expect(r.programme.blocks.map((b) => b.weeks)).toEqual([4, 4, 2]);
      expect(r.programme.weeks).toBe(10);
    }
  });
});

describe("proposedProgramme", () => {
  it("complet : le programme proposé", () => {
    expect(proposedProgramme(progProp(), studio(), TODAY)).toEqual({
      ok: true,
      programme: complet(),
      kept: 0,
      fromWeek: 1,
    });
  });

  it("suite : programme visé introuvable", () => {
    const p = progProp({
      programme: "inconnu",
      complet: undefined,
      suite: { blocks: [block({ lun: day("mobilite-a") })] },
    });
    expect(proposedProgramme(p, studio(), TODAY)).toEqual({
      ok: false,
      reason: "programme « inconnu » introuvable",
    });
  });
});

describe("pendingSeances", () => {
  const fm = seanceFm("Souplesse", [{ title: "Corps", steps: [] }]);

  it("ouverte → a-relire ; done sans séance → refusee-ou-renommee ; acceptée → absente ; inconnue → introuvable", () => {
    const notes = [
      note("prop-ouverte", seanceProp("souplesse-hanches", fm)),
      note("prop-refusee", seanceProp("souplesse-dos", fm, "done")),
      note("prop-acceptee", seanceProp("mobilite-a", fm, "done")),
    ];
    const p = progProp({
      seances: ["prop-ouverte", "prop-refusee", "prop-acceptee", "prop-inconnue"],
    });
    expect(pendingSeances(p, notes, studio())).toEqual([
      {
        proposition: "prop-ouverte",
        slug: "souplesse-hanches",
        title: "Souplesse",
        state: "a-relire",
      },
      {
        proposition: "prop-refusee",
        slug: "souplesse-dos",
        title: "Souplesse",
        state: "refusee-ou-renommee",
      },
      { proposition: "prop-inconnue", slug: null, title: null, state: "introuvable" },
    ]);
  });
});

describe("crossCheckProgrammes", () => {
  const PATH = "data/propositions/hiver.md";
  const check = (
    p: ProgrammeProposition,
    others: PropositionNote[] = [],
    obj: Objectif[] | null | "invalides" = objectifs,
    st: Studio = studio(),
  ) => {
    const out = crossCheckProgrammes([note("hiver", p), ...others], st, obj, TODAY);
    return out[0]!;
  };
  const errorsOf = (...args: Parameters<typeof check>) =>
    check(...args).errors.map((e) => e.replace(`${PATH} : `, ""));

  it("proposition conforme : aucune erreur", () => {
    expect(check(progProp()).errors).toEqual([]);
  });

  it("tests du programme : inconnu ou en pause, complet comme suite", () => {
    const t = (repere: string) => [{ week: 1, day: "lun" as const, repere }];
    const reperes = [
      { slug: "planche", label: "P", kind: "nombre", paliers: [10] },
      { slug: "pause", label: "Q", kind: "nombre", paliers: [10], status: "paused" },
    ] as unknown as Studio["reperes"];
    const st = studio({ reperes });
    expect(
      errorsOf(progProp({ complet: complet({ tests: t("planche") }) }), [], objectifs, st),
    ).toEqual([]);
    expect(
      errorsOf(progProp({ complet: complet({ tests: t("nope") }) }), [], objectifs, st),
    ).toEqual(["tests.0 (semaine 1) : test « nope » introuvable"]);
    const suite = progProp({
      complet: undefined,
      programme: "automne",
      suite: {
        blocks: [block({ lun: day("mobilite-a") }, 2)],
        tests: [{ week: 9, day: "lun", repere: "pause" }],
      },
    });
    expect(errorsOf(suite, [], objectifs, st)).toContain(
      "tests.0 (semaine 9) : test « pause » en pause",
    );
  });

  it("suite : plus de deux tests par semaine ou deux le même jour, comme à l'acceptation", () => {
    const reperes = [
      { slug: "planche", label: "P", kind: "nombre", paliers: [10] },
    ] as unknown as Studio["reperes"];
    const st = studio({ reperes });
    const suite = (tests: { week: number; day: "lun" | "mar" | "mer"; repere: string }[]) =>
      progProp({
        complet: undefined,
        programme: "automne",
        suite: { blocks: [block({ lun: day("mobilite-a") }, 2)], tests },
      });
    const t = (day: "lun" | "mar" | "mer") => ({ week: 6, day, repere: "planche" });
    expect(errorsOf(suite([t("lun"), t("mar"), t("mer")]), [], objectifs, st).join("\n")).toContain(
      "au plus deux tests par semaine (semaine 6)",
    );
    expect(errorsOf(suite([t("lun"), t("lun")]), [], objectifs, st).join("\n")).toContain(
      "un seul test par jour (semaine 6, lun)",
    );
    expect(errorsOf(suite([t("lun"), t("mar")]), [], objectifs, st).join("\n")).not.toContain(
      "au plus deux",
    );
  });

  it("tests clés en double, suite comme complet", () => {
    const reperes = [
      { slug: "a-demo", label: "A", kind: "nombre", paliers: [10] },
      { slug: "b-demo", label: "B", kind: "nombre", paliers: [10] },
    ] as unknown as Studio["reperes"];
    const st = studio({ reperes });
    const cles = ["a-demo", "a-demo", "b-demo"];
    const suite = progProp({
      complet: undefined,
      programme: "automne",
      suite: { blocks: [block({ lun: day("mobilite-a") }, 2)], cles },
    });
    expect(errorsOf(suite, [], objectifs, st)).toContain("cles.1 : test « a-demo » en double");
    expect(errorsOf(progProp({ complet: complet({ cles }) }), [], objectifs, st)).toContain(
      "cles.1 : test « a-demo » en double",
    );
  });

  it("erreurs préfixées ; la répartition est dite sans bloquer", () => {
    const n = check(progProp(), [], null);
    expect(n.errors).toEqual([
      `${PATH} : objectifs absents : écrire data/profil/objectifs.md d'abord`,
    ]);
    expect(n.blocking).toEqual([]);
  });

  it("objectif absent et inconnu", () => {
    const p = progProp({
      repartition: [
        { objectif: "souplesse-hanches", ou: ["mobilite-a"] },
        { objectif: "autre", ou: ["velo"] },
      ],
    });
    expect(errorsOf(p)).toEqual([
      "répartition : objectif « entretien-cardio » absent",
      "répartition : objectif « autre » inconnu",
    ]);
  });

  it("élément absent de la semaine type", () => {
    const p = progProp({
      repartition: [
        { objectif: "souplesse-hanches", ou: ["mobilite-a", "marche"] },
        { objectif: "entretien-cardio", ou: ["velo"] },
      ],
    });
    expect(errorsOf(p)).toEqual(["répartition : « marche » absent de la semaine type"]);
  });

  it("objectif non travaillé au bloc 2", () => {
    const p = progProp({
      complet: complet({
        weeks: 3,
        blocks: [
          block({ lun: day("mobilite-a"), mer: day("velo") }, 2),
          block({ lun: day("mobilite-a") }, 1),
        ],
      }),
    });
    expect(errorsOf(p)).toEqual(["bloc 2 : objectif « entretien-cardio » non travaillé"]);
  });

  it("séances citées : introuvable ou pas une séance", () => {
    const point = note("un-point", {
      kind: "point",
      date: TODAY,
      status: "open",
      summary: "",
      programme: "automne",
      since: TODAY,
      items: [{ id: "a", seance: "mobilite-a", step: "chat-1", action: "hold", why: "", refs: [] }],
    });
    expect(errorsOf(progProp({ seances: ["absente", "un-point"] }), [point])).toEqual([
      "séance citée « absente » : proposition introuvable",
      "séance citée « un-point » : pas une proposition de séance",
    ]);
  });

  it("séance de jour introuvable", () => {
    const p = progProp({
      complet: complet({ blocks: [block({ lun: day("mobilite-a"), mer: day("velo", "x") }, 2)] }),
    });
    expect(errorsOf(p)).toEqual(["jour mercredi du bloc 1 : séance « x » introuvable"]);
  });

  it("change visant une étape absente", () => {
    const p = progProp({
      complet: undefined,
      programme: "automne",
      suite: {
        blocks: [
          block({ lun: day("mobilite-a"), mer: day("velo") }, 2, [
            { seance: "mobilite-a", step: "absente", dose: { reps: 8 } },
          ]),
        ],
      },
    });
    expect(errorsOf(p)).toEqual(["bloc 1 : étape mobilite-a/absente introuvable"]);
  });

  it("complet : slug existant et début passé", () => {
    const p = progProp({ programme: "automne", complet: complet({ start: "2026-11-30" }) });
    expect(errorsOf(p)).toEqual([
      "programme « automne » existe déjà",
      "début passé (2026-11-30) : choisir un lundi à venir",
    ]);
  });

  it("suite : programme visé introuvable, puis refus d'applySuite", () => {
    const blocks = [
      block({ lun: day("mobilite-a"), mer: day("velo") }, 1, [
        { seance: "mobilite-a", step: "chat-1", dose: { reps: 8 } },
      ]),
    ];
    const absent = progProp({ programme: "inconnu", complet: undefined, suite: { blocks } });
    expect(errorsOf(absent)).toEqual(["programme « inconnu » introuvable"]);
    const futur = studio({ programmes: [programme({ start: "2027-01-04" })] });
    const pasCommence = progProp({ programme: "automne", complet: undefined, suite: { blocks } });
    expect(errorsOf(pasCommence, [], objectifs, futur)).toEqual([
      "programme pas commencé : le premier bloc ne peut pas avoir de changes",
    ]);
  });

  it("séance citée : deux jours de suite jambes dures", () => {
    const jambes = note(
      "prop-jambes",
      seanceProp(
        "jambes",
        seanceFm("Jambes", [
          { title: "Corps", steps: [{ id: "squat-1", slug: "squat", label: "Squat" }] },
        ]),
      ),
    );
    const p = progProp({
      seances: ["prop-jambes"],
      complet: complet({
        blocks: [
          block({ lun: day("jambes"), mar: day("jambes"), mer: day("velo", "mobilite-a") }, 2),
        ],
      }),
    });
    expect(errorsOf(p, [jambes])).toEqual([
      "Lundi et mardi : deux charges dures jambes d'affilée ; viser 48 h entre les deux.",
    ]);
  });

  it("séance citée : retour au calme avant l'échauffement", () => {
    const desordre = note(
      "prop-desordre",
      seanceProp(
        "souplesse-hanches",
        seanceFm("Souplesse", [
          { title: "Retour au calme", steps: [] },
          { title: "Échauffement", steps: [] },
        ]),
      ),
    );
    const p = progProp({
      seances: ["prop-desordre"],
      complet: complet({
        blocks: [block({ lun: day("mobilite-a", "souplesse-hanches"), mer: day("velo") }, 2)],
      }),
    });
    expect(errorsOf(p, [desordre])).toEqual([
      "Phase « Échauffement » : ordre habituel échauffement → corps → retour au calme.",
    ]);
  });

  it("objectifs invalides : pas « absents »", () => {
    expect(errorsOf(progProp(), [], "invalides")).toEqual([
      "objectifs invalides : corriger data/profil/objectifs.md",
    ]);
  });

  it("change sur une étape en pause ou en prudence : voir avec le soignant", () => {
    const statut: Seance = {
      ...seanceFm("Mobilité A", [
        {
          title: "Corps",
          steps: [
            { id: "chat01", slug: "chat-vache", label: "Chat-vache", status: "paused" },
            { id: "chat02", slug: "chat-vache", label: "Chat-vache", status: "caution" },
          ],
        },
      ]),
      slug: "mobilite-a",
      notes: "",
    };
    const p = progProp({
      complet: undefined,
      programme: "automne",
      suite: {
        blocks: [
          block({ lun: day("mobilite-a"), mer: day("velo") }, 2, [
            { seance: "mobilite-a", step: "chat01", dose: { reps: 8 } },
            { seance: "mobilite-a", step: "chat02", dose: { reps: 8 } },
          ]),
        ],
      },
    });
    expect(errorsOf(p, [], objectifs, studio({ seances: [statut] }))).toEqual([
      "bloc 1 : étape mobilite-a/chat01 en pause — seule action permise : voir avec le soignant",
      "bloc 1 : étape mobilite-a/chat02 en prudence — seule action permise : voir avec le soignant",
    ]);
  });

  it("séance citée déjà au studio : plus contrôlée", () => {
    const desordre = note(
      "prop-desordre",
      seanceProp(
        "mobilite-a",
        seanceFm("Mobilité A", [
          { title: "Retour au calme", steps: [] },
          { title: "Échauffement", steps: [] },
        ]),
        "done",
      ),
    );
    expect(errorsOf(progProp({ seances: ["prop-desordre"] }), [desordre])).toEqual([]);
  });

  it("proposition done : pas recontrôlée ; autres sortes inchangées", () => {
    const done = progProp({ status: "done", complet: complet({ start: "2020-01-06" }) });
    const other = note("prop-ouverte", seanceProp("souplesse-hanches", mobiliteA));
    const notes = [note("hiver", done), other];
    expect(crossCheckProgrammes(notes, studio(), null, TODAY)).toEqual(notes);
  });
});
