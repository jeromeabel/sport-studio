import { describe, expect, test } from "vitest";
import { ddmmyyyy, stripAccents } from "./text";

describe("text", () => {
  test("stripAccents retire les diacritiques, garde la casse", () => {
    expect(stripAccents("Échauffement à l'épaule")).toBe("Echauffement a l'epaule");
  });

  test("ddmmyyyy : AAAA-MM-JJ → JJ/MM/AAAA", () => {
    expect(ddmmyyyy("2026-11-30")).toBe("30/11/2026");
  });
});
