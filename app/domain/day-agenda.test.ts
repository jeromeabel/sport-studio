import { describe, expect, test } from "vitest";
import type { Bundle } from "./bundle.ts";
import { dayAgenda, plannedTestsOn } from "./day-agenda.ts";
import type { JournalEntry } from "./journal.ts";
import { releveEntry, RepereFrontmatter, type Repere } from "./reperes.ts";
import { bundleFixture, programmeFixture } from "../test/fixtures/bundle.ts";

const poids: Repere = {
  ...RepereFrontmatter.parse({ label: "Poids démo", kind: "nombre", paliers: [5] }),
  slug: "poids-demo",
};

// Programme du lundi 2026-11-02 : semaine 2 = du 9 au 15 novembre.
const bundle: Bundle = {
  ...bundleFixture,
  seances: [
    ...bundleFixture.seances
      .filter((s) => s.slug !== "etirement")
      .map((s) => (s.slug === "renfo" ? { ...s, minutes: 20 } : s)),
    { slug: "souple", title: "Souplesse du soir", daily: true, minutes: 5, phases: [] } as never,
  ],
  reperes: [poids],
  programme: {
    ...programmeFixture,
    tests: [
      { week: 2, day: "mar", repere: "poids-demo" },
      { week: 2, day: "mar", repere: "inconnu" },
    ],
    schedule: programmeFixture.schedule.map((w) => ({
      ...w,
      days: {
        lun: { items: [{ seance: "renfo", main: true }] },
        mar: {
          items: [
            { seance: "renfo", main: true },
            { activity: "marche", label: "Marche" },
          ],
        },
      },
    })),
  },
};
const input = (b: Bundle, entries: JournalEntry[] = [], today = "2026-11-09") => ({
  bundle: b,
  entries,
  adjustments: [],
  today,
  session: null,
});

describe("plannedTestsOn", () => {
  test("semaine 2 mardi : le repère ; mercredi : rien", () => {
    expect(plannedTestsOn(bundle, "2026-11-10").map((r) => r.slug)).toEqual(["poids-demo"]);
    expect(plannedTestsOn(bundle, "2026-11-11")).toEqual([]);
  });
  test("hors programme ou sans tests : []", () => {
    expect(plannedTestsOn(bundle, "2027-03-01")).toEqual([]);
    expect(plannedTestsOn({ ...bundle, programme: null }, "2026-11-10")).toEqual([]);
  });
});

describe("dayAgenda", () => {
  test("principale, aussi au programme, petits plus, test, dans cet ordre", () => {
    const a = dayAgenda(input(bundle), "2026-11-10");
    expect(a.heading).toBe("Mardi 10 novembre");
    expect(a.lines.map((l) => l.kind)).toEqual(["main", "secondary", "daily", "test"]);
    expect(a.lines[0]!.sub).toBe("20 min · Prévu");
    expect(a.lines[2]!.sub).toBe("5 min · Prévu");
    expect(a.lines[3]).toMatchObject({ title: "Poids démo", subject: null, sub: "Test prévu" });
  });
  test("activité : minutes de la semaine devant l'état, rien de plus sans minutes", () => {
    const timed: Bundle = {
      ...bundle,
      programme: {
        ...bundle.programme!,
        schedule: bundle.programme!.schedule.map((w) => ({
          ...w,
          days: { mar: { items: [{ activity: "marche", label: "Marche", minutes: [35, 40] }] } },
        })),
      },
    };
    const sub = (b: Bundle) =>
      dayAgenda(input(b), "2026-11-10").lines.find((l) => l.title === "Marche")!.sub;
    expect(sub(timed)).toBe("35–40 min · Prévu");
    expect(sub(bundle)).toBe("Prévu");
  });
  test("séance faite → Fait ; test noté → Noté", () => {
    const entries = [
      {
        kind: "seance",
        id: "s1",
        date: "2026-11-10",
        startedAt: "2026-11-10T08:00:00",
        seance: "renfo",
        durationSec: 600,
        note: "",
        steps: [{ id: "pompes", label: "Pompes", state: "done" }],
      },
      releveEntry({ repere: poids, date: "2026-11-10", value: 3, now: "2026-11-10T09:00:00.000Z" }),
    ] as JournalEntry[];
    const a = dayAgenda(input(bundle, entries), "2026-11-10");
    expect(a.lines[0]!.sub).toBe("20 min · Fait");
    expect(a.lines.at(-1)!.sub).toBe("Noté");
  });
  const seanceEntry = (over: object): JournalEntry =>
    ({
      kind: "seance",
      id: "s1",
      date: "2026-11-10",
      startedAt: "2026-11-10T08:00:00",
      seance: "renfo",
      durationSec: 300,
      note: "",
      steps: [{ id: "pompes", label: "Pompes", state: "done" }],
      ...over,
    }) as JournalEntry;
  const imprevu = (over: object): JournalEntry =>
    ({
      kind: "imprevu",
      id: "imprevu-2026-11-10-renfo",
      date: "2026-11-10",
      seance: "renfo",
      ...over,
    }) as JournalEntry;
  const mainSub = (entries: JournalEntry[]) =>
    dayAgenda(input(bundle, entries), "2026-11-10").lines[0]!.sub;

  test("séance principale arrêtée → Arrêté", () => {
    expect(mainSub([seanceEntry({ status: "stopped", plannedSteps: 2 })])).toBe("20 min · Arrêté");
  });
  test("imprévu retiré → Pas ce jour-là", () => {
    expect(mainSub([imprevu({ choice: "dropped" })])).toBe("20 min · Pas ce jour-là");
  });
  test("imprévu décalé → Décalé au jour d'arrivée", () => {
    expect(mainSub([imprevu({ choice: "moved", to: "2026-11-12" })])).toBe(
      "20 min · Décalé au jeudi",
    );
  });
  test("jour libre hors programme : aucune ligne ; note du jour reprise", () => {
    const free = { ...bundle, seances: bundleFixture.seances, programme: null };
    const day = "2027-03-01";
    expect(dayAgenda(input(free, [], day), day).lines).toEqual([]);
    const note = {
      kind: "note",
      id: `note-${day}`,
      date: day,
      text: "Bonne\njournée",
      updatedAt: "x",
    } as JournalEntry;
    expect(dayAgenda(input(free, [note], day), day).note).toBe("Bonne journée");
  });
});
