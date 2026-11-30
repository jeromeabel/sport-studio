import { describe, expect, test } from "vitest";
import type { Bundle } from "./bundle.ts";
import {
  buildImprevuEntry,
  canUndoImprevu,
  HEALTH_LINE,
  imprevuFor,
  imprevuLine,
  imprevuOptions,
  imprevuOutcome,
  isHardLegSeance,
  type ImprevuOption,
} from "./imprevu.ts";
import { ImprevuEntry, imprevuId, type JournalEntry } from "./journal.ts";
import type { Day, DayPlan } from "./schema.ts";
import { bundleFixture, programmeFixture } from "../test/fixtures/bundle.ts";

type Exo = Bundle["exos"][number];
const exo = (slug: string, type: Exo["type"], zones: string[]): Exo => ({
  slug,
  name: slug,
  type,
  zones,
  equipment: [],
  cues: [],
  postures: [],
});

const seance = (slug: string, title: string, exoSlug: string, extra: object = {}) => ({
  slug,
  title,
  ...extra,
  phases: [{ title: "Corps", steps: [{ id: "a", slug: exoSlug, label: title }] }],
});

/** Programme inventé, 4 semaines depuis le lundi 2026-11-02 ; même plan chaque semaine. */
const withDays = (days: Partial<Record<Day, DayPlan>>): Bundle => ({
  ...bundleFixture,
  exos: [
    ...bundleFixture.exos,
    exo("squat", "renfo", ["Cuisses"]),
    exo("pont", "renfo", ["fessiers"]),
    exo("bras", "renfo", ["haut du corps"]),
    exo("ouverture", "mobilite", ["hanches"]),
  ],
  seances: [
    ...bundleFixture.seances,
    seance("jambes", "Jambes", "squat"),
    seance("jambes2", "Jambes bis", "pont"),
    seance("haut", "Haut du corps", "bras"),
    seance("mobi", "Mobilité", "ouverture", { light: true }),
    seance("douce", "Douce", "ouverture", { light: true }),
    seance("courte", "Courte", "ouverture", { light: true }),
    seance("calme", "Calme", "ouverture", { light: true }),
  ],
  programme: {
    ...programmeFixture,
    schedule: programmeFixture.schedule.map((w) => ({ ...w, days })),
  },
});

const main = (s: string): DayPlan => ({ items: [{ seance: s, main: true }] });
const marche: DayPlan = { items: [{ activity: "marche", label: "Marche" }] };

/** Lundi jambes, mercredi jambes, jeudi marche, samedi haut du corps. */
const bundle = withDays({
  lun: main("jambes"),
  mer: main("jambes2"),
  jeu: marche,
  sam: main("haut"),
});

const LUN = "2026-11-23";
const base = {
  bundle,
  date: LUN,
  today: LUN,
  seance: "jambes",
  reason: "time" as const,
  inProgramme: true,
  entries: [] as JournalEntry[],
  painOver3: false,
};

const movedTo = (opts: ImprevuOption[]) =>
  opts.flatMap((o) => (o.choice === "moved" ? [o.to] : []));

const imprevu = (over: Partial<ImprevuEntry> & Pick<ImprevuEntry, "date" | "seance">) =>
  ({
    kind: "imprevu",
    id: imprevuId(over.date, over.seance),
    reason: "time",
    choice: "dropped",
    ...over,
  }) as ImprevuEntry;

const done = (date: string, s: string): JournalEntry => ({
  kind: "seance",
  id: `s-${date}-${s}`,
  date,
  startedAt: `${date}T08:00:00`,
  seance: s,
  durationSec: 600,
  pain: 0,
  note: "",
  steps: [],
});

describe("isHardLegSeance", () => {
  test("renfo sur une zone jambes (normalisée) : charge dure", () => {
    expect(isHardLegSeance(bundle, "jambes", "lun")).toBe(true);
    expect(isHardLegSeance(bundle, "jambes2", "lun")).toBe(true);
  });
  test("renfo haut du corps, mobilité, séance inconnue : non", () => {
    expect(isHardLegSeance(bundle, "haut", "lun")).toBe(false);
    expect(isHardLegSeance(bundle, "mobi", "lun")).toBe(false);
    expect(isHardLegSeance(bundle, "absente", "lun")).toBe(false);
  });
  test("étape en pause ou filtrée par jour : ignorée", () => {
    const b: Bundle = {
      ...bundle,
      seances: [
        {
          slug: "x",
          title: "X",
          phases: [
            {
              title: "Corps",
              steps: [
                { id: "p", slug: "squat", label: "S", status: "paused" },
                { id: "d", slug: "squat", label: "S", days: ["mar"] },
              ],
            },
          ],
        },
      ],
    };
    expect(isHardLegSeance(b, "x", "lun")).toBe(false);
    expect(isHardLegSeance(b, "x", "mar")).toBe(true);
  });
});

