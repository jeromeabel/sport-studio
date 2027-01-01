import { describe, expect, test } from "vitest";
import { bundleFixture as b } from "../test/fixtures/bundle.ts";
import { imprevuId, type JournalEntry, type StepLog } from "./journal.ts";
import { buildReview, isIsoDate, reviewPeriod, reviewText } from "./revue.ts";
import { releveEntry, RepereFrontmatter } from "./reperes.ts";

// Programme de la fixture : du lundi 2026-11-02, 4 semaines ; lun = renfo (clé), mer = marche.
let n = 0;
const seance = (
  date: string,
  o: { slug?: string; replaces?: string; pain?: number; note?: string; steps?: StepLog[] } = {},
): JournalEntry => ({
  kind: "seance",
  id: `s${n++}`,
  date,
  startedAt: `${date}T08:00:00`,
  seance: o.slug ?? "renfo",
  ...(o.replaces !== undefined && { replaces: o.replaces }),
  durationSec: 600,
  pain: o.pain ?? 0,
  note: o.note ?? "",
  steps: o.steps ?? [],
});
const marche = (date: string): JournalEntry => ({
  kind: "activity",
  id: `a${n++}`,
  date,
  activity: "marche",
  label: "Marche",
});
const titleOf = (slug: string) => ({ renfo: "Renfo", mixte: "Mixte" })[slug] ?? slug;

describe("isIsoDate", () => {
  test("date réelle seulement", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2026-02-31")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("26-01-01")).toBe(false);
  });
});

describe("reviewPeriod", () => {
  test("semaine : lundi → dimanche, borné à aujourd'hui", () => {
    expect(reviewPeriod("semaine", "2026-11-25", "2026-11-30")).toEqual({
      kind: "semaine",
      from: "2026-11-23",
      to: "2026-11-29",
    });
    expect(reviewPeriod("semaine", "2026-11-25", "2026-11-26").to).toBe("2026-11-26");
  });

  test("mois : 1er → dernier jour, borné à aujourd'hui", () => {
    expect(reviewPeriod("mois", "2026-02-10", "2026-12-01")).toEqual({
      kind: "mois",
      from: "2026-02-01",
      to: "2026-02-28",
    });
    expect(reviewPeriod("mois", "2026-11-10", "2026-11-20").to).toBe("2026-11-20");
  });
});

describe("buildReview", () => {
  const period = { kind: "semaine", from: "2026-11-23", to: "2026-11-29" } as const;

  test("compte jours, jours tenus, séances, légères, activités ; ignore hors période", () => {
    const entries = [
      seance("2026-11-16"),
      seance("2026-11-23", { slug: "mixte", replaces: "renfo" }),
      marche("2026-11-25"),
      seance("2026-11-27", { slug: "mixte" }),
    ];
    const r = buildReview({ entries, bundle: b, period });
    expect(r.days).toBe(7);
    expect([r.held, r.heldPlanned, r.heldExtra]).toEqual([2, 2, 1]);
    expect(r.seances).toEqual({ done: 2, light: 1, stopped: 0, declared: 0 });
    expect(r.activities).toEqual({ done: 1, replacing: 0 });
  });

  test("imprévus listés dans l'ordre (ancienne raison toujours lue)", () => {
    const entries: JournalEntry[] = [
      {
        kind: "imprevu",
        id: imprevuId("2026-11-23", "renfo"),
        date: "2026-11-23",
        seance: "renfo",
        reason: "health",
        choice: "rest",
      },
    ];
    const r = buildReview({ entries, bundle: b, period });
    expect(r.imprevus.map((e) => e.date)).toEqual(["2026-11-23"]);
  });

  test("douleurs : fin > 3, douleur d'étape signalée, étape passée pour douleur", () => {
    const steps: StepLog[] = [
      { id: "x", label: "Pont", state: "done", pain: 2 },
      { id: "y", label: "Fente", state: "skipped", reason: "pain" },
      { id: "z", label: "Gainage", state: "skipped", reason: "time" },
      { id: "w", label: "Planche", state: "skipped", reason: "pain", pain: 6 },
      { id: "v", label: "Squat", state: "done", pain: 0 },
    ];
    const entries = [seance("2026-11-23", { pain: 5, steps }), seance("2026-11-24", { pain: 3 })];
    const r = buildReview({ entries, bundle: b, period });
    expect(r.pains).toEqual([
      { date: "2026-11-23", seance: "renfo", what: "séance", pain: 5 },
      { date: "2026-11-23", seance: "renfo", what: "étape", label: "Pont", pain: 2 },
      { date: "2026-11-23", seance: "renfo", what: "passée", label: "Fente" },
      { date: "2026-11-23", seance: "renfo", what: "passée", label: "Planche" },
    ]);
  });

  test("notes non vides gardées telles quelles", () => {
    const entries = [seance("2026-11-23", { note: "  dos raide  " }), seance("2026-11-24")];
    expect(buildReview({ entries, bundle: b, period }).notes).toEqual([
      { date: "2026-11-23", what: "renfo", note: "dos raide" },
    ]);
  });
});

