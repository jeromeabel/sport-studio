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
  toWeekType,
  type WeekType,
  changesOf,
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