describe("imprevuOptions : décaler", () => {
  test("jambes lundi, jambes mercredi : mardi et jeudi refusés, vendredi accepté", () => {
    // mer et sam ont une séance ; dim touche le lundi suivant (jambes, semaine bornée).
    expect(movedTo(imprevuOptions(base))).toEqual(["2026-11-27"]);
  });

  test("libellé « Décaler à vendredi »", () => {
    expect(imprevuOptions(base)[0]).toEqual({
      choice: "moved",
      to: "2026-11-27",
      label: "Décaler à vendredi",
    });
  });

  test("séance non jambes : tous les jours libres après aujourd'hui, activité seule comprise", () => {
    const b = withDays({ lun: main("haut"), mer: main("jambes2"), jeu: marche, sam: main("haut") });
    expect(movedTo(imprevuOptions({ ...base, bundle: b, seance: "haut" }))).toEqual([
      "2026-11-24",
      "2026-11-26",
      "2026-11-27",
      "2026-11-29",
    ]);
  });

  test("jamais aujourd'hui ni avant", () => {
    const b = withDays({ mer: main("haut") });
    const opts = imprevuOptions({
      ...base,
      bundle: b,
      date: "2026-11-25",
      today: "2026-11-25",
      seance: "haut",
    });
    expect(movedTo(opts)).toEqual(["2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"]);
  });

  test("dimanche : aucun décalage", () => {
    const b = withDays({ dim: main("haut") });
    const opts = imprevuOptions({
      ...base,
      bundle: b,
      date: "2026-11-29",
      today: "2026-11-29",
      seance: "haut",
    });
    expect(movedTo(opts)).toEqual([]);
  });

  test("un jour qui reçoit déjà une séance décalée n'est pas une cible", () => {
    const b = withDays({ lun: main("haut") });
    const entries = [
      imprevu({ date: "2026-11-23", seance: "mobi", choice: "moved", to: "2026-11-25" }),
    ];
    expect(movedTo(imprevuOptions({ ...base, bundle: b, seance: "haut", entries }))).not.toContain(
      "2026-11-25",
    );
  });

  test("refaire le choix : l'imprévu en cours de la séance ne bloque pas sa propre cible", () => {
    const b = withDays({ lun: main("haut") });
    const entries = [imprevu({ date: LUN, seance: "haut", choice: "moved", to: "2026-11-25" })];
    expect(movedTo(imprevuOptions({ ...base, bundle: b, seance: "haut", entries }))).toContain(
      "2026-11-25",
    );
  });

  test("le jour d'origine ne compte plus comme charge dure (la séance en part)", () => {
    const b = withDays({ lun: main("jambes") });
    expect(movedTo(imprevuOptions({ ...base, bundle: b }))).toContain("2026-11-24");
  });

  test("charge dure faite au journal la veille : lendemain refusé", () => {
    const b = withDays({ lun: main("jambes") });
    const entries = [done(LUN, "jambes2")];
    expect(movedTo(imprevuOptions({ ...base, bundle: b, entries }))).not.toContain("2026-11-24");
  });

  test("séance jambes décalée vers un voisin : refusé", () => {
    const b = withDays({ lun: main("jambes"), mar: main("jambes2") });
    // mardi jambes2 décalé à jeudi : mercredi et vendredi deviennent voisins d'une charge dure ;
    // mardi garde sa séance au programme (jamais une cible), jeudi reçoit la décalée.
    const entries = [
      imprevu({ date: "2026-11-24", seance: "jambes2", choice: "moved", to: "2026-11-26" }),
    ];
    const opts = imprevuOptions({ ...base, bundle: b, entries });
    expect(movedTo(opts)).toEqual(["2026-11-28"]);
  });

  test("hors programme ou sans programme : aucun décalage", () => {
    expect(movedTo(imprevuOptions({ ...base, inProgramme: false }))).toEqual([]);
    expect(movedTo(imprevuOptions({ ...base, bundle: { ...bundle, programme: null } }))).toEqual(
      [],
    );
  });
});

