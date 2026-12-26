import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import type { Bundle } from "./bundle.ts";
import type { Adjustment } from "./dose-view.ts";
import {
  BOX_MM,
  MONTHS_FR,
  pickColumns,
  stripMarkdown,
  PRINT_SAFETY,
  TEST_BLANK,
  blockWeeks,
  daySheets,
  monthGrid,
  monthTitle,
  programmeMonths,
  seanceSheets,
  weeksLabel,
} from "./print.ts";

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
    expect(stepOf(bundle, 1).map((s) => s.id)).toEqual(["pompes", "gainage", "squat"]);
    expect(stepOf(bundle, 1).map((s) => s.caution)).toEqual([false, true, false]);
  });
  test("quick en dernier, plannedDays", () => {
    const sheets = seanceSheets(bundle, 1, []);
    expect(sheets.map((s) => s.slug)).toEqual(["renfo", "mobi", "bureau"]);
    expect(sheets[0]!.quick).toBe(false);
    expect(sheets[2]!.quick).toBe(true);
    expect(sheets[0]!.plannedDays).toEqual(["lun", "ven"]);
  });
  test("image, jours", () => {
    const s = stepOf(bundle, 1);
    expect(s[0]!.image).toBe("postures/pompe.png");
    expect(s[0]!.days).toEqual(["lun"]);
    expect(s[1]!.image).toBeNull();
    expect(s[1]!.days).toEqual([]);
  });
  test("étape qui vise un test : libellé, image du test, place pour écrire le résultat", () => {
    const b = {
      ...bundle,
      reperes: [
        {
          slug: "t",
          kind: "nombre",
          label: "Mon test",
          paliers: [5],
          images: [null, "postures/t.png"],
        },
      ],
      seances: [
        {
          slug: "bilan",
          title: "Bilan",
          phases: [{ title: "Tout", steps: [{ id: "test-1", repere: "t", label: "" }] }],
        },
      ],
    } as unknown as Bundle;
    expect(seanceSheets(b, null, [])[0]!.phases[0]!.steps).toEqual([
      expect.objectContaining({
        label: "Mon test",
        text: TEST_BLANK,
        image: "postures/t.png",
      }),
    ]);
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

describe("daySheets", () => {
  test("une fiche par jour prévu, ordre L→D", () => {
    const sheets = daySheets(bundle, 1, []);
    expect(sheets.map((d) => d.day)).toEqual(["lun", "mer", "ven", "sam"]);
    expect(sheets[0]!.title).toBe("Lundi");
  });
  test("ordre principal → séances → activités → bureau", () => {
    const sheets = daySheets(bundle, 1, []);
    const mer = sheets.find((d) => d.day === "mer")!;
    expect(mer.parts.map((p) => p.kind)).toEqual(["activity", "quick"]);
    expect(mer.parts[0]).toMatchObject({ label: "Marche", main: true });
    const sam = sheets.find((d) => d.day === "sam")!;
    expect(sam.parts.map((p) => p.kind)).toEqual(["seance", "activity"]);
    expect(sam.parts[0]).toMatchObject({ main: true });
  });
  test("étapes filtrées par jour", () => {
    const ids = (day: string) =>
      daySheets(bundle, 1, [])
        .find((d) => d.day === day)!
        .parts.flatMap((p) => (p.kind === "seance" ? p.sheet.phases.flatMap((ph) => ph.steps) : []))
        .map((s) => s.id);
    expect(ids("lun")).toContain("squat");
    expect(ids("ven")).not.toContain("squat");
  });
  test("sans programme ou semaine null → []", () => {
    expect(daySheets({ ...bundle, programme: null }, 1, [])).toEqual([]);
    expect(daySheets(bundle, null, [])).toEqual([]);
  });
  test("ajustement « Cette fois » ignoré, durable appliqué", () => {
    const dose = { sets: 2, reps: 8, rest: 60 };
    const dated = [{ seance: "renfo", step: "pompes", basedOn: base, dose, date: "2026-11-25" }];
    const durable = [{ seance: "renfo", step: "pompes", basedOn: base, dose }];
    const fromDay = (adj: Adjustment[]) =>
      daySheets(bundle, 1, adj)
        .find((d) => d.day === "lun")!
        .parts.flatMap((p) => (p.kind === "seance" ? p.sheet.phases.flatMap((ph) => ph.steps) : []))
        .find((s) => s.id === "pompes")!.text;
    const fromSheets = (adj: Adjustment[]) =>
      seanceSheets(bundle, 1, adj)
        .find((s) => s.slug === "renfo")!
        .phases.flatMap((p) => p.steps)
        .find((s) => s.id === "pompes")!.text;
    expect(fromSheets(dated)).toBe("3 × 10 pompes");
    expect(fromDay(dated)).toBe("3 × 10 pompes");
    expect(fromSheets(durable)).toBe("2 × 8 rép. · repos 60 s");
    expect(fromDay(durable)).toBe("2 × 8 rép. · repos 60 s");
  });
  test("séance dont toutes les étapes excluent le jour : jour sans fiche", () => {
    const noDay: Bundle = {
      ...bundle,
      seances: bundle.seances.map((s) =>
        s.slug === "mobi"
          ? {
              ...s,
              phases: [
                {
                  title: "Mouvements",
                  steps: [{ id: "chat", label: "Chat", days: ["sam" as const] }],
                },
              ],
            }
          : s,
      ),
    };
    // jeu : seule la séance mobi, dont l'unique étape est réservée au samedi
    expect(daySheets(noDay, 1, []).map((d) => d.day)).not.toContain("jeu");
  });
  test("une autre partie garde le jour", () => {
    const b: Bundle = {
      ...bundle,
      programme: {
        ...programme,
        schedule: programme.schedule.map((w) => ({
          ...w,
          days: {
            jeu: { items: [{ seance: "mobi" as const }, { activity: "marche", label: "Marche" }] },
          },
        })),
      },
    };
    const jeu = daySheets(b, 1, []).find((d) => d.day === "jeu")!;
    expect(jeu.parts.map((p) => p.kind)).toEqual(["activity"]);
  });
  describe("séance daily", () => {
    const withDaily = (items: Record<string, unknown>): Bundle => ({
      ...bundle,
      seances: [
        ...bundle.seances,
        {
          slug: "quotidien",
          title: "Quotidien",
          daily: true,
          phases: [{ title: "Gestes", steps: [{ id: "g1", label: "Geste", detail: "1 min" }] }],
        },
      ],
      programme: {
        ...programme,
        schedule: programme.schedule.map((w) => ({
          ...w,
          days: items as typeof w.days,
        })),
      },
    });
    const dailyParts = (b: Bundle, day: string) =>
      daySheets(b, 1, [])
        .find((d) => d.day === day)
        ?.parts.filter((p) => p.kind === "quick" && p.slug === "quotidien");
    test("une séance daily figure en ligne simple (kind quick) chaque jour qui a une fiche", () => {
      const b = withDaily({
        lun: { items: [{ seance: "renfo", main: true }] },
        mer: { items: [{ activity: "marche", label: "Marche" }] },
      });
      for (const day of ["lun", "mer"]) {
        expect(dailyParts(b, day)).toEqual([
          { kind: "quick", slug: "quotidien", title: "Quotidien" },
        ]);
      }
    });
    test("pas en double si le programme la cite ce jour-là en secondaire", () => {
      const b = withDaily({
        lun: { items: [{ seance: "renfo", main: true }, { seance: "quotidien" }] },
      });
      const lun = daySheets(b, 1, []).find((d) => d.day === "lun")!;
      expect(lun.parts.filter((p) => p.kind === "seance" && p.sheet.slug === "quotidien")).toEqual(
        [],
      );
      expect(dailyParts(b, "lun")).toHaveLength(1);
    });
    test("si elle est l'élément principal, elle garde sa fiche entière et pas de ligne", () => {
      const b = withDaily({ lun: { items: [{ seance: "quotidien", main: true }] } });
      const lun = daySheets(b, 1, []).find((d) => d.day === "lun")!;
      expect(lun.parts.map((p) => p.kind)).toEqual(["seance"]);
      expect(dailyParts(b, "lun")).toEqual([]);
    });
    test("[daily] seule, sans main : fiche entière (repli de principalItem), pas de ligne", () => {
      const b = withDaily({ lun: { items: [{ seance: "quotidien" }] } });
      const lun = daySheets(b, 1, []).find((d) => d.day === "lun")!;
      expect(lun.parts).toHaveLength(1);
      expect(lun.parts[0]).toMatchObject({ kind: "seance", main: true });
      expect(lun.parts[0]).toMatchObject({ sheet: { slug: "quotidien" } });
      expect(dailyParts(b, "lun")).toEqual([]);
    });
    test("[daily, renfo] sans main : daily principale en tête (fiche), renfo ensuite, pas de ligne", () => {
      const b = withDaily({ lun: { items: [{ seance: "quotidien" }, { seance: "renfo" }] } });
      const lun = daySheets(b, 1, []).find((d) => d.day === "lun")!;
      expect(lun.parts.map((p) => p.kind)).toEqual(["seance", "seance"]);
      expect(lun.parts.map((p) => (p.kind === "seance" ? p.sheet.slug : ""))).toEqual([
        "quotidien",
        "renfo",
      ]);
      expect(lun.parts.map((p) => (p.kind === "seance" ? p.main : null))).toEqual([true, false]);
      expect(dailyParts(b, "lun")).toEqual([]);
    });
    test("un jour sans autre partie ne gagne pas de fiche pour autant", () => {
      const b = withDaily({
        lun: { items: [{ seance: "renfo", main: true }] },
        jeu: { items: [{ seance: "bureau" }] },
      });
      expect(daySheets(b, 1, []).map((d) => d.day)).toEqual(["lun"]);
      const c = withDaily({ lun: { items: [{ seance: "renfo", main: true }] } });
      expect(daySheets(c, 1, []).map((d) => d.day)).toEqual(["lun"]);
    });
  });
  test("pied de sécurité exact", () => {
    expect(PRINT_SAFETY).toEqual([
      "Douleur > 3/10 : on arrête l'exercice, pas la séance.",
      "Consulter sans attendre : engourdissement, perte de force, douleur continue, réveils nocturnes.",
    ]);
  });
});

describe("--box de style.css", () => {
  test("3, 4, 5 colonnes = BOX_MM", () => {
    const css = readFileSync(new URL("../web/style.css", import.meta.url), "utf8");
    const box = (sel: string) =>
      Number(new RegExp(`${sel}\\s*\\{[^}]*--box:\\s*(\\d+)mm`).exec(css)?.[1]);
    expect(box("\\.print-sheet-day")).toBe(BOX_MM[3]);
    expect(box("\\.print-cols-4")).toBe(BOX_MM[4]);
    expect(box("\\.print-cols-5")).toBe(BOX_MM[5]);
  });
});

describe("semaines du bloc", () => {
  test("blockWeeks et weeksLabel", () => {
    expect(blockWeeks(programme, 1)).toEqual({ from: 1, to: 2 });
    expect(blockWeeks(programme, 4)).toEqual({ from: 3, to: 4 });
    expect(blockWeeks(programme, 99)).toEqual({ from: 99, to: 99 });
    expect(weeksLabel({ from: 3, to: 4 })).toBe("semaines 3 à 4");
    expect(weeksLabel({ from: 3, to: 3 })).toBe("semaine 3");
  });
  test("jours sur la carte seulement si l'étape ne suit pas la séance", () => {
    const s = stepOf(bundle, 1);
    expect(s.find((x) => x.id === "squat")!.days).toEqual(["lun"]);
    expect(s.find((x) => x.id === "gainage")!.days).toEqual([]);
  });
});

describe("stripMarkdown", () => {
  test("retire gras et italique, garde le texte", () => {
    expect(stripMarkdown("**Renfo bras + souplesse** - 25 min")).toBe(
      "Renfo bras + souplesse - 25 min",
    );
    expect(stripMarkdown("__gras__ et *italique* et _autre_")).toBe("gras et italique et autre");
  });
  test("garde les astérisques et soulignés isolés", () => {
    expect(stripMarkdown("2 * 3 et snake_case_nom")).toBe("2 * 3 et snake_case_nom");
  });
});

const plain = (...phases: number[]) =>
  phases.map((steps) => ({ steps, subtitle: false, tallRows: 0 }));

describe("pickColumns", () => {
  test("peu d'étapes : 3 colonnes", () => {
    expect(pickColumns([plain(1, 3, 1)], 0)).toBe(3);
  });
  test("15 étapes en 3 phases : 4 colonnes", () => {
    expect(pickColumns([plain(4, 7, 4)], 0)).toBe(4);
  });
  test("16 étapes en 5 phases : 5 colonnes (les rangées comptent, pas les étapes)", () => {
    expect(pickColumns([plain(3, 3, 4, 3, 3)], 0)).toBe(5);
  });
  test("les lignes seules comptent dans la hauteur", () => {
    expect(pickColumns([plain(3, 3, 3)], 0)).toBe(3);
    expect(pickColumns([plain(3, 3, 3)], 8)).toBe(4);
  });
  test("sous-titres et étapes hautes comptent dans la hauteur", () => {
    expect(pickColumns([plain(3, 3, 3)], 2)).toBe(3);
    const extras = [3, 3, 3].map((steps) => ({ steps, subtitle: true, tallRows: 2 }));
    expect(pickColumns([extras], 2)).toBe(4);
  });
  test("une note longue fait passer à 4 colonnes", () => {
    const noteLines = Math.ceil(300 / 90);
    expect(pickColumns([plain(3, 3, 3)], 2)).toBe(3);
    expect(pickColumns([plain(3, 3, 3)], 2 + noteLines)).toBe(4);
  });
});

test("fiche imprimée : tours de la semaine, sinon ceux de la séance", () => {
  const four: Bundle = {
    ...bundle,
    seances: bundle.seances.map((s) =>
      s.slug === "renfo"
        ? {
            ...s,
            phases: s.phases.map((p) => ({ ...p, rounds: { count: 3, between: 0, rest: 60 } })),
          }
        : s,
    ),
    programme: {
      ...bundle.programme!,
      schedule: bundle.programme!.schedule.map((w) =>
        w.week === 3 ? { ...w, rounds: { renfo: { pompes: 4 } } } : w,
      ),
    },
  };
  const subtitle = (week: number) =>
    seanceSheets(four, week, [])
      .find((s) => s.slug === "renfo")!
      .phases.find((p) => p.steps.some((s) => s.id === "pompes"))!.subtitle;
  expect(subtitle(1)).toContain("3 tours");
  expect(subtitle(3)).toContain("4 tours");
});
