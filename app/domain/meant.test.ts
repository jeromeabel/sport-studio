import { expect, test } from "vitest";
import { meantAfterResize, meantUntil } from "./meant.ts";

const keys = ["hausse:marche:mar:s2", "perso:repos:s3", "hausse:marche:mar:s4"];

test("une semaine de plus : la dernière garde ses avis voulus, la copie n'en a pas", () => {
  expect(meantAfterResize(keys, 4, 5)).toEqual([
    "hausse:marche:mar:s2",
    "perso:repos:s3",
    "hausse:marche:mar:s5",
  ]);
});

test("une semaine de moins : ceux de l'avant-dernière partent, la dernière garde les siens", () => {
  expect(meantAfterResize(keys, 4, 3)).toEqual(["hausse:marche:mar:s2", "hausse:marche:mar:s3"]);
});

test("durée inchangée : rien ne bouge", () => {
  expect(meantAfterResize(keys, 4, 4)).toEqual(keys);
});

test("semaine 1 et semaine 10 ne se confondent pas ; une clé sans semaine reste", () => {
  expect(meantUntil(["a:s1", "a:s10", "a"], 1)).toEqual(["a:s1", "a"]);
});