describe("imprevuOptions : séance légère, repos, laisser tomber", () => {
  test("au plus 3 séances légères, jamais la séance elle-même, puis « Laisser tomber »", () => {
    const opts = imprevuOptions({ ...base, seance: "mobi" }).filter((o) => o.choice !== "moved");
    expect(opts).toEqual([
      { choice: "replaced", replacement: "douce", label: "Séance légère : Douce" },
      { choice: "replaced", replacement: "courte", label: "Séance légère : Courte" },
      { choice: "replaced", replacement: "calme", label: "Séance légère : Calme" },
      { choice: "dropped", label: "Laisser tomber" },
    ]);
  });

  test("séance légère sans étape ce jour-là (jours, pause) : jamais proposée", () => {
    const b: Bundle = {
      ...bundle,
      seances: bundle.seances.map((s) =>
        s.slug === "douce"
          ? {
              ...s,
              phases: [
                { title: "Corps", steps: [{ ...s.phases[0]!.steps[0]!, days: ["mar"] as Day[] }] },
              ],
            }
          : s.slug === "courte"
            ? {
                ...s,
                phases: [
                  {
                    title: "Corps",
                    steps: [{ ...s.phases[0]!.steps[0]!, status: "paused" as const }],
                  },
                ],
              }
            : s,
      ),
    };
    const light = imprevuOptions({ ...base, bundle: b }).filter((o) => o.choice === "replaced");
    expect(light.map((o) => o.replacement)).toEqual(["mobi", "calme"]);
  });

  test("ordre : décaler, séance légère, laisser tomber", () => {
    expect(imprevuOptions(base).map((o) => o.choice)).toEqual([
      "moved",
      "replaced",
      "replaced",
      "replaced",
      "dropped",
    ]);
  });

  test("raison santé : aucune séance légère, « Repos » en dernier", () => {
    const opts = imprevuOptions({ ...base, reason: "health" });
    expect(opts.map((o) => o.choice)).toEqual(["moved", "rest"]);
    expect(opts.at(-1)).toEqual({ choice: "rest", label: "Repos" });
  });

  test("étape passée avec douleur > 3 : aucune séance légère", () => {
    const opts = imprevuOptions({ ...base, painOver3: true });
    expect(opts.map((o) => o.choice)).toEqual(["moved", "dropped"]);
  });

  test("hors programme : seulement « Laisser tomber », ou « Repos » pour la santé", () => {
    const out = { ...base, inProgramme: false };
    expect(imprevuOptions({ ...out, reason: "fatigue" })).toEqual([
      { choice: "dropped", label: "Laisser tomber" },
    ]);
    expect(imprevuOptions({ ...out, reason: "health" })).toEqual([
      { choice: "rest", label: "Repos" },
    ]);
  });

  test("jour passé (clé manquée) : décaler après aujourd'hui, jamais de séance légère", () => {
    // Clé de lundi manquée, notée mercredi : la séance légère serait faite mercredi, pas lundi.
    const opts = imprevuOptions({ ...base, today: "2026-11-25" });
    expect(opts.map((o) => o.choice)).not.toContain("replaced");
    expect(opts.at(-1)).toEqual({ choice: "dropped", label: "Laisser tomber" });
    expect(movedTo(opts).every((d) => d > "2026-11-25")).toBe(true);
  });

  test("ligne santé fixe", () => {
    expect(HEALTH_LINE).toBe("En cas de doute, voir avec le soignant.");
  });
});

describe("imprevuOutcome", () => {
  const titleOf = (s: string) => (s === "douce" ? "Douce" : s);
  test("une issue par choix", () => {
    const e = { date: LUN, seance: "jambes" };
    expect(imprevuOutcome(imprevu({ ...e, choice: "moved", to: "2026-11-26" }), titleOf)).toBe(
      "Décalée à jeudi",
    );
    expect(
      imprevuOutcome(imprevu({ ...e, choice: "replaced", replacement: "douce" }), titleOf),
    ).toBe("Remplacée par Douce");
    expect(imprevuOutcome(imprevu({ ...e, choice: "rest", reason: "health" }), titleOf)).toBe(
      "Repos noté",
    );
    expect(imprevuOutcome(imprevu({ ...e, choice: "dropped" }), titleOf)).toBe("Laissée");
  });
});

