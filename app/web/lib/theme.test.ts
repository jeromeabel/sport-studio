// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { THEME_COLOR, applyTheme, readThemePrefs } from "./theme";

describe("readThemePrefs", () => {
  test("défauts pour null et JSON invalide", () => {
    expect(readThemePrefs(null)).toEqual({ mode: "system" });
    expect(readThemePrefs("pas du json")).toEqual({ mode: "system" });
  });
  test("mode inconnu → défaut ; ancien champ name ignoré", () => {
    expect(readThemePrefs('{"mode":"x"}')).toEqual({ mode: "system" });
    expect(readThemePrefs('{"name":"calme-jour","mode":"dark"}')).toEqual({ mode: "dark" });
    expect(readThemePrefs("null")).toEqual({ mode: "system" });
  });
});

const METAS =
  '<meta name="theme-color" content="#000" media="(prefers-color-scheme: dark)">' +
  '<meta name="theme-color" content="#000" media="(prefers-color-scheme: light)">';
const contents = () =>
  [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => [
    m.getAttribute("content"),
    m.getAttribute("media"),
  ]);

describe("applyTheme", () => {
  test("pose data-mode, retire un ancien data-theme", () => {
    document.head.innerHTML = METAS;
    const root = document.documentElement;
    root.dataset.theme = "calme-jour";
    applyTheme(root, { mode: "light" }, true);
    expect(root.dataset.theme).toBeUndefined();
    expect(root.dataset.mode).toBe("light");
  });
  test("mode système : chaque meta garde son media et la couleur de son schéma", () => {
    document.head.innerHTML = METAS;
    applyTheme(document.documentElement, { mode: "system" }, true);
    expect(contents()).toEqual([
      ["#120f0c", "(prefers-color-scheme: dark)"],
      ["#f9f6f2", "(prefers-color-scheme: light)"],
    ]);
  });
  test("mode forcé : toutes les metas prennent la couleur du mode, media gardés", () => {
    document.head.innerHTML = METAS;
    applyTheme(document.documentElement, { mode: "dark" }, true);
    expect(contents().map(([c]) => c)).toEqual(["#120f0c", "#120f0c"]);
    applyTheme(document.documentElement, { mode: "light" }, true);
    expect(contents()).toEqual([
      ["#f9f6f2", "(prefers-color-scheme: dark)"],
      ["#f9f6f2", "(prefers-color-scheme: light)"],
    ]);
    applyTheme(document.documentElement, { mode: "system" }, true);
    expect(contents().map(([c]) => c)).toEqual(["#120f0c", "#f9f6f2"]);
  });
  test("mode système : une meta sans media suit le schéma réel du système", () => {
    document.head.innerHTML = '<meta name="theme-color" content="#000">';
    const meta = () => document.querySelector('meta[name="theme-color"]')!.getAttribute("content");
    applyTheme(document.documentElement, { mode: "system" }, true);
    expect(meta()).toBe(THEME_COLOR.dark);
    applyTheme(document.documentElement, { mode: "system" }, false);
    expect(meta()).toBe(THEME_COLOR.light);
    applyTheme(document.documentElement, { mode: "dark" }, false);
    expect(meta()).toBe(THEME_COLOR.dark);
  });
  // Chemins depuis la racine du dépôt (cwd de vitest) : sous jsdom, import.meta.url ne sert pas.
  test("couleurs en hexadécimal sRGB, alignées sur --background de style.css et index.html", () => {
    const css = readFileSync("app/web/style.css", "utf8");
    const hex = [...css.matchAll(/^\s*--background:[^;]+;\s*\/\*\s*(#[0-9a-f]{6})\s*\*\//gm)].map(
      (m) => m[1],
    );
    expect(hex[0]).toBe(THEME_COLOR.dark);
    expect(hex.slice(1)).toEqual([THEME_COLOR.light, THEME_COLOR.light]);
    const html = readFileSync("index.html", "utf8");
    expect(html).toContain(`content="${THEME_COLOR.dark}" media="(prefers-color-scheme: dark)"`);
    expect(html).toContain(`content="${THEME_COLOR.light}" media="(prefers-color-scheme: light)"`);
    for (const c of Object.values(THEME_COLOR)) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });
});
