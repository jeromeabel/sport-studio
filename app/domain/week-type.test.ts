import { describe, expect, test } from "vitest";
import { loadStudioFiles } from "../node/load.ts";
import { resolveSchedule } from "./programme.ts";
import { checkStudio } from "./studio.ts";
import {
  DAYS,
  ProgrammeFrontmatter,
  type Day,
  type DayPlan,
  type Programme,
  type Seance,
} from "./schema.ts";
import {
  beyond,
  clearException,
  daysOfWeek,
  fromWeekType,
  removeDoseFrom,
  setDoseFrom,
  setException,
  setTypeDay,
  setWeeks,
  addWeek,
  changesOf,
  removeWeek,
  setDaySpan,
  setDoseSpan,
  setRoundsSpan,
  toWeekType,
  type DoseChange,
  type WeekType,
} from "./week-type.ts";

const plan = (...s: string[]): DayPlan => ({
  items: s.map((seance, i) => ({ seance, ...(i === 0 && { main: true }) })),
});
const seances = ["a", "b", "c"].map((slug) => ({
  slug,
  title: slug,
  notes: "",
  phases: [
    {
      title: "x",
      steps: ["s1", "s2"].map((id) => ({ id, label: id, dose: { sets: 1, reps: 5 } })),
    },
  ],
})) as unknown as Seance[];

/** Tirage reproductible (mulberry32). */
function random(seed: number): (n: number) => number {
  let a = seed;
  return (n) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}
function draw(seed: number): Programme {
  const r = random(seed);
  const slug = () => "abc"[r(3)]!;
  const blocks = Array.from({ length: 1 + r(4) }, (_, bi) => ({
    weeks: 1 + r(3),
    days: Object.fromEntries(
      DAYS.flatMap((d): [Day, DayPlan][] => {
        const k = r(4);
        if (k === 0) return [];
        if (k === 1) return [[d, { items: [{ activity: "marche", label: "Marche" }] }]];
        return [[d, { ...(r(5) === 0 && { note: "n" }), ...plan(slug()) }]];
      }),
    ),
    changes: Array.from({ length: r(3) }, () => ({
      seance: slug(),
      step: `s${1 + r(2)}`,
      dose: { sets: 1 + r(4), reps: 5 },
    })),
    ...(bi % 2 === 0 && { rounds: [{ seance: slug(), step: "s1", count: 1 + r(6) }] }),
  }));
  const weeks = blocks.reduce((n, b) => n + b.weeks, 0);
  return {
    slug: "p",
    notes: "",
    name: "P",
    start: "2026-01-05",
    weeks,
    goal: "",
    rules: [],
    blocks: blocks as Programme["blocks"],
    tests: [{ week: 1 + r(weeks), day: DAYS[r(7)]!, repere: "t" }],
  };
}
const programmes = Array.from({ length: 200 }, (_, i) => draw(i + 1));
const write = (p: Programme, w: WeekType): Programme => {
  const next = { ...p, ...fromWeekType(w) };
  if (w.tests.length === 0) delete next.tests;
  return next;
};
/** Ce que le téléphone voit : jours, doses et tours de chaque semaine. */
const seen = (p: Programme, from = seances) =>
  resolveSchedule(p, from).weeks.map(({ days, doses, rounds }) => ({ days, doses, rounds }));

