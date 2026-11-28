import { describe, expect, test } from "vitest";
import { conseilLines, type ConseilPrefs } from "./conseil-lines.ts";
import type { Bundle } from "./bundle.ts";

type C = Bundle["conseils"][number];
const c = (id: string, source: C["source"], date: string, anchor: C["anchor"]): C => ({
  id,
  source,
  date,
  anchor,
  text: `texte ${id}`,
});
const ALL: ConseilPrefs = { all: true, moi: true, soignant: true, coach: true };
const pompe = { exercice: "pompe" };

describe("conseilLines", () => {
  test("ancre exacte : une ancre séance n'apparaît pas pour un exercice du même slug", () => {
    const list = [
      c("a", "moi", "2026-11-01", { seance: "pompe" }),
      c("b", "moi", "2026-11-01", pompe),
    ];
    expect(conseilLines(list, pompe, ALL, { max: 5 }).map((l) => l.id)).toEqual(["b"]);
  });

  test("tri : soignant, moi, coach, puis date décroissante", () => {
    const list = [
      c("coach", "coach", "2026-11-20", pompe),
      c("moi-vieux", "moi", "2026-10-01", pompe),
      c("moi-recent", "moi", "2026-11-10", pompe),
      c("soignant", "soignant", "2026-09-01", pompe),
    ];
    expect(conseilLines(list, pompe, ALL, { max: 9 }).map((l) => l.id)).toEqual([
      "soignant",
      "moi-recent",
      "moi-vieux",
      "coach",
    ]);
  });

  test("coupe à 2 après réglages : une source coupée ne prend pas de place", () => {
    const list = [
      c("s1", "soignant", "2026-11-03", pompe),
      c("s2", "soignant", "2026-11-02", pompe),
      c("m", "moi", "2026-11-01", pompe),
    ];
    const prefs = { ...ALL, soignant: false };
    expect(conseilLines(list, pompe, prefs, { max: 2 }).map((l) => l.id)).toEqual(["m"]);
    expect(conseilLines(list, pompe, ALL, { max: 2 }).map((l) => l.id)).toEqual(["s1", "s2"]);
  });

  test("caution retire coach, garde soignant", () => {
    const list = [c("k", "coach", "2026-11-01", pompe), c("s", "soignant", "2026-11-01", pompe)];
    expect(conseilLines(list, pompe, ALL, { max: 2, caution: true }).map((l) => l.id)).toEqual([
      "s",
    ]);
  });

  test("all: false : aucune ligne", () => {
    const list = [c("s", "soignant", "2026-11-01", pompe)];
    expect(conseilLines(list, pompe, { ...ALL, all: false }, { max: 2 })).toEqual([]);
  });

  test("préfixes", () => {
    const list = [
      c("s", "soignant", "2026-11-20", pompe),
      c("m", "moi", "2026-11-01", pompe),
      c("k", "coach", "2026-11-01", pompe),
    ];
    expect(conseilLines(list, pompe, ALL, { max: 3 }).map((l) => l.prefix)).toEqual([
      "Soignant · 20/11",
      "Moi",
      "Coach",
    ]);
  });
});
