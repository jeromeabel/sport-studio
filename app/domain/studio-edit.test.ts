import { expect, test } from "vitest";
import {
  formatRangeInput,
  newErrors,
  nextImageName,
  parseRangeInput,
  slugify,
} from "./studio-edit.ts";

test("slugify", () => {
  expect(slugify("Pont fessier à une jambe")).toBe("pont-fessier-a-une-jambe");
  expect(slugify("  L'œuf — 2 ")).toBe("l-oeuf-2");
});

test("parseRangeInput accepte nombre, intervalle, vide", () => {
  expect(parseRangeInput("12")).toEqual({ ok: true, value: 12 });
  expect(parseRangeInput("8-12")).toEqual({ ok: true, value: [8, 12] });
  expect(parseRangeInput(" 8 – 12 ")).toEqual({ ok: true, value: [8, 12] });
  expect(parseRangeInput("")).toEqual({ ok: true, value: undefined });
});

test.each(["12-8", "8-8", "0", "abc", "1.5"])("parseRangeInput refuse %s", (text) => {
  const r = parseRangeInput(text);
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error).not.toBe("");
});

test("formatRangeInput", () => {
  expect(formatRangeInput([8, 12])).toBe("8-12");
  expect(formatRangeInput(12)).toBe("12");
  expect(formatRangeInput(undefined)).toBe("");
});

test("nextImageName", () => {
  expect(nextImageName("planche", [])).toBe("planche.png");
  expect(nextImageName("planche", ["planche.png"])).toBe("planche-2.png");
  expect(nextImageName("planche", ["planche.png", "planche-2.png"])).toBe("planche-3.png");
});

test("newErrors", () => {
  expect(newErrors(["a"], ["a", "b"])).toEqual(["b"]);
  expect(newErrors(["a", "b"], ["a"])).toEqual([]);
});

test("newErrors : une erreur déjà là reste connue quand son bloc change de numéro", () => {
  const at = (bloc: number, step = "vieux") =>
    `data/programmes/p.md : bloc ${bloc} : étape renfo/${step} introuvable`;
  expect(newErrors([at(2)], [at(3)])).toEqual([]);
  expect(newErrors([at(2)], [at(3), at(3, "autre")])).toEqual([at(3, "autre")]);
});