describe("semaine type", () => {
  test("aller-retour : mêmes jours, mêmes doses, mêmes tests, note valide", () => {
    for (const p of programmes) {
      const back = write(p, toWeekType(p));
      expect(seen(back)).toEqual(seen(p));
      expect(back.tests).toEqual(p.tests);
      const { slug: _s, notes: _n, ...fm } = back;
      expect(ProgrammeFrontmatter.safeParse(fm).error).toBeUndefined();
    }
  });

  test("aller-retour des programmes de démo", async () => {
    const { studio, errors } = checkStudio(await loadStudioFiles("app/demo/studio"));
    expect(errors).toEqual([]);
    expect(studio.programmes.length).toBeGreaterThan(0);
    for (const p of studio.programmes) {
      expect(seen(write(p, toWeekType(p)), studio.seances)).toEqual(seen(p, studio.seances));
    }
  });

  test("deux durées visées différentes font deux jours différents", () => {
    const velo = (max: number): DayPlan => ({
      items: [{ activity: "velo", label: "Vélo", minutes: [30, max] }],
    });
    const w = setTypeDay(toWeekType(base), "mar", velo(35));
    const next = setException(w, 2, "mar", velo(45));
    expect(next.exceptions).toHaveLength(1);
    expect(daysOfWeek(next, 2).mar).toEqual(velo(45));
  });

  test("les tours suivent la durée du programme", () => {
    const w: WeekType = {
      ...toWeekType(base),
      rounds: [{ week: 3, seance: "a", step: "s1", count: 4 }],
    };
    expect(fromWeekType(w).blocks.map((b) => [b.weeks, b.rounds?.length ?? 0])).toEqual([
      [2, 0],
      [2, 1],
    ]);
    expect(beyond(w, 2).rounds).toHaveLength(1);
    expect(setWeeks(w, 2).rounds).toEqual([]);
  });

  test("une exception ne touche que son jour ; la retirer rend le programme d'avant", () => {
    for (const p of programmes) {
      const w = toWeekType(p);
      const target = plan("c", "a", "b");
      const before = seen(p);
      const after = seen(write(p, setException(w, p.weeks, "mer", target)));
      expect(after.slice(0, -1)).toEqual(before.slice(0, -1));
      expect(after.at(-1)!.doses).toEqual(before.at(-1)!.doses);
      expect(after.at(-1)!.days).toEqual({ ...before.at(-1)!.days, mer: target });
      const cleared = clearException(setException(w, 1, "mer", target), 1, "mer");
      expect(daysOfWeek(cleared, 1).mer).toEqual(w.type.mer);
    }
  });

  test("changer la semaine type laisse les exceptions et les autres jours", () => {
    for (const p of programmes) {
      const w = toWeekType(p);
      const target = plan("c", "a", "b");
      const kept = new Set(w.exceptions.filter((e) => e.day === "jeu").map((e) => e.week));
      const before = seen(p);
      seen(write(p, setTypeDay(w, "jeu", target))).forEach((week, i) => {
        const jeu = kept.has(i + 1) ? before[i]!.days.jeu : target;
        expect(week.doses).toEqual(before[i]!.doses);
        expect({ ...week.days, jeu }).toEqual({ ...before[i]!.days, jeu });
        expect(week.days.jeu).toEqual(jeu);
      });
    }
  });

  const base: Programme = {
    ...draw(1),
    weeks: 4,
    blocks: [{ weeks: 4, days: { lun: plan("a"), jeu: plan("b") }, changes: [] }],
    tests: [{ week: 4, day: "lun", repere: "t" }],
  };

  test("un programme simple n'a pas d'exception ; une seule semaine modifiée donne trois blocs", () => {
    const w = toWeekType(base);
    expect(w.exceptions).toEqual([]);
    const next = fromWeekType(setException(w, 2, "lun", { items: [] }));
    expect(next.blocks.map((b) => b.weeks)).toEqual([1, 1, 2]);
    expect(next.blocks[1]!.days).toEqual({ jeu: plan("b") });
  });

  test("raccourcir : ce qui dépasse est nommé, puis retiré", () => {
    const w = setDoseFrom(
      setException(toWeekType(base), 3, "lun", plan("c")),
      {
        week: 4,
        seance: "a",
        step: "s1",
      },
      { sets: 3 },
    );
    const lost = beyond(w, 2);
    expect([lost.exceptions.length, lost.changes.length, lost.tests.length]).toEqual([1, 1, 1]);
    expect(setWeeks(w, 2)).toMatchObject({ weeks: 2, exceptions: [], changes: [], tests: [] });
  });

  test("une dose vaut dès sa semaine, jusqu'au changement suivant ; jamais en semaine 1", () => {
    const w = toWeekType(base);
    const at = (week: number) => ({ week, seance: "a", step: "s1" });
    expect(setDoseFrom(w, at(1), { sets: 9 })).toBe(w);
    const two = setDoseFrom(setDoseFrom(w, at(4), { sets: 4 }), at(2), { sets: 2 });
    const sets = (x: WeekType) => seen(write(base, x)).map((s) => s.doses.a!.s1!.sets);
    expect(sets(two)).toEqual([1, 2, 2, 4]);
    expect(sets(removeDoseFrom(two, at(2)))).toEqual([1, 1, 1, 4]);
  });

  test("ce qui change une semaine : ses jours, ses doses, ses tests, rien d'autre", () => {
    const target = { week: 3, seance: "a", step: "s1" };
    const w = setDoseFrom(setException(toWeekType(base), 2, "lun", plan("c")), target, { sets: 3 });
    expect(changesOf(w, 1)).toEqual({ days: [], doses: [], tests: [] });
    expect(changesOf(w, 2).days).toEqual([{ week: 2, day: "lun", plan: plan("c") }]);
    expect(changesOf(w, 3).doses).toEqual([{ ...target, dose: { sets: 3 } }]);
    expect(changesOf(w, 4).tests).toEqual(base.tests);
  });

  test("suite : changer la semaine type laisse les semaines commencées telles quelles", () => {
    const w = toWeekType(base);
    const next = setTypeDay(w, "lun", plan("c"), 3);
    expect([1, 2, 3, 4].map((n) => daysOfWeek(next, n).lun)).toEqual([
      plan("a"),
      plan("a"),
      plan("c"),
      plan("c"),
    ]);
  });
});

