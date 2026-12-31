import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { checkDist, missingPrecache } from "./check-dist.ts";

let dir = "";
afterEach(() => rm(dir, { recursive: true, force: true }));
const make = async () => (dir = await mkdtemp(join(tmpdir(), "dist-")));

describe("checkDist", () => {
  test("repère un fichier qui contient /api/studio", async () => {
    await make();
    await writeFile(join(dir, "a.js"), 'fetch("/api/studio/state")');
    await writeFile(join(dir, "b.js"), "ok");
    expect(await checkDist(dir)).toEqual(["a.js"]);
  });

  test("repère StudioLayout, dans un sous-dossier", async () => {
    await make();
    await mkdir(join(dir, "assets"));
    await writeFile(join(dir, "assets", "c.js"), "const StudioLayout = 1");
    expect(await checkDist(dir)).toEqual(["assets/c.js"]);
  });

  test("vide si rien", async () => {
    await make();
    await writeFile(join(dir, "a.js"), "ok");
    await writeFile(join(dir, "i.png"), Buffer.from([0x89, 0x50]));
    expect(await checkDist(dir)).toEqual([]);
  });
});

describe("missingPrecache", () => {
  const sw = (urls: string[]) =>
    `precacheAndRoute([${urls.map((u) => `{"revision":"x","url":"${u}"}`).join(",")}])`;

  test("rien ne manque quand index.html, js, css et woff2 sont précachés", () => {
    const urls = ["index.html", "assets/i-1.js", "assets/i-2.css", "assets/f-3.woff2"];
    expect(missingPrecache(sw(urls))).toEqual([]);
  });

  test("signale tout ce qui manque (précache réduit aux icônes)", () => {
    const urls = ["icone-citron-192.png", "icone-citron-512.png", "manifest.webmanifest"];
    expect(missingPrecache(sw(urls))).toEqual([
      "index.html",
      "assets/*.js",
      "assets/*.css",
      "assets/*.woff2",
    ]);
  });
});
