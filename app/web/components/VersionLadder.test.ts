// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import type { Repere } from "../../domain/reperes";
import { makeDb } from "../db";
import { appDeps } from "../stores/app";
import VersionLadder from "./VersionLadder.vue";

appDeps.db = makeDb(crypto.randomUUID());
const ladder = (n: number): Repere & { kind: "palier" } => ({
  slug: "demo-version",
  kind: "palier",
  label: "Version",
  how: ["Une consigne."],
  every: 1,
  order: 1,
  paliers: Array.from({ length: n }, (_, i) => `Version ${i + 1}`),
  images: Array.from({ length: n }, (_, i) => `v${i + 1}.png`),
});

let w: VueWrapper;
/** Monte l'échelle avec un v-model branché sur ses props (le premier choix part au montage). */
async function show(n: number, current: number | null) {
  w = mount(VersionLadder, {
    props: {
      repere: ladder(n),
      current,
      modelValue: null,
      "onUpdate:modelValue": (v: number | null) => w?.setProps({ modelValue: v }),
    },
    attachTo: document.body,
  });
  const first = w.emitted<[number | null]>("update:modelValue")?.[0];
  if (first) await w.setProps({ modelValue: first[0] });
}
const rows = () => w.findAll("[data-testid=ladder-row]");
const selected = () => rows().filter((r) => r.attributes("aria-pressed") === "true");

afterEach(() => w?.unmount());

describe("échelle des versions", () => {
  test("une version par ligne, numérotée, du plus simple au plus dur, bouts nommés", async () => {
    await show(4, null);
    expect(rows().map((r) => r.text())).toEqual([
      expect.stringContaining("Version 1"),
      expect.stringContaining("Version 2"),
      expect.stringContaining("Version 3"),
      expect.stringContaining("Version 4"),
    ]);
    expect(rows()[0]!.text()).toContain("le plus simple");
    expect(rows()[3]!.text()).toContain("le plus dur");
    expect(w.findAll("[data-testid=level-rank]").map((r) => r.text())).toEqual([
      "1",
      "2",
      "3",
      "4",
    ]);
  });

  test("à l'ouverture, la version courante est choisie, avec « La dernière fois »", async () => {
    await show(4, 2);
    expect(selected()).toHaveLength(1);
    expect(selected()[0]!.text()).toContain("Version 2");
    expect(selected()[0]!.text()).toContain("La dernière fois");
    expect(w.emitted("update:modelValue")?.at(-1)).toEqual([2]);
  });

  test("toucher une rangée change le choix et émet la valeur (1-based)", async () => {
    await show(4, 2);
    await rows()[3]!.trigger("click");
    expect(w.emitted("update:modelValue")?.at(-1)).toEqual([4]);
    expect(selected()[0]!.text()).toContain("Version 4");
  });

  test("sans version courante : rien n'est choisi", async () => {
    await show(4, null);
    expect(selected()).toHaveLength(0);
    expect(w.emitted("update:modelValue")).toBeUndefined();
  });

  test("beaucoup de versions : un repli « n versions » qui déplie", async () => {
    await show(10, 6);
    const fold = w.get("[data-testid=ladder-fold]");
    expect(fold.text()).toContain("2 versions");
    expect(rows()).toHaveLength(8);
    await fold.trigger("click");
    expect(rows()).toHaveLength(10);
    expect(w.find("[data-testid=ladder-fold]").exists()).toBe(false);
  });
});

describe("rangées", () => {
  test("même contour partout : la sélection ne change pas la taille ; texte entier, sans ⓘ", async () => {
    await show(4, 2);
    expect(rows().every((r) => r.classes().includes("border-2"))).toBe(true);
    expect(rows().filter((r) => r.classes().includes("border-foreground"))).toHaveLength(1);
    expect(w.find("[data-testid=ladder-info]").exists()).toBe(false);
    expect(w.find(".line-clamp-2").exists()).toBe(false);
  });
});

describe("zone mesurée", () => {
  test("le conteneur de l'échelle est la zone image", async () => {
    await show(4, null);
    expect(w.get("[data-testid=ladder]").attributes("data-stable")).toBe("image");
  });
});
