import { describe, expect, it } from "vitest";
import { doseParts, extraDetail, gesturesOf, guideOf } from "./guide.ts";

describe("guideOf", () => {
  it("range les consignes par moment", () => {
    const g = guideOf([
      "Départ : debout, un élastique sous les pieds",
      "Pieds : écartés comme les hanches",
      "Jambes : genoux un peu pliés",
      "Dos : plat, immobile",
      "Geste : tirer les coudes vers l'arrière",
      "Souffle : souffler en tirant",
    ]);
    expect(g).toEqual({
      place: [
        "Debout, un élastique sous les pieds",
        "Pieds écartés comme les hanches",
        "Genoux un peu pliés",
      ],
      move: ["Tirer les coudes vers l'arrière"],
      check: [
        { word: "Dos", text: "Plat, immobile" },
        { word: "Souffle", text: "Souffler en tirant" },
      ],
      other: [],
    });
  });

  it("garde le mot quand la phrase ne se suffit pas", () => {
    expect(guideOf(["Jambes : celle de derrière reste tendue"]).place).toEqual([
      "Jambes : celle de derrière reste tendue",
    ]);
  });

  it("laisse entière une consigne sans mot", () => {
    expect(guideOf(["Lentement"]).other).toEqual(["Lentement"]);
  });
});

describe("doseParts", () => {
  it("dit chaque partie de la dose", () => {
    expect(doseParts({ sets: 3, reps: [8, 10], rest: 45 }).map((p) => p.text)).toEqual([
      "3 séries",
      "8 à 10 fois",
      "45 s de repos",
    ]);
    expect(doseParts({ sets: 1, hold: 90, side: true }).map((p) => p.text)).toEqual([
      "1 min 30",
      "de chaque côté",
    ]);
    expect(doseParts(undefined)).toEqual([]);
  });
});

describe("extraDetail", () => {
  it("retire la dose, déjà en icônes", () => {
    expect(extraDetail("genou au sol · 30 s / côté", { hold: 30, side: true })).toBe(
      "Genou au sol",
    );
    expect(extraDetail("10 rép.", { reps: 10 })).toBe("");
  });
  it("sans dose structurée, garde tout", () => {
    expect(extraDetail("5 min tranquille", undefined)).toBe("5 min tranquille");
  });
});

describe("extraDetail, dose suivie d'une virgule", () => {
  it("garde la consigne, sans la dose", () => {
    expect(extraDetail("1 min, un pied après l'autre, sans sauter", { duration: 60 })).toBe(
      "Un pied après l'autre, sans sauter",
    );
  });
});

describe("gesturesOf", () => {
  const postures = [
    { image: "a.png", label: "Balancier" },
    { image: "b.png", label: "Balancier" },
    { image: "c.png", label: "Plus facile" },
  ];
  it("un geste numéroté prend les images à son nom, dans l'ordre", () => {
    expect(gesturesOf(["1. Balancier : bras derrière, puis devant"], postures).gestures).toEqual([
      { label: "Balancier", text: "Bras derrière, puis devant", images: ["a.png", "b.png"] },
    ]);
  });
  it("ligne sans numéro ou sans image : reste une variante", () => {
    const lines = ["Plus facile : assis", "2. Tirage : bras devant"];
    expect(gesturesOf(lines, postures)).toEqual({ gestures: [], variants: lines });
  });
});
