import { strToU8, zipSync } from "fflate";
import { describe, expect, test } from "vitest";
import { bundleFixture } from "../test/fixtures/bundle.ts";
import type { Bundle } from "./bundle.ts";
import { buildPlan, planEquipment } from "./player.ts";
import { readBundle, summarize } from "./read-bundle.ts";

const PNG = new Uint8Array([137, 80, 78, 71]);

const withPosture: Bundle = {
  ...bundleFixture,
  exos: bundleFixture.exos.map((e) =>
    e.slug === "pompe" ? { ...e, postures: [{ image: "postures/pompe.png", label: "Départ" }] } : e,
  ),
};

const json = (v: unknown) => strToU8(JSON.stringify(v));

const filesOf = (b: Bundle): Record<string, Uint8Array> => ({
  "manifest.json": json(b.manifest),
  "exos.json": json(b.exos),
  "seances.json": json(b.seances),
  "programme.json": json(b.programme),
  "conseils.json": json(b.conseils),
  "postures/pompe.png": PNG,
});

const validFiles = filesOf(withPosture);
const zipOf = (files: Record<string, Uint8Array>) => zipSync(files);
const omit = (files: Record<string, Uint8Array>, key: string) =>
  Object.fromEntries(Object.entries(files).filter(([k]) => k !== key));

describe("readBundle", () => {
  test("bundle valide : bundle et octets des postures", () => {
    const r = readBundle(zipOf(validFiles));
    expect(r.ok && r.bundle.seances[0]?.slug).toBe("renfo");
    expect(r.ok && Object.keys(r.postures)).toEqual(["postures/pompe.png"]);
    expect(r.ok && Array.from(r.postures["postures/pompe.png"]!)).toEqual(Array.from(PNG));
  });

  test("séances sans type, variantOf ni minutes (bundle lot 10) : lues ; avec : conservées", () => {
    expect(bundleFixture.seances.every((s) => !("minutes" in s))).toBe(true);
    expect(readBundle(zipOf(validFiles)).ok).toBe(true);
    const seances = bundleFixture.seances.map((s, i) =>
      i === 0 ? { ...s, type: "renfo" as const, variantOf: "mixte", minutes: 7 } : s,
    );
    const r = readBundle(zipOf(filesOf({ ...withPosture, seances })));
    expect(r.ok && r.bundle.seances[0]).toMatchObject({
      type: "renfo",
      variantOf: "mixte",
      minutes: 7,
    });
  });

  test.each([
    ["pas un zip", strToU8("bonjour"), "fichier illisible : ce n'est pas un zip"],
    [
      "fichier manquant",
      zipOf(omit(validFiles, "seances.json")),
      "seances.json : absent du fichier",
    ],
    [
      "format inconnu",
      zipOf({ ...validFiles, "manifest.json": json({ ...bundleFixture.manifest, format: 3 }) }),
      "format de fichier 3 non pris en charge (attendu : 2)",
    ],
    [
      "posture manquante",
      zipOf(omit(validFiles, "postures/pompe.png")),
      "postures/pompe.png : image absente du fichier",
    ],
    [
      "JSON mal formé",
      zipOf({ ...validFiles, "exos.json": strToU8("[{") }),
      "exos.json : JSON invalide",
    ],
  ])("%s : erreur claire", (_, bytes, message) => {
    const r = readBundle(bytes);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors).toContain(message);
  });

  test("bundle format 1 : conseils.json forcé à []", () => {
    const r = readBundle(
      zipOf({
        ...validFiles,
        "manifest.json": json({ ...bundleFixture.manifest, format: 1 }),
        "conseils.json": json([{ n: "anything" }]),
      }),
    );
    expect(r.ok && r.bundle.conseils).toEqual([]);
  });

  test("conseil de 121 caractères : l'erreur nomme conseils.json", () => {
    const c = {
      id: "long",
      source: "moi",
      date: "2026-11-20",
      anchor: { exercice: "pompe" },
      text: "x".repeat(121),
    };
    const r = readBundle(
      zipOf({
        ...validFiles,
        "manifest.json": json({ ...bundleFixture.manifest, format: 2 }),
        "conseils.json": json([c]),
      }),
    );
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.join("\n")).toContain("conseils.json");
  });

  test("schéma invalide : le message nomme le fichier et le champ", () => {
    const exos = withPosture.exos.map((e, i) => (i === 0 ? { ...e, type: "yoga" } : e));
    const r = readBundle(zipOf({ ...validFiles, "exos.json": json(exos) }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.some((m) => m.startsWith("exos.json : 0.type : "))).toBe(true);
  });
});

