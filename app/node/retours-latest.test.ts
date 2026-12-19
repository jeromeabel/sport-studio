import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { latestRetours } from "./retours.ts";

let base: string;
beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "retours-"));
});
afterEach(() => rm(base, { recursive: true, force: true }));

async function doc(name: string, seconds: number) {
  await mkdir(join(base, name));
  const file = join(base, name, "questions.json");
  await writeFile(file, "{}");
  await utimes(file, seconds, seconds);
}

test("deux documents du même jour : le dernier écrit, pas l'ordre alphabétique", async () => {
  await doc("2026-01-02-maquettes", 100);
  await doc("2026-01-02-analyse", 200);
  expect(await latestRetours(base)).toBe("2026-01-02-analyse");
});

test("la date du nom passe avant la date du fichier", async () => {
  await doc("2026-01-03-recent", 100);
  await doc("2026-01-02-retouche", 200);
  expect(await latestRetours(base)).toBe("2026-01-03-recent");
});

test("aucun document : rien", async () => {
  expect(await latestRetours(join(base, "absent"))).toBeUndefined();
});
