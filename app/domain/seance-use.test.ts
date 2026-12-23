import { describe, expect, test } from "vitest";
import { seanceUse } from "./seance-use";

const programme = (start: string, weeks: number, slug: string) => ({
  start,
  weeks,
  blocks: [{ weeks, days: { lun: { items: [{ seance: slug }] } }, changes: [] }],
});
const use = (s: object, programmes: ReturnType<typeof programme>[], today = "2026-03-10") =>
  seanceUse({ slug: "haut", ...s }, programmes, today);

describe("seanceUse", () => {
  test("programme en cours ou à venir", () => {
    expect(use({}, [programme("2026-03-02", 2, "haut")])).toBe("programme");
    expect(use({}, [programme("2026-04-06", 2, "haut")])).toBe("programme");
  });
  test("le programme finit le lundi qui suit sa dernière semaine", () => {
    const p = [programme("2026-03-02", 2, "haut")];
    expect(use({}, p, "2026-03-15")).toBe("programme");
    expect(use({}, p, "2026-03-16")).toBe("past");
  });
  test("un vieux programme ne rend pas ancienne une séance reprise", () => {
    expect(use({}, [programme("2026-01-05", 2, "haut"), programme("2026-03-02", 2, "haut")])).toBe(
      "programme",
    );
  });
  test("jamais programmée ; échauffement du bilan", () => {
    expect(use({}, [programme("2026-03-02", 2, "bas")])).toBe("never");
    expect(use({ depart: true }, [])).toBe("never");
  });
  test("pause et petit plus : toujours en tête", () => {
    expect(use({ quick: true }, [])).toBe("programme");
    expect(use({ daily: true }, [programme("2026-01-05", 1, "haut")])).toBe("programme");
  });
});
