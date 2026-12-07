import { describe, expect, test } from "vitest";
import { parseDay, parseMonth, parseSeance, parseWeek } from "./print-params";

describe("parseWeek", () => {
  test("entier dans 1..weeks sinon repli", () => {
    expect(parseWeek("3", 4, 1)).toBe(3);
    expect(parseWeek("99", 4, 2)).toBe(2);
    expect(parseWeek("abc", 4, 2)).toBe(2);
    expect(parseWeek("0", 4, 2)).toBe(2);
    expect(parseWeek("2.5", 4, 2)).toBe(2);
    expect(parseWeek(undefined, 4, 2)).toBe(2);
  });
  test("sans programme : null", () => {
    expect(parseWeek("2", null, null)).toBeNull();
  });
});

describe("parseMonth", () => {
  const months = ["2026-11", "2026-12"];
  test("mois valide gardé", () => {
    expect(parseMonth("2026-12", months, "2026-11-05")).toBe("2026-12");
  });
  test("invalide : mois d'aujourd'hui s'il est dans le programme", () => {
    expect(parseMonth("2026-13", months, "2026-12-05")).toBe("2026-12");
  });
  test("invalide : sinon premier mois", () => {
    expect(parseMonth(undefined, months, "2027-03-01")).toBe("2026-11");
  });
  test("aucun mois : null", () => {
    expect(parseMonth("x", [], "2026-11-01")).toBeNull();
  });
});

describe("parseDay", () => {
  test("jour présent gardé, sinon null", () => {
    expect(parseDay("lun", ["lun"])).toBe("lun");
    expect(parseDay("dim", ["lun"])).toBeNull();
    expect(parseDay(undefined, ["lun"])).toBeNull();
  });
});

describe("parseSeance", () => {
  test("chaîne non vide, sinon null", () => {
    expect(parseSeance("renfo")).toBe("renfo");
    expect(parseSeance("")).toBeNull();
    expect(parseSeance(undefined)).toBeNull();
    expect(parseSeance(["a", "b"])).toBeNull();
  });
});
