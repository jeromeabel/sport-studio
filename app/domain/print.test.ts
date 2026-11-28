import { describe, expect, test } from "vitest";
import type { Bundle } from "./bundle.ts";
import { MONTHS_FR, monthGrid, monthTitle, programmeMonths, seanceSheets } from "./print.ts";

import { base, printBundle as bundle, programme } from "../test/fixtures/print-bundle.ts";

const stepOf = (b: Bundle, w: number | null, adj = [] as Parameters<typeof seanceSheets>[2]) =>
  seanceSheets(b, w, adj)
    .find((s) => s.slug === "renfo")!
    .phases.flatMap((p) => p.steps);

describe("seanceSheets", () => {
  test("dose de la semaine, sinon detail d'origine", () => {
    expect(stepOf(bundle, 3).find((s) => s.id === "pompes")!.text).toBe("3 × 12 rép. · repos 60 s");
    expect(stepOf(bundle, 1).find((s) => s.id === "pompes")!.text).toBe("3 × 10 pompes");
  });
  test("ajustement : appliqué si sa base correspond, ignoré sinon", () => {
    const adj = [{ seance: "renfo", step: "pompes", basedOn: base, dose: { reps: 12 } }];
    expect(stepOf(bundle, 1, adj).find((s) => s.id === "pompes")!.text).toBe("12 rép.");
    expect(stepOf(bundle, 3, adj).find((s) => s.id === "pompes")!.text).toBe(
      "3 × 12 rép. · repos 60 s",
    );
  });
  test("paused absente, phase vidée retirée, caution signalée", () => {
    const r = seanceSheets(bundle, 1, []).find((s) => s.slug === "renfo")!;
    expect(r.phases.map((p) => p.title)).toEqual(["Corps"]);
    expect(r.phases[0]!.subtitle).toBe("sous-titre");
    expect(stepOf(bundle, 1).map((s) => s.id)).toEqual(["pompes", "gainage"]);
    expect(stepOf(bundle, 1).map((s) => s.caution)).toEqual([false, true]);
  });
  test("quick en dernier, plannedDays", () => {
    const sheets = seanceSheets(bundle, 1, []);
    expect(sheets.map((s) => s.slug)).toEqual(["renfo", "bureau"]);
    expect(sheets[0]!.quick).toBe(false);
    expect(sheets[1]!.quick).toBe(true);
    expect(sheets[0]!.plannedDays).toEqual(["lun", "ven"]);
  });
  test("image, jours", () => {
    const s = stepOf(bundle, 1);
    expect(s[0]!.image).toBe("postures/pompe.png");
    expect(s[0]!.days).toEqual(["lun"]);
    expect(s[1]!.image).toBeNull();
    expect(s[1]!.days).toEqual([]);
  });
  test("séance toute en pause : fiche présente, sans phase", () => {
    const b: Bundle = {
      ...bundle,
      seances: [
        {
          slug: "renfo",
          title: "Renfo",
          phases: [{ title: "Corps", steps: [{ id: "pause-1", label: "P", status: "paused" }] }],
        },
      ],
    };
    const sheets = seanceSheets(b, 1, []);
    expect(sheets).toHaveLength(1);
    expect(sheets[0]!.phases).toEqual([]);
  });
  test("programme présent, semaine null ou hors plage : plannedDays de la semaine 1", () => {
    expect(seanceSheets(bundle, null, [])[0]!.plannedDays).toEqual(["lun", "ven"]);
    expect(seanceSheets(bundle, 99, [])[0]!.plannedDays).toEqual(["lun", "ven"]);
  });
  test("sans programme : doses de base, pas de jours", () => {
    const sheets = seanceSheets({ ...bundle, programme: null }, null, []);
    expect(sheets[0]!.plannedDays).toEqual([]);
    expect(sheets[0]!.phases[0]!.steps[0]!.text).toBe("3 × 10 pompes");
  });
});

describe("mois", () => {
  const seances = bundle.seances;
  test("programmeMonths, monthTitle, MONTHS_FR", () => {
    expect(programmeMonths(programme)).toEqual(["2026-11", "2026-12"]);
    expect(monthTitle("2026-12")).toBe("décembre 2026");
    expect(MONTHS_FR).toHaveLength(12);
  });
  test("novembre 2026", () => {
    const rows = monthGrid(programme, seances, "2026-11");
    expect(rows).toHaveLength(6);
    const cells = rows.flatMap((r) => r.cells);
    const sun = cells.find((c) => c.date === "2026-11-22")!;
    expect(sun.inProgramme).toBe(false);
    expect(sun.items).toEqual([]);
    const mon = cells.find((c) => c.date === "2026-11-23")!;
    expect(rows.find((r) => r.cells.includes(mon))!.week).toBe(1);
    expect(mon.items).toEqual([{ label: "Renfo", main: true }]);
    const wed = cells.find((c) => c.date === "2026-11-25")!;
    expect(wed.items).toEqual([{ label: "Marche", main: true }]);
    expect(rows.find((r) => r.cells[0]!.date === "2026-10-26")!.week).toBeNull();
    expect(cells.find((c) => c.date === "2026-10-26")!.inMonth).toBe(false);
  });
  test("décembre 2026 : blockStart et fin", () => {
    const rows = monthGrid(programme, seances, "2026-12");
    const r = rows.find((x) => x.cells[0]!.date === "2026-12-07")!;
    expect(r.week).toBe(3);
    expect(r.blockStart).toBe(2);
    expect(rows.find((x) => x.cells[0]!.date === "2026-11-30")!.blockStart).toBeNull();
    const end = rows.flatMap((x) => x.cells).find((c) => c.date === "2026-12-21")!;
    expect(end.inProgramme).toBe(false);
  });
});