describe("revue format 2", () => {
  const period = { kind: "semaine", from: "2026-11-23", to: "2026-11-29" } as const;
  const bundle = {
    ...b,
    seances: [...b.seances, { ...b.seances[0]!, slug: "bureau", quick: true }],
  };
  const declared = (date: string, slug: string): JournalEntry => ({
    ...(seance(date, { slug }) as Extract<JournalEntry, { kind: "seance" }>),
    status: "declared",
    durationSec: 0,
  });

  test("arrêtée, déclarée, légère ; pause bureau déclarée exclue", () => {
    const entries: JournalEntry[] = [
      seance("2026-11-23", { slug: "mixte", replaces: "renfo" }),
      {
        ...(seance("2026-11-24") as Extract<JournalEntry, { kind: "seance" }>),
        status: "stopped",
        plannedSteps: 4,
      },
      declared("2026-11-25", "renfo"),
      declared("2026-11-26", "bureau"),
      { kind: "activity", id: "z", date: "2026-11-27", label: "Natation", replaces: "renfo" },
    ];
    const r = buildReview({ entries, bundle, period });
    expect(r.seances).toEqual({ done: 3, light: 1, stopped: 1, declared: 1 });
    expect(r.activities).toEqual({ done: 1, replacing: 1 });
    const text = reviewText(r, titleOf);
    expect(text).toContain(
      "Séances faites : 3 (dont 1 à la place d'une séance prévue, 1 arrêtée, 1 déclarée sans détail)",
    );
    expect(text).toContain("Activités : 1 (dont 1 à la place d'une séance prévue)");
  });

  test("séance sans douleur : aucune ligne ; notes d'étape, d'activité, d'imprévu", () => {
    const base = seance("2026-11-23", {
      steps: [{ id: "x", label: "Pont", state: "done", note: "tiré" }],
    });
    const noPain = Object.fromEntries(
      Object.entries(base).filter(([k]) => k !== "pain"),
    ) as typeof base;
    const entries: JournalEntry[] = [
      noPain,
      { kind: "activity", id: "z", date: "2026-11-24", label: "Natation", note: "belle" },
      {
        kind: "imprevu",
        id: imprevuId("2026-11-25", "renfo"),
        date: "2026-11-25",
        seance: "renfo",
        choice: "dropped",
        note: "voyage",
      },
    ];
    const r = buildReview({ entries, bundle, period });
    expect(r.pains).toEqual([]);
    expect(r.notes).toEqual([
      { date: "2026-11-23", what: "renfo · Pont", note: "tiré" },
      { date: "2026-11-24", what: "Natation", note: "belle" },
      { date: "2026-11-25", what: "renfo", note: "voyage" },
    ]);
    const text = reviewText(r, titleOf);
    expect(text).toContain("Imprévus : 1\n");
    expect(text).toContain("- 2026-11-23 Renfo · Pont : « tiré »");
  });
});

describe("reviewText", () => {
  const period = { kind: "semaine", from: "2026-11-23", to: "2026-11-29" } as const;

  test("faits seulement, une ligne par imprévu, douleur et note", () => {
    const entries: JournalEntry[] = [
      seance("2026-11-23", {
        pain: 4,
        note: "fatigué",
        steps: [{ id: "y", label: "Fente", state: "skipped", reason: "pain" }],
      }),
      {
        kind: "imprevu",
        id: imprevuId("2026-11-25", "renfo"),
        date: "2026-11-25",
        seance: "renfo",
        reason: "time",
        choice: "dropped",
      },
    ];
    const text = reviewText(buildReview({ entries, bundle: b, period }), titleOf);
    expect(text).toBe(
      [
        "Revue semaine du 2026-11-23 au 2026-11-29 (7 jours)",
        "Jours tenus : 1 jour tenu sur 2 prévus",
        "Séances faites : 1",
        "Activités : 0",
        "Imprévus : 1",
        "- 2026-11-25 Renfo : Imprévu · Pas le temps · laissée",
        "Douleurs : 2",
        "- 2026-11-23 Renfo : douleur de séance 4/10",
        "- 2026-11-23 Renfo : Fente passée (douleur)",
        "Prévu par semaine, bloc 1 : À zéro : pousser, tirer, cuisses, arrière des hanches, tronc de face, tronc de côté, tronc en rotation, mollets. Sans geste, non comptées : Pompes, Pompes lentes.",
        "Notes : 1",
        "- 2026-11-23 Renfo : « fatigué »",
        "",
      ].join("\n"),
    );
  });

  test("période vide : les comptes à 0, pas de listes", () => {
    const text = reviewText(buildReview({ entries: [], bundle: b, period }), titleOf);
    expect(text).toContain("Séances faites : 0");
    expect(text).toContain("Imprévus : 0");
    expect(text).not.toContain("- ");
  });
});

test("repères relevés : un tour de taille, en centimètres", () => {
  const r = RepereFrontmatter.parse({ label: "Tour de taille", kind: "longueur" });
  const releve = releveEntry({
    repere: { ...r, slug: "taille" },
    date: "2026-11-02",
    value: 90.5,
    now: "2026-11-02T10:00:00.000Z",
  });
  const text = reviewText(
    buildReview({
      bundle: b,
      entries: [releve],
      period: reviewPeriod("semaine", "2026-11-02", "2026-11-08"),
    }),
    titleOf,
  );
  expect(text).toContain("- 2026-11-02 Tour de taille : 90,5 cm");
});
