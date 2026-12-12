import { describe, expect, test } from "vitest";
import type { Bundle } from "./bundle.ts";
import { dailyRows, pauseRows } from "./day-extras.ts";
import { principalItem } from "./week.ts";
import { declaredSeanceEntry } from "./gestures.ts";
import type { JournalEntry, SeanceEntry } from "./journal.ts";
import { bundleFixture } from "../test/fixtures/bundle.ts";

type BSeance = Bundle["seances"][number];

const NOW = "2026-11-03T08:00:00.000Z";
const DAY = "2026-11-03";
const NEXT = "2026-11-04";

const seance = (slug: string, extra: Partial<BSeance> = {}): BSeance => ({
  ...bundleFixture.seances[0]!,
  slug,
  title: `Titre ${slug}`,
  quick: undefined,
  daily: undefined,
  type: undefined,
  ...extra,
});
const withSeances = (seances: BSeance[]): Bundle => ({ ...bundleFixture, seances });

const declared = (date: string, slug: string, id?: string): SeanceEntry =>
  declaredSeanceEntry({ date, seance: slug, now: NOW, ...(id && { id }) });
const real = (date: string, slug: string, id: string): SeanceEntry => {
  const e = declared(date, slug, id);
  delete e.status;
  return { ...e, durationSec: 120 };
};
const stopped = (date: string, slug: string, id: string): SeanceEntry => {
  return { ...declared(date, slug, id), status: "stopped", plannedSteps: 3, durationSec: 30 };
};

const bundle = withSeances([
  seance("etirement", { daily: true, type: "souplesse" }),
  seance("renfo-x"),
  seance("matin", { daily: true }),
  seance("pause-a", { quick: true, type: "bureau" }),
  seance("pause-b", { quick: true }),
]);
const base = { bundle, entries: [] as JournalEntry[], date: DAY, today: DAY };

describe("dailyRows", () => {
  test("une rangée par séance daily, dans l'ordre du bundle", () => {
    const rows = dailyRows(base);
    expect(rows.map((r) => r.slug)).toEqual(["etirement", "matin"]);
    expect(rows[0]).toMatchObject({
      title: "Titre etirement",
      type: "souplesse",
      done: false,
      canToggle: true,
    });
  });
  test("pas de rangée si elle est l'élément principal (mainSlug)", () => {
    expect(dailyRows({ ...base, mainSlug: "matin" }).map((r) => r.slug)).toEqual(["etirement"]);
  });
  test("sans drapeau main, la daily citée en premier est le principal (repli) : pas de rangée", () => {
    const main = principalItem({ items: [{ seance: "matin" }, { seance: "renfo-x" }] });
    const mainSlug = main && "seance" in main ? main.seance : undefined;
    expect(mainSlug).toBe("matin");
    expect(dailyRows({ ...base, ...(mainSlug && { mainSlug }) }).map((r) => r.slug)).toEqual([
      "etirement",
    ]);
  });
  test("faite au lecteur : done, pas de declaredId", () => {
    const [r] = dailyRows({ ...base, entries: [real(DAY, "etirement", "r1")] });
    expect(r).toMatchObject({ done: true, entryId: "r1" });
    expect(r!.declaredId).toBeUndefined();
  });
  test("déclarée : done et declaredId", () => {
    const [r] = dailyRows({ ...base, entries: [declared(DAY, "etirement", "d1")] });
    expect(r).toMatchObject({ done: true, entryId: "d1", declaredId: "d1" });
  });
  test("arrêtée seule : pas done", () => {
    const [r] = dailyRows({ ...base, entries: [stopped(DAY, "etirement", "s1")] });
    expect(r!.done).toBe(false);
    expect(r!.declaredId).toBeUndefined();
  });
  test("remplacée (`replaces`) : done, sans déclaration annulable, comme un élément du programme", () => {
    const light: SeanceEntry = { ...real(DAY, "renfo-x", "l1"), replaces: "etirement" };
    const [r] = dailyRows({ ...base, entries: [light] });
    expect(r).toMatchObject({ slug: "etirement", done: true });
    expect(r!.declaredId).toBeUndefined();
  });
  test("jour à venir : canToggle false", () => {
    expect(dailyRows({ ...base, date: NEXT }).every((r) => !r.canToggle)).toBe(true);
  });
  test("bundle sans daily : []", () => {
    const old = withSeances([seance("pause-a", { quick: true }), seance("renfo-x")]);
    expect(dailyRows({ ...base, bundle: old })).toEqual([]);
    expect(pauseRows({ ...base, bundle: old }).map((r) => r.slug)).toEqual(["pause-a"]);
  });
});

describe("durée des rangées (lot 14a)", () => {
  test("séance avec `minutes` : la rangée la porte, la pause la met devant son compte", () => {
    const b = withSeances([
      seance("matin", { daily: true, minutes: 15 }),
      seance("pause-a", { quick: true, minutes: 5 }),
    ]);
    const a = { bundle: b, entries: [], date: DAY, today: DAY };
    expect(dailyRows(a)[0]).toMatchObject({ slug: "matin", minutes: 15 });
    expect(pauseRows(a)[0]).toMatchObject({ minutes: 5, label: "5 min · 0 aujourd'hui" });
    expect(
      pauseRows({ ...a, entries: [declared(DAY, "pause-a", "p1")], today: NEXT })[0],
    ).toMatchObject({ label: "5 min · 1" });
  });
});

describe("pauseRows", () => {
  test("aujourd'hui : toutes les quick, label « 0 aujourd'hui », interactive", () => {
    const rows = pauseRows(base);
    expect(rows.map((r) => r.slug)).toEqual(["pause-a", "pause-b"]);
    expect(rows[0]).toMatchObject({ count: 0, label: "0 aujourd'hui", interactive: true });
  });
  test("deux déclarations : label « 2 aujourd'hui », lastDeclaredId = la seconde", () => {
    const entries = [declared(DAY, "pause-a", "p1"), declared(DAY, "pause-a", "p2")];
    const [r] = pauseRows({ ...base, entries });
    expect(r).toMatchObject({ count: 2, label: "2 aujourd'hui", lastDeclaredId: "p2" });
  });
  test("jour passé : seulement celles faites, label « 2 », non interactive", () => {
    const entries = [declared(DAY, "pause-a", "p1"), declared(DAY, "pause-a", "p2")];
    const rows = pauseRows({ ...base, entries, today: NEXT });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ slug: "pause-a", count: 2, label: "2", interactive: false });
  });
  test("jour à venir : []", () => {
    expect(pauseRows({ ...base, date: NEXT })).toEqual([]);
  });
  test("séance quick sans type : type absent (pas de bureau forcé)", () => {
    const [, b] = pauseRows(base);
    expect(b!.slug).toBe("pause-b");
    expect("type" in b!).toBe(false);
  });
});
