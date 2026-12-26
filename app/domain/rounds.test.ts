import { describe, expect, test } from "vitest";
import { bundleFixture } from "../test/fixtures/bundle.ts";
import type { Bundle } from "./bundle.ts";
import { estimateMinutes } from "./minutes.ts";
import {
  PREP_SECONDS,
  addRound,
  buildPlan,
  createPlayer,
  exerciseAt,
  reducePlayer,
  remainingSeconds,
  toSeanceEntry,
  unrollRounds,
  type PlayerEvent,
  type PlayerState,
} from "./player.ts";
import { leftText, roundView, roundsLeft, roundsText, workText } from "./rounds.ts";
import { SeanceFrontmatter } from "./schema.ts";

const SEC = 1000;
const T0 = 0;

/** Un échauffement, puis deux tours de : jab 30 s, planche 20 s par côté. */
const phases: Bundle["seances"][number]["phases"] = [
  { title: "Échauffement", steps: [{ id: "chaud", label: "Montées", dose: { reps: 10 } }] },
  {
    title: "Corps",
    rounds: { count: 2, between: 15, rest: 60 },
    steps: [
      { id: "jab", label: "Jab", dose: { duration: 30 } },
      { id: "cote", label: "Planche de côté", dose: { hold: 20, side: true } },
    ],
  },
];
const bundle: Bundle = {
  ...bundleFixture,
  programme: null,
  seances: [{ slug: "tours", title: "Tours", phases }],
};
const base = buildPlan({ bundle, seance: "tours", day: "lun", week: null, adjustments: [] });
const plan = unrollRounds(base);
const kinds = (i: number) => plan[i]!.segments.map((s) => s.kind);

/** Séance jouée au temps : chaque segment minuté va au bout, jusqu'à l'étape voulue. */
function playTo(stepIndex: number): { s: PlayerState; now: number } {
  let now = T0;
  let s = createPlayer(plan, now);
  for (let i = 0; i < 200 && s.stepIndex < stepIndex; i++) {
    if (s.timer && "endsAt" in s.timer) {
      now = s.timer.endsAt;
      s = reducePlayer(plan, s, { type: "tick", now });
    } else s = reducePlayer(plan, s, { type: "primary", now });
  }
  return { s, now };
}
const send = (s: PlayerState, e: PlayerEvent) => reducePlayer(plan, s, e);

describe("tours fixés par la semaine", () => {
  const programme = {
    ...bundleFixture.programme!,
    schedule: bundleFixture.programme!.schedule.map((w) =>
      w.week === 2 ? { ...w, rounds: { tours: { jab: 4 } } } : w,
    ),
  };
  const at = (week: number | null) =>
    buildPlan({
      bundle: { ...bundle, programme },
      seance: "tours",
      day: "lun",
      week,
      adjustments: [],
    });
  test("semaine à quatre tours : le plan les porte, le lecteur les déroule", () => {
    expect(at(2).map((p) => p.rounds?.count)).toEqual([undefined, 4, 4]);
    expect(unrollRounds(at(2)).filter((p) => p.step.id === "jab")).toHaveLength(4);
  });
  test("semaine sans tours fixés, ou sans programme : ceux de la séance", () => {
    expect(at(1)[1]!.rounds?.count).toBe(2);
    expect(at(null)[1]!.rounds?.count).toBe(2);
  });
});

describe("schéma d'une phase en tours", () => {
  const parse = (step: object, rounds: object = { count: 2 }) =>
    SeanceFrontmatter.safeParse({
      title: "Tours",
      phases: [{ title: "Corps", rounds, steps: [{ id: "abc123", label: "A", ...step }] }],
    }).success;

  test("un temps est demandé, sans séries", () => {
    expect(parse({ dose: { duration: 30 } })).toBe(true);
    expect(parse({ dose: { hold: 30, side: true } })).toBe(true);
    expect(parse({ dose: { reps: 10 } })).toBe(false);
    expect(parse({ dose: { duration: 30, sets: 2 } })).toBe(false);
    expect(parse({})).toBe(false);
  });

  test("au moins un tour, rien d'inconnu", () => {
    expect(parse({ dose: { duration: 30 } }, { count: 0 })).toBe(false);
    expect(parse({ dose: { duration: 30 } }, { count: 2, pause: 3 })).toBe(false);
  });
});

