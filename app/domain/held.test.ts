import { describe, expect, test } from "vitest";
import type { Bundle } from "./bundle.ts";
import { imprevuId, type ImprevuEntry, type JournalEntry } from "./journal.ts";
import { bundleFixture, programmeFixture } from "../test/fixtures/bundle.ts";
import { capText, heldCounts, heldLine, heldLineFor, heldMonthText, isHeldDay } from "./held.ts";

// Programme de la fixture : du lundi 2026-11-02, 4 semaines ; lun = renfo (clé), mer = marche.
const b = bundleFixture;

let n = 0;
const seance = (date: string, slug = "renfo", replaces?: string): JournalEntry => ({
  kind: "seance",
  id: `s${n++}`,
  date,
  startedAt: `${date}T08:00:00`,
  seance: slug,
  ...(replaces !== undefined && { replaces }),
  durationSec: 600,
  pain: 0,
  note: "",
  steps: [],
});
const marche = (date: string): JournalEntry => ({
  kind: "activity",
  id: `a${n++}`,
  date,
  activity: "marche",
  label: "Marche",
});
const imprevu = (
  date: string,
  o: Pick<ImprevuEntry, "reason" | "choice"> & Partial<ImprevuEntry>,
): ImprevuEntry => ({ kind: "imprevu", id: imprevuId(date, "renfo"), date, seance: "renfo", ...o });

describe("isHeldDay", () => {
  test("clé faite → tenu ; clé pas faite → non", () => {
    expect(isHeldDay("2026-11-23", [seance("2026-11-23")], b)).toBe(true);
    expect(isHeldDay("2026-11-23", [], b)).toBe(false);
  });

  test("une autre séance faite à la place de la clé, sans imprévu, ne compte pas", () => {
    expect(isHeldDay("2026-11-23", [seance("2026-11-23", "mixte")], b)).toBe(false);
  });

  test("séance légère faite avec `replaces` → tenu", () => {
    expect(isHeldDay("2026-11-23", [seance("2026-11-23", "mixte", "renfo")], b)).toBe(true);
  });

  test("repos santé → plus tenu ; laisser tomber → non", () => {
    expect(
      isHeldDay("2026-11-23", [imprevu("2026-11-23", { reason: "health", choice: "rest" })], b),
    ).toBe(false);
    expect(
      isHeldDay("2026-11-23", [imprevu("2026-11-23", { reason: "time", choice: "dropped" })], b),
    ).toBe(false);
  });

  test("séance décalée : l'origine ne compte pas, la cible compte quand elle y est faite", () => {
    const moved = imprevu("2026-11-23", { reason: "time", choice: "moved", to: "2026-11-24" });
    const entries = [moved, seance("2026-11-24")];
    expect(isHeldDay("2026-11-23", entries, b)).toBe(false);
    expect(isHeldDay("2026-11-24", entries, b)).toBe(true);
    expect(isHeldDay("2026-11-24", [moved], b)).toBe(false);
  });

  test("séance arrêtée seule : le jour n'est pas tenu", () => {
    const stopped = { ...seance("2026-11-23"), status: "stopped", plannedSteps: 9 } as JournalEntry;
    expect(isHeldDay("2026-11-23", [stopped], b)).toBe(false);
    expect(heldCounts({ bundle: b, entries: [stopped], today: "2026-11-25" }).week).toBe(0);
  });

  test("séance `daily` seule un jour sans élément principal → tenu ; `quick` seule → non", () => {
    const withDaily: Bundle = {
      ...b,
      seances: [
        ...b.seances,
        {
          slug: "matin",
          title: "Matin",
          daily: true,
          phases: b.seances.find((s) => s.slug === "bureau")!.phases,
        },
      ],
    };
    expect(isHeldDay("2026-11-24", [seance("2026-11-24", "matin")], withDaily)).toBe(true);
    expect(isHeldDay("2026-11-24", [seance("2026-11-24", "bureau")], withDaily)).toBe(false);
  });

  test("activité principale cochée « Fait » → tenu", () => {
    expect(isHeldDay("2026-11-25", [marche("2026-11-25")], b)).toBe(true);
    expect(isHeldDay("2026-11-25", [], b)).toBe(false);
  });

  test("jour de repos : tenu si une séance ou une activité y est enregistrée", () => {
    expect(isHeldDay("2026-11-24", [seance("2026-11-24", "mixte")], b)).toBe(true);
    expect(isHeldDay("2026-11-24", [marche("2026-11-24")], b)).toBe(true);
    expect(isHeldDay("2026-11-24", [], b)).toBe(false);
    const reposSante = imprevu("2026-11-24", { reason: "health", choice: "rest" });
    expect(isHeldDay("2026-11-24", [reposSante], b)).toBe(false);
  });

  test("avant le début du programme : pas de clé, une séance compte", () => {
    const later: Bundle = { ...b, programme: { ...programmeFixture, start: "2026-11-09" } };
    expect(isHeldDay("2026-11-02", [], later)).toBe(false);
    expect(isHeldDay("2026-11-02", [seance("2026-11-02", "mixte")], later)).toBe(true);
    expect(isHeldDay("2026-11-03", [seance("2026-11-03", "mixte")], later)).toBe(true);
  });

  test("après la fin du programme, un jour sans entrée n'est pas tenu et une activité le tient", () => {
    // Fini le 2026-11-29. Lundi 2026-12-07 : l'ancienne semaine répétée avait renfo pour clé.
    expect(isHeldDay("2026-12-07", [], b)).toBe(false);
    expect(isHeldDay("2026-12-07", [marche("2026-12-07")], b)).toBe(true);
  });

  test("sans programme : tenu si une séance ou une activité y est enregistrée", () => {
    const none: Bundle = { ...b, programme: null };
    expect(isHeldDay("2026-11-23", [seance("2026-11-23", "mixte")], none)).toBe(true);
    expect(isHeldDay("2026-11-23", [], none)).toBe(false);
    expect(isHeldDay("2026-11-23", [seance("2026-11-23")], null)).toBe(true);
  });
});