describe("readBundle : sortie de zod", () => {
  test("exercice sans equipment (bundle lot 1) : défaut [] appliqué, le plan ne plante pas", () => {
    const exos = withPosture.exos.map((e) =>
      Object.fromEntries(Object.entries(e).filter(([k]) => k !== "equipment")),
    );
    const r = readBundle(zipOf({ ...validFiles, "exos.json": json(exos) }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.bundle.exos.every((e) => Array.isArray(e.equipment) && e.equipment.length === 0)).toBe(
      true,
    );
    const plan = buildPlan({
      bundle: r.bundle,
      seance: "renfo",
      day: "lun",
      week: 1,
      adjustments: [],
    });
    expect(() => planEquipment(plan)).not.toThrow();
    expect(planEquipment(plan)).toEqual([]);
  });

  test("clé inconnue retirée", () => {
    const exos = withPosture.exos.map((e) => ({ ...e, intrus: 1 }));
    const r = readBundle(zipOf({ ...validFiles, "exos.json": json(exos) }));
    expect(r.ok && "intrus" in r.bundle.exos[0]!).toBe(false);
  });
});

describe("summarize", () => {
  test("compte, programme et semaine", () => {
    const s = summarize(bundleFixture, "2026-11-10");
    expect(s.exos).toBe(bundleFixture.exos.length);
    expect(s.seances).toBe(bundleFixture.seances.length);
    expect(s.programme).toEqual({
      name: "Programme de base",
      start: "2026-11-02",
      weeks: 4,
      week: 2,
    });
    expect(s.compiledAt).toBe("2026-11-01T08:00:00.000Z");
    expect(s.text).toBe("6 exercices, 6 séances, programme « Programme de base » (semaine 2/4)");
  });

  test("sans programme, singulier", () => {
    const b: Bundle = {
      ...bundleFixture,
      exos: [],
      seances: bundleFixture.seances.slice(0, 1),
      programme: null,
    };
    const s = summarize(b, "2026-11-10");
    expect(s.programme).toBeNull();
    expect(s.text).toBe("0 exercice, 1 séance, aucun programme");
  });
});

describe("readBundle : réponses", () => {
  const reponse = { date: "2026-12-02", entry: "e1", note: "n", text: "Merci." };
  test("ancien bundle sans reponses.json : lu", () => {
    const r = readBundle(zipOf(validFiles));
    expect(r.ok && r.bundle.reponses).toBeUndefined();
  });
  test("reponses.json lu, invalide refusé", () => {
    const ok = readBundle(zipOf({ ...validFiles, "reponses.json": json([reponse]) }));
    expect(ok.ok && ok.bundle.reponses).toEqual([reponse]);
    const bad = readBundle(
      zipOf({ ...validFiles, "reponses.json": json([{ ...reponse, text: "" }]) }),
    );
    expect(bad.ok).toBe(false);
  });
});

describe("readBundle : images des tests", () => {
  const repere = {
    slug: "t",
    label: "T",
    kind: "palier" as const,
    how: [],
    every: 1,
    order: 1,
    paliers: ["a", "b"],
    images: ["postures/seule.png", null],
  };
  const files = {
    ...validFiles,
    "reperes.json": json([repere]),
    "postures/seule.png": PNG,
  };

  test("image qui ne sert qu'à un test : chargée", () => {
    const r = readBundle(zipOf(files));
    expect(r.ok && Object.keys(r.postures).sort()).toEqual([
      "postures/pompe.png",
      "postures/seule.png",
    ]);
  });

  test("image absente du fichier : erreur qui la nomme", () => {
    const r = readBundle(zipOf(omit(files, "postures/seule.png")));
    expect(!r.ok && r.errors.join()).toContain("postures/seule.png");
  });

  test("ancien bundle sans les champs : lu", () => {
    const old = { ...repere, images: undefined };
    expect(readBundle(zipOf({ ...validFiles, "reperes.json": json([old]) })).ok).toBe(true);
  });
});

describe("parcours de footing", () => {
  const lac = {
    id: "lac",
    nom: "Lac",
    km: 5,
    passages: ["Gare", "Lac"],
    trace: [
      [0, 0],
      [10, 5],
    ],
    carte: { image: "parcours/lac.png", largeur: 100, hauteur: 80 },
  };
  const files = { ...validFiles, "parcours.json": json({ parcours: [lac] }) };

  test("lus avec leur carte ; carte absente ou fichier abîmé : refusés", () => {
    const ok = readBundle(zipOf({ ...files, "parcours/lac.png": PNG }));
    expect(ok.ok ? [] : ok.errors).toEqual([]);
    expect(ok.ok && ok.bundle.parcours?.parcours[0]?.nom).toBe("Lac");
    expect(readBundle(zipOf(files)).ok).toBe(false);
    expect(readBundle(zipOf({ ...validFiles, "parcours.json": strToU8("{") })).ok).toBe(false);
  });
});