describe("unrollRounds", () => {
  test("un passage par exercice et par tour ; les autres phases ne changent pas", () => {
    expect(base).toHaveLength(3);
    expect(plan.map((p) => p.step.id)).toEqual(["chaud", "jab", "cote", "jab", "cote"]);
    expect(plan[0]).toEqual(base[0]);
    expect(plan[3]!.round).toEqual({ n: 2, of: 2, index: 0, size: 2 });
  });

  test("un seul « Démarrer » ; la pause précède l'exercice", () => {
    expect(plan[1]!.segments.slice(0, 2)).toEqual([
      { kind: "start" },
      { kind: "prep", seconds: PREP_SECONDS },
    ]);
    expect(plan[2]!.segments[0]).toEqual({ kind: "rest", seconds: 15 });
    expect(plan[3]!.segments[0]).toEqual({ kind: "rest", seconds: 60 });
    expect(kinds(2)).toEqual(["rest", "work", "switch", "work"]);
  });

  test("sans pause, les exercices se suivent directement", () => {
    const p = base.map((x) => (x.rounds ? { ...x, rounds: { ...x.rounds, between: 0 } } : x));
    expect(unrollRounds(p)[2]!.segments[0]!.kind).toBe("work");
  });

  test("les tours s'enchaînent seuls jusqu'à la fin", () => {
    const { s } = playTo(plan.length);
    expect(s.stepIndex).toBe(plan.length);
  });
});

describe("exerciseAt", () => {
  test("un exercice refait à chaque tour compte une fois", () => {
    expect([0, 1, 2, 3, 4, 5].map((i) => exerciseAt(plan, i).n)).toEqual([1, 2, 3, 2, 3, 3]);
    expect(exerciseAt(plan, 0).of).toBe(3);
  });
});

describe("journal", () => {
  const entry = (s: PlayerState, now: number, stopped = false) =>
    toSeanceEntry(plan, s, {
      id: "e",
      seance: "tours",
      date: "2026-11-23",
      now,
      ...(stopped && { stopped }),
    });

  test("un journal par exercice, les tours comptés comme des séries", () => {
    const { s, now } = playTo(plan.length);
    const e = entry(s, now);
    expect(e.steps.map((x) => x.id)).toEqual(["chaud", "jab", "cote"]);
    expect(e.steps[1]).toMatchObject({
      state: "done",
      planned: { duration: 30, sets: 2 },
      done: { duration: 30, sets: 2 },
    });
  });

  test("arrêtée au deuxième tour : un tour fait ; trois exercices prévus", () => {
    const { s, now } = playTo(3);
    const e = entry(s, now, true);
    expect(e.plannedSteps).toBe(3);
    expect(e.steps[1]).toMatchObject({ state: "done", done: { sets: 1 }, planned: { sets: 2 } });
  });

  test("passé une fois sur deux : fait, avec un tour ; jamais fait : passé", () => {
    let { s, now } = playTo(1);
    s = send(s, { type: "skip", now });
    expect(entry(s, now, true).steps[1]).toMatchObject({ state: "skipped" });
    for (; s.stepIndex < plan.length;) {
      if (s.timer && "endsAt" in s.timer) now = s.timer.endsAt;
      s = send(s, { type: s.timer ? "tick" : "primary", now });
    }
    expect(entry(s, now).steps[1]).toMatchObject({ state: "done", done: { sets: 1 } });
  });

  test("la note d'un exercice vaut pour tous ses tours", () => {
    const { s, now } = playTo(3);
    const noted = send(s, { type: "note", now, step: 3, note: { note: "Bien" } });
    expect(noted.notes?.map((n) => n?.note ?? null)).toEqual([null, "Bien", null, "Bien", null]);
    expect(entry(noted, now, true).steps[1]).toMatchObject({ note: "Bien" });
  });
});

