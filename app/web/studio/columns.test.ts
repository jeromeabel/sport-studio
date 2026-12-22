// @vitest-environment jsdom
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_COLUMNS, fitColumns, readColumns, useColumns } from "./columns";

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
});

describe("fitColumns", () => {
  it("donne les largeurs voulues quand tout tient", () => {
    expect(fitColumns(1440, DEFAULT_COLUMNS)).toEqual({
      left: 288,
      right: 372,
      centre: 780,
      leftOver: false,
      rightOver: false,
    });
  });
  it("garde 620 px au centre : la droite se resserre, puis la gauche", () => {
    expect(fitColumns(1200, DEFAULT_COLUMNS)).toMatchObject({ left: 288, right: 292, centre: 620 });
    expect(fitColumns(1110, DEFAULT_COLUMNS)).toMatchObject({ left: 226, right: 264, centre: 620 });
  });
  it("passe la droite par-dessus, puis la gauche", () => {
    expect(fitColumns(1000, DEFAULT_COLUMNS)).toMatchObject({
      left: 288,
      right: 40,
      leftOver: false,
      rightOver: true,
    });
    expect(fitColumns(870, DEFAULT_COLUMNS)).toMatchObject({
      left: 40,
      right: 40,
      leftOver: true,
      rightOver: true,
    });
  });
  it("laisse une bande de 40 px à une colonne masquée", () => {
    expect(
      fitColumns(1280, { ...DEFAULT_COLUMNS, leftHidden: true, rightHidden: true }),
    ).toMatchObject({ left: 40, right: 40, centre: 1200 });
  });
});

describe("readColumns", () => {
  it("revient aux défauts si la valeur est illisible, borne les largeurs", () => {
    expect(readColumns("{oups")).toEqual(DEFAULT_COLUMNS);
    expect(readColumns('{"left":9999,"right":"x"}')).toEqual({ ...DEFAULT_COLUMNS, left: 420 });
  });
});

describe("useColumns", () => {
  it("retient la largeur, sans descendre le centre sous 620 px", () => {
    const c = useColumns();
    c.total = 1280;
    c.resize("right", 640);
    expect(c.fitted.centre).toBe(620);
    expect(readColumns(localStorage.getItem("studio-colonnes")).right).toBe(372);
    c.reset("right");
    c.resize("left", 100);
    expect(c.prefs.left).toBe(220);
  });
  it("ne change pas la préférence quand la fenêtre est étroite", () => {
    const c = useColumns();
    c.total = 1000;
    expect(c.shown("right")).toBe(false);
    c.toggle("right");
    expect(c.shown("right")).toBe(true);
    expect(c.prefs.rightHidden).toBe(false);
    c.total = 1440;
    expect(c.shown("right")).toBe(true);
  });
  it("prête la droite masquée le temps d'un remplacement", () => {
    const c = useColumns();
    c.toggle("right");
    expect(c.shown("right")).toBe(false);
    c.lendRight();
    expect(c.shown("right")).toBe(true);
    c.giveBackRight();
    expect(c.shown("right")).toBe(false);
    expect(c.prefs.rightHidden).toBe(true);
  });
});
