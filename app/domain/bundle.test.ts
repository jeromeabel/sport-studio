import { describe, expect, it } from "vitest";
import { loadStudioFiles } from "../node/load";
import { BundleSchema, buildBundle } from "./bundle";
import { checkStudio, type Studio } from "./studio";

const NOW = "2026-11-26T10:00:00.000Z";
const load = async (): Promise<Studio> => {
  const { studio, errors } = checkStudio(await loadStudioFiles("app/test/fixtures/studio"));
  expect(errors).toEqual([]);
  return studio;
};
const parse = (files: Record<string, Uint8Array>, name: string): unknown =>
  JSON.parse(new TextDecoder().decode(files[name]));

describe("buildBundle", () => {
  it("produit exactement les fichiers attendus et valide le schéma", async () => {
    const r = buildBundle(await load(), "2026-11-26", NOW);
    expect(r.errors).toEqual([]);
    expect([...Object.keys(r.files), ...Object.keys(r.postures)].sort()).toEqual([
      "conseils.json",
      "exos.json",
      "manifest.json",
      "postures/gainage-lateral.png",
      "postures/planche.png",
      "postures/pont-fessier.png",
      "programme.json",
      "seances.json",
    ]);
    expect(r.postures).toEqual({
      "postures/gainage-lateral.png": "data/catalogue/gainage-lateral.png",
      "postures/planche.png": "catalogue/planche.png",
      "postures/pont-fessier.png": "catalogue/pont-fessier.png",
    });
    const parsed = BundleSchema.safeParse({
      manifest: parse(r.files, "manifest.json"),
      exos: parse(r.files, "exos.json"),
      seances: parse(r.files, "seances.json"),
      programme: parse(r.files, "programme.json"),
      conseils: parse(r.files, "conseils.json"),
    });
    expect(parsed.success).toBe(true);
    expect(parse(r.files, "manifest.json")).toEqual({ format: 1, compiledAt: NOW });
    expect(parse(r.files, "conseils.json")).toEqual([]);
  });

  it("exos.json : ni notes ni private, exercice privé présent", async () => {
    const r = buildBundle(await load(), "2026-11-26", NOW);
    const exos = parse(r.files, "exos.json") as Record<string, unknown>[];
    expect(exos.map((e) => e.slug).sort()).toEqual(["gainage-lateral", "planche", "pont-fessier"]);
    for (const e of exos) {
      expect(e).not.toHaveProperty("notes");
      expect(e).not.toHaveProperty("private");
    }
    const planche = exos.find((e) => e.slug === "planche") as { postures: { image: string }[] };
    expect(planche.postures[0]?.image).toBe("postures/planche.png");
    const seances = parse(r.files, "seances.json") as Record<string, unknown>[];
    expect(seances[0]).not.toHaveProperty("notes");
  });

  it("aucun programme : programme.json vaut null, sans erreur", async () => {
    const studio = { ...(await load()), programmes: [] };
    const r = buildBundle(studio, "2026-11-26", NOW);
    expect(r.errors).toEqual([]);
    expect(parse(r.files, "programme.json")).toBeNull();
  });

  it("studio avec erreur : files vide, erreurs remontées", async () => {
    const studio = await load();
    const p = studio.programmes[0]!;
    const bad = {
      ...p,
      weeks: 3,
      blocks: [
        ...p.blocks,
        {
          weeks: 1,
          days: {},
          changes: [{ seance: "renfo-base", step: "inconnu-1", dose: { reps: 5 } }],
        },
      ],
    };
    const r = buildBundle({ ...studio, programmes: [bad] }, "2026-11-26", NOW);
    expect(r.files).toEqual({});
    expect(r.postures).toEqual({});
    expect(r.errors.length).toBeGreaterThan(0);
    expect(r.errors[0]).toContain("inconnu-1");
  });
});