describe("heldCounts", () => {
  test("semaine de lundi à aujourd'hui, mois du 1er à aujourd'hui", () => {
    const entries = [
      seance("2026-11-02"),
      marche("2026-11-04"),
      seance("2026-11-16"),
      seance("2026-11-23"),
      marche("2026-11-25"),
      seance("2026-10-26"), // mois précédent
    ];
    expect(heldCounts({ bundle: b, entries, today: "2026-11-25" })).toEqual({
      week: 2,
      month: 5,
    });
  });

  test("les jours après aujourd'hui ne comptent jamais", () => {
    const entries = [seance("2026-11-23"), marche("2026-11-25")];
    expect(heldCounts({ bundle: b, entries, today: "2026-11-24" })).toEqual({
      week: 1,
      month: 1,
    });
  });

  test("semaine à cheval sur deux mois", () => {
    // Mardi 1er décembre : la semaine commence le lundi 30 novembre (programme fini : dernière semaine).
    // Mardi = repos : la séance « mixte » y compte.
    const entries = [seance("2026-11-30"), seance("2026-12-01", "mixte")];
    expect(heldCounts({ bundle: b, entries, today: "2026-12-01" })).toEqual({
      week: 2,
      month: 1,
    });
  });
});

describe("heldLine", () => {
  test("pluriel, singulier, rien si tout est à zéro ; le mois est nommé", () => {
    expect(heldLine({ week: 3, month: 11 }, "2026-12")).toBe(
      "3 jours tenus cette semaine · 11 en décembre",
    );
    expect(heldLine({ week: 1, month: 1 }, "2026-11")).toBe(
      "1 jour tenu cette semaine · 1 en novembre",
    );
    expect(heldLine({ week: 0, month: 4 }, "2026-08")).toBe(
      "0 jour tenu cette semaine · 4 en août",
    );
    expect(heldLine({ week: 0, month: 0 }, "2026-12")).toBeNull();
  });
});

describe("heldLineFor", () => {
  const entries = [
    seance("2026-11-02"),
    marche("2026-11-04"),
    seance("2026-12-01", "mixte"),
    marche("2026-12-09"),
  ];
  const a = { bundle: b, entries, today: "2026-12-10" };
  test("mois courant (ou aucun) : la semaine et le mois", () => {
    expect(heldLineFor(a)).toBe("1 jour tenu cette semaine · 2 en décembre");
    expect(heldLineFor({ ...a, month: "2026-12" })).toBe(heldLineFor(a));
  });
  test("mois passé : ce mois seul ; rien s'il est vide", () => {
    expect(heldLineFor({ ...a, month: "2026-11" })).toBe("2 jours tenus en novembre");
    expect(heldLineFor({ ...a, month: "2026-10" })).toBeNull();
  });
  test("mois à venir : rien", () => {
    expect(heldLineFor({ ...a, month: "2027-01" })).toBeNull();
  });
});

test("cap de la semaine et mois en toutes lettres", () => {
  expect(capText({ held: 0, planned: 4 })).toBe("0 jour tenu sur 4");
  expect(capText({ held: 2, planned: 4 })).toBe("2 jours tenus sur 4");
  expect(heldMonthText(5, "2026-12-10")).toBe("Décembre : 5 jours tenus");
});
