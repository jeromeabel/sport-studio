import { describe, expect, it } from "vitest";
import {
  effortText,
  kmText,
  ParcoursList,
  readGpx,
  readKm,
  readPassages,
  traceBox,
} from "./parcours";

const lac = {
  id: "lac",
  nom: "Lac",
  km: 5,
  passages: ["Gare", "Lac"],
  trace: [
    [0, 0],
    [10, 5],
  ],
};

describe("ParcoursList", () => {
  it("accepte une liste, refuse doublon, défaut inconnu et lieu hors du tracé", () => {
    expect(ParcoursList.safeParse({ defaut: "lac", parcours: [lac] }).success).toBe(true);
    expect(ParcoursList.safeParse({ parcours: [lac, lac] }).success).toBe(false);
    expect(ParcoursList.safeParse({ defaut: "mer", parcours: [lac] }).success).toBe(false);
    const lieux = [{ nom: "Lac", point: 2 }];
    expect(ParcoursList.safeParse({ parcours: [{ ...lac, lieux }] }).success).toBe(false);
  });
});

describe("textes", () => {
  it("écrit la distance et la durée", () => {
    expect(kmText(6.5)).toBe("6,5 km");
    expect(effortText({ durationMin: 40, distanceKm: 5.25 })).toBe("40 min · 5,25 km");
    expect(effortText({})).toBe("");
  });
  it("lit une distance tapée", () => {
    expect(readKm(" 7,15 km")).toBe(7.15);
    expect(readKm("7.154")).toBe(7.15);
    expect(readKm("")).toBeNull();
    for (const bad of ["0", "abc", "7,", "250", "-3"]) expect(readKm(bad)).toBeUndefined();
  });
  it("lit les passages", () => {
    expect(readPassages("Gare → Lac, Pont\n Gare")).toEqual(["Gare", "Lac", "Pont", "Gare"]);
  });
});

describe("traceBox", () => {
  it("garde les proportions demandées et tout le tracé", () => {
    const b = traceBox(
      [
        [0, 0],
        [10, 40],
      ],
      2,
    );
    expect(b.w / b.h).toBeCloseTo(2);
    expect(b.x).toBeLessThan(0);
    expect(b.y + b.h).toBeGreaterThan(40);
  });
});

describe("readGpx", () => {
  const gpx = (tag: string) =>
    `<gpx><${tag} lat="0" lon="0"/><${tag} lon="0.01" lat="0"><ele>3</ele></${tag}></gpx>`;
  it("mesure un tracé et le ramène en mètres", () => {
    for (const tag of ["trkpt", "rtept"])
      expect(readGpx(gpx(tag))).toEqual({
        km: 1.11,
        trace: [
          [0, 0],
          [1112, 0],
        ],
      });
  });
  it("refuse un fichier sans tracé", () => {
    expect(readGpx("<gpx></gpx>")).toBeNull();
    expect(readGpx("pas du xml")).toBeNull();
  });
});
