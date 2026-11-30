// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { applyTheme, readThemePrefs } from "./theme";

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

describe("applyTheme", () => {
  test("pose data-mode, retire un ancien data-theme, theme-color suit --background", () => {
    document.head.innerHTML = '<meta name="theme-color" content="#000" media="(x)">';
    const root = document.documentElement;
    root.style.setProperty("--background", " #fafafa ");
    root.dataset.theme = "calme-jour";
    applyTheme(root, { mode: "light" });
    expect(root.dataset.theme).toBeUndefined();
    expect(root.dataset.mode).toBe("light");
    const m = document.querySelector('meta[name="theme-color"]')!;
    expect(m.getAttribute("content")).toBe("#fafafa");
    expect(m.hasAttribute("media")).toBe(false);
  });
  test("--background vide : meta inchangée", () => {
    document.head.innerHTML = '<meta name="theme-color" content="#000">';
    const root = document.documentElement;
    root.style.removeProperty("--background");
    applyTheme(root, { mode: "system" });
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute("content")).toBe(
      "#000",
    );
  });
});
