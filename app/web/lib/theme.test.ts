// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { applyTheme, readThemePrefs } from "./theme";

describe("readThemePrefs", () => {
  test("défauts pour null et JSON invalide", () => {
    expect(readThemePrefs(null)).toEqual({ name: "calme", mode: "system" });
    expect(readThemePrefs("pas du json")).toEqual({ name: "calme", mode: "system" });
  });
  test("champ par champ", () => {
    expect(readThemePrefs('{"name":"x","mode":"light"}')).toEqual({ name: "calme", mode: "light" });
    expect(readThemePrefs('{"name":"calme-jour","mode":"dark"}')).toEqual({
      name: "calme-jour",
      mode: "dark",
    });
    expect(readThemePrefs("null")).toEqual({ name: "calme", mode: "system" });
  });
});

describe("applyTheme", () => {
  test("pose data-theme et data-mode, theme-color suit --background", () => {
    document.head.innerHTML = '<meta name="theme-color" content="#000" media="(x)">';
    const root = document.documentElement;
    root.style.setProperty("--background", " #fafafa ");
    applyTheme(root, { name: "calme-jour", mode: "light" });
    expect(root.dataset.theme).toBe("calme-jour");
    expect(root.dataset.mode).toBe("light");
    const m = document.querySelector('meta[name="theme-color"]')!;
    expect(m.getAttribute("content")).toBe("#fafafa");
    expect(m.hasAttribute("media")).toBe(false);
  });
  test("--background vide : meta inchangée", () => {
    document.head.innerHTML = '<meta name="theme-color" content="#000">';
    const root = document.documentElement;
    root.style.removeProperty("--background");
    applyTheme(root, { name: "calme", mode: "system" });
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute("content")).toBe(
      "#000",
    );
  });
});