describe("changer une semaine seule ou les suivantes", () => {
  const t = { seance: "a", step: "s1" };
  const d = (sets: number, reps: number) => ({ sets, reps });
  const base = d(3, 8);
  const six: WeekType = {
    weeks: 6,
    type: { lun: plan("a"), jeu: plan("b") },
    exceptions: [],
    changes: [{ ...t, week: 4, dose: d(4, 8) }],
    rounds: [],
    tests: [
      { week: 5, day: "mar", repere: "x" },
      { week: 6, day: "lun", repere: "t" },
    ],
  };
  const doses = (w: WeekType) => w.changes.map((c) => [c.week, c.dose.sets, c.dose.reps]);
  /** La dose de `t`, semaine par semaine, telle que le programme la résout. */
  const each = (w: WeekType) => {
    let now = base as DoseChange["dose"];
    return Array.from({ length: w.weeks }, (_, i) => {
      for (const c of w.changes) if (c.week === i + 1 && c.step === t.step) now = c.dose;
      return `${now.sets}×${now.reps}`;
    });
  };

  test("une dose sur une seule semaine : la suivante reprend la sienne", () => {
    const one = setDoseSpan(six, t, { from: 2, to: 2 }, d(3, 9), base);
    expect(doses(one)).toEqual([
      [2, 3, 9],
      [3, 3, 8],
      [4, 4, 8],
    ]);
    expect(doses(setDoseSpan(one, t, { from: 2, to: 2 }, d(3, 8), base))).toEqual([[4, 4, 8]]);
  });

  test("une dose jusqu'au bout remplace les changements suivants", () => {
    expect(doses(setDoseSpan(six, t, { from: 2, to: 6 }, d(3, 9), base))).toEqual([[2, 3, 9]]);
  });

  test("la semaine 1 seule se change aussi", () => {
    expect(doses(setDoseSpan(six, t, { from: 1, to: 1 }, d(3, 9), base))).toEqual([
      [1, 3, 9],
      [2, 3, 8],
      [4, 4, 8],
    ]);
  });

  test("les autres étapes ne bougent pas ; sans dose de départ, rien n'est inventé", () => {
    const other = { ...t, step: "s2", week: 3, dose: d(2, 5) };
    const w = { ...six, changes: [other, ...six.changes] };
    const next = setDoseSpan(w, t, { from: 2, to: 2 }, d(3, 9), undefined);
    expect(next.changes).toContainEqual(other);
    expect(doses({ ...next, changes: next.changes.filter((c) => c.step === "s1") })).toEqual([
      [2, 3, 9],
      [4, 4, 8],
    ]);
  });

  test("les tours suivent la même règle", () => {
    const w = setRoundsSpan(six, t, { from: 2, to: 3 }, 5, 4);
    expect(w.rounds).toEqual([
      { ...t, week: 2, count: 5 },
      { ...t, week: 4, count: 4 },
    ]);
    expect(setRoundsSpan(w, t, { from: 2, to: 3 }, 4, 4).rounds).toEqual([]);
  });

  test("un jour change de la semaine 3 à la fin", () => {
    const w = setDaySpan(six, "lun", { from: 3, to: 6 }, plan("c"));
    expect([1, 2, 3, 4, 5, 6].map((n) => daysOfWeek(w, n).lun)).toEqual([
      ...Array<DayPlan>(2).fill(plan("a")),
      ...Array<DayPlan>(4).fill(plan("c")),
    ]);
    expect([1, 6].map((n) => daysOfWeek(w, n).jeu)).toEqual([plan("b"), plan("b")]);
    const all = setDaySpan(w, "lun", { from: 1, to: 6 }, plan("b"));
    expect(all).toMatchObject({ type: { lun: plan("b") }, exceptions: [] });
    expect(daysOfWeek(setDaySpan(all, "lun", { from: 1, to: 6 }, { items: [] }), 2)).toEqual({
      jeu: plan("b"),
    });
  });

  test("une semaine de plus : l'avant-dernière en double, la dernière garde ses tests", () => {
    const w = setException(
      setDoseSpan(setException(six, 6, "lun", plan("b")), t, { from: 5, to: 5 }, d(5, 8), base),
      5,
      "lun",
      plan("c"),
    );
    const next = addWeek(w);
    expect(next.weeks).toBe(7);
    expect([5, 6, 7].map((n) => daysOfWeek(next, n).lun)).toEqual([
      plan("c"),
      plan("c"),
      plan("b"),
    ]);
    expect(each(next)).toEqual(["3×8", "3×8", "3×8", "4×8", "5×8", "5×8", "4×8"]);
    expect(next.tests.map((x) => [x.week, x.repere])).toEqual([
      [5, "x"],
      [7, "t"],
    ]);
  });

  test("une semaine de moins : l'avant-dernière part avec ses tests, la dernière garde sa dose", () => {
    const w = setRoundsSpan(
      setException(setDoseSpan(six, t, { from: 5, to: 6 }, d(5, 8), base), 6, "lun", plan("c")),
      t,
      { from: 5, to: 6 },
      5,
      4,
    );
    const { plan: next, lostTests } = removeWeek(w);
    expect(next.weeks).toBe(5);
    expect(lostTests).toEqual([{ week: 5, day: "mar", repere: "x" }]);
    expect(next.tests).toEqual([{ week: 5, day: "lun", repere: "t" }]);
    expect(each(next)).toEqual(["3×8", "3×8", "3×8", "4×8", "5×8"]);
    expect(next.rounds).toEqual([{ ...t, week: 5, count: 5 }]);
    expect(daysOfWeek(next, 5).lun).toEqual(plan("c"));
    const last = setDoseSpan(w, t, { from: 6, to: 6 }, d(2, 8), base);
    expect(doses(removeWeek(last).plan)).toEqual([
      [4, 4, 8],
      [5, 2, 8],
    ]);
  });

  test("entre 3 et 8 semaines, pas au-delà", () => {
    const eight = { ...six, weeks: 8 };
    const three = { ...six, weeks: 3, changes: [], tests: [] };
    expect(addWeek(eight)).toBe(eight);
    expect(removeWeek(three)).toEqual({ plan: three, lostTests: [] });
    expect(removeWeek(three).plan).toBe(three);
  });
});