describe("addRound : un tour de plus, sur le moment", () => {
  const run = (p: typeof plan, s: PlayerState, now: number) => {
    for (; s.stepIndex < p.length;) {
      if (s.timer && "endsAt" in s.timer) now = s.timer.endsAt;
      s = reducePlayer(p, s, { type: s.timer ? "tick" : "primary", now });
    }
    return { s, now };
  };

  test("le tour s'ajoute à la fin de la phase, l'exercice et le minuteur en cours ne bougent pas", () => {
    const { s } = playTo(2);
    const next = addRound(plan, s);
    expect(next.plan.map((p) => p.step.id)).toEqual([
      "chaud",
      ...["jab", "cote"],
      ...["jab", "cote"],
      ...["jab", "cote"],
    ]);
    expect(next.plan.map((p) => p.round && [p.round.n, p.round.of])).toEqual([
      undefined,
      ...[1, 1, 2, 2, 3, 3].map((n) => [n, 3]),
    ]);
    expect(next.state).toMatchObject({ stepIndex: 2, segmentIndex: s.segmentIndex });
    expect(next.state.timer).toEqual(s.timer);
    expect(next.state.setsDone).toEqual([...s.setsDone, 0, 0]);
    expect(next.state.skipped).toHaveLength(7);
  });

  test("ce qui suit la phase reste après, avec ce qui en est noté", () => {
    const tail = { ...plan[0]!, step: { ...plan[0]!.step, id: "fin" } };
    const long = [...plan, tail];
    const s = { ...createPlayer(long, T0), stepIndex: 1 };
    s.notes = [null, { note: "Bien" }, null, { note: "Bien" }, null, { note: "Fin" }];
    const next = addRound(long, s);
    expect(next.plan.map((p) => p.step.id).slice(-3)).toEqual(["jab", "cote", "fin"]);
    expect(next.state.notes?.slice(-3)).toEqual([{ note: "Bien" }, null, { note: "Fin" }]);
  });

  test("après un tour unique : la pause entre deux tours, pas un nouveau « Démarrer »", () => {
    const one = unrollRounds(
      base.map((x) => (x.rounds ? { ...x, rounds: { ...x.rounds, count: 1 } } : x)),
    );
    const next = addRound(one, { ...createPlayer(one, T0), stepIndex: 1 });
    expect(next.plan[3]!.segments.map((g) => g.kind)).toEqual(["rest", "work"]);
    expect(next.plan[3]!.segments[0]).toEqual({ kind: "rest", seconds: 60 });
  });

  test("hors d'une phase en tours : rien ne change", () => {
    const { s } = playTo(0);
    expect(addRound(plan, s)).toEqual({ plan, state: s });
  });

  test("journal : le prévu reste le prévu, le tour en plus est compté", () => {
    const { s, now } = playTo(2);
    const next = addRound(plan, s);
    const end = run(next.plan, next.state, now);
    const e = toSeanceEntry(next.plan, end.s, {
      id: "e",
      seance: "tours",
      date: "2026-11-23",
      now: end.now,
    });
    expect(e.steps[1]).toMatchObject({ planned: { sets: 2 }, done: { sets: 3 } });
  });
});

describe("textes et vue", () => {
  test("roundsText", () => {
    expect(roundsText(undefined)).toBe("");
    expect(roundsText({ count: 6, between: 15, rest: 60 })).toBe(
      "6 tours · 15 s entre deux exercices · 1 min entre deux tours",
    );
    expect(roundsText({ count: 1, between: 0, rest: 60 })).toBe("1 tour");
  });

  test("workText : le temps d'un passage, deux côtés dits", () => {
    expect(workText(plan[1]!)).toBe("30 s");
    expect(workText(plan[2]!)).toBe("2 × 20 s");
  });

  test("roundView : tour, fait / en cours / à venir ; rien hors des tours", () => {
    expect(roundView(plan, playTo(0).s)).toBeNull();
    const v = roundView(plan, playTo(4).s)!;
    expect([v.n, v.of]).toEqual([2, 2]);
    expect(v.items.map((x) => [x.at, x.state])).toEqual([
      [3, "done"],
      [4, "now"],
    ]);
  });

  test("roundsLeft : le segment en cours compte pour ce qu'il en reste", () => {
    const { s, now } = playTo(4); // pause de 15 s avant les deux côtés
    const work = plan[4]!.segments.reduce((t, g) => t + ("seconds" in g ? g.seconds : 0), 0);
    expect(roundsLeft(plan, s, remainingSeconds(s, now))).toBe(work);
    expect(roundsLeft(plan, s, remainingSeconds(s, now + 5 * SEC))).toBe(work - 5);
  });

  test("leftText", () => {
    expect(leftText(59)).toBe("moins d'une minute");
    expect(leftText(61)).toBe("reste 2 min");
  });
});

describe("estimateMinutes", () => {
  test("les tours et leurs pauses comptent", () => {
    const only = (count: number) =>
      estimateMinutes({ phases: [{ ...phases[1]!, rounds: { count, between: 15, rest: 60 } }] });
    // Un tour : 30 + 15 + 40 = 85 s ; dix tours : 850 s + 9 × 60 s.
    expect(only(1)).toBe(2);
    expect(only(10)).toBeGreaterThanOrEqual(24);
  });
});