describe("imprevuFor", () => {
  test("par date et séance ; le dernier l'emporte", () => {
    const a = imprevu({ date: LUN, seance: "jambes", choice: "dropped" });
    const b = imprevu({ date: LUN, seance: "jambes", choice: "rest", reason: "health" });
    const other = imprevu({ date: LUN, seance: "haut" });
    expect(imprevuFor([a, other, b, done(LUN, "jambes")], LUN, "jambes")).toBe(b);
    expect(imprevuFor([a], "2026-11-24", "jambes")).toBeUndefined();
    expect(imprevuFor([other], LUN, "jambes")).toBeUndefined();
  });
});

describe("buildImprevuEntry", () => {
  const base = { date: LUN, seance: "jambes" };
  const NOW = "2026-11-23T09:00:00.000Z";
  test("id déterministe, champs du choix seulement, entrée valide", () => {
    const moved = buildImprevuEntry({
      ...base,
      reason: "time",
      option: { choice: "moved", to: "2026-11-26", label: "Décaler à jeudi" },
      programme: "base",
      week: 2,
      now: NOW,
    });
    expect(moved).toEqual({
      kind: "imprevu",
      id: imprevuId(LUN, "jambes"),
      date: LUN,
      seance: "jambes",
      programme: "base",
      week: 2,
      reason: "time",
      choice: "moved",
      to: "2026-11-26",
      updatedAt: NOW,
    });
    expect(ImprevuEntry.safeParse(moved).success).toBe(true);
    const replaced = buildImprevuEntry({
      ...base,
      reason: "fatigue",
      option: { choice: "replaced", replacement: "douce", label: "Séance légère : Douce" },
      now: NOW,
    });
    expect(replaced).toEqual({
      kind: "imprevu",
      id: imprevuId(LUN, "jambes"),
      date: LUN,
      seance: "jambes",
      reason: "fatigue",
      choice: "replaced",
      replacement: "douce",
      updatedAt: NOW,
    });
    const rest = buildImprevuEntry({
      ...base,
      reason: "health",
      option: { choice: "rest", label: "Repos" },
      progress: { done: 2, of: 5 },
      pain: 5,
    });
    expect(rest).toMatchObject({ choice: "rest", progress: { done: 2, of: 5 }, pain: 5 });
    expect(rest).not.toHaveProperty("to");
    expect(ImprevuEntry.safeParse(rest).success).toBe(true);
  });

  test("updatedAt : horodatage du choix, maintenant par défaut (R11)", () => {
    const e = buildImprevuEntry({
      ...base,
      option: { choice: "dropped", label: "Laisser tomber" },
    });
    expect(e.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });
});

describe("imprevuLine", () => {
  const titleOf = (s: string) => (s === "douce" ? "Douce" : s);
  test("« Imprévu · <raison> · <issue> », issue en minuscule comme imprevuOutcome", () => {
    const e = { date: LUN, seance: "jambes" };
    expect(imprevuLine(imprevu({ ...e, choice: "moved", to: "2026-11-26" }), titleOf)).toBe(
      "Imprévu · Pas le temps · décalée à jeudi",
    );
    expect(
      imprevuLine(
        imprevu({ ...e, choice: "replaced", replacement: "douce", reason: "fatigue" }),
        titleOf,
      ),
    ).toBe("Imprévu · Fatigue · remplacée par Douce");
    expect(imprevuLine(imprevu({ ...e, choice: "rest", reason: "health" }), titleOf)).toBe(
      "Imprévu · Santé / douleur · repos noté",
    );
    expect(imprevuLine(imprevu({ ...e, choice: "dropped", reason: "other" }), titleOf)).toBe(
      "Imprévu · Autre · laissée",
    );
  });
});

describe("canUndoImprevu", () => {
  const e = imprevu({ date: LUN, seance: "jambes" });
  test("aujourd'hui et jours passés de la semaine en cours : oui", () => {
    expect(canUndoImprevu(e, LUN, [e])).toBe(true);
    expect(canUndoImprevu(e, "2026-11-27", [e])).toBe(true);
  });

  test("semaine passée, ou jour à venir : non", () => {
    expect(canUndoImprevu(e, "2026-11-30", [e])).toBe(false);
    expect(canUndoImprevu(e, "2026-11-22", [e])).toBe(false);
  });

  test("séance décalée déjà faite au jour cible : non (l'imprévu a servi)", () => {
    const moved = imprevu({ date: LUN, seance: "jambes", choice: "moved", to: "2026-11-25" });
    expect(canUndoImprevu(moved, "2026-11-26", [moved])).toBe(true);
    expect(canUndoImprevu(moved, "2026-11-26", [moved, done("2026-11-25", "jambes")])).toBe(false);
  });
});
