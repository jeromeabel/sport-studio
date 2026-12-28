import { describe, expect, it } from "vitest";
import { loadStudioFiles } from "../node/load.ts";
import { bundleFixture } from "../test/fixtures/bundle.ts";
import { BundleSchema, buildBundle } from "./bundle.ts";
import { checkStudio, type Studio } from "./studio.ts";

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
    expect(parse(r.files, "manifest.json")).toEqual({ format: 2, compiledAt: NOW });
    expect(parse(r.files, "conseils.json")).toHaveLength(
      (await load()).conseils.filter((c) => c.active).length,
    );
  });

  it("minutes et tours du plan y sont ; objectifs et choix voulus jamais", async () => {
    const base = await load();
    const p = base.programmes[0]!;
    const s = base.seances.find((x) => x.slug === "renfo-base")!;
    const step = s.phases[0]!.steps[0]!.id;
    const studio: Studio = {
      ...base,
      programmes: [
        {
          ...p,
          objectifs: [{ id: "secret-o", cibles: ["force"] }],
          voulu: ["secret-v"],
          blocks: [
            {
              ...p.blocks[0]!,
              days: { mar: { items: [{ activity: "velo", label: "Vélo", minutes: [35, 40] }] } },
              rounds: [{ seance: s.slug, step, count: 4 }],
            },
          ],
        },
      ],
    };
    const r = buildBundle(studio, "2026-11-30", NOW);
    expect(r.errors).toEqual([]);
    const text = new TextDecoder().decode(r.files["programme.json"]);
    expect(text).not.toMatch(/objectifs|voulu|secret/);
    const read = BundleSchema.shape.programme.parse(JSON.parse(text))!;
    expect(read.schedule[0]!.rounds).toEqual({ [s.slug]: { [step]: 4 } });
    expect(read.schedule[0]!.days.mar!.items[0]).toMatchObject({ minutes: [35, 40] });
  });

  it("noms courts et réglages de la page Plan : jamais dans le bundle", async () => {
    const base = await load();
    const studio: Studio = {
      ...base,
      seances: base.seances.map((s) => ({ ...s, plan: { court: "secret-s", but: "secret-b" } })),
      reperes: [
        {
          slug: "pompes",
          kind: "nombre",
          label: "Pompes",
          court: "secret-r",
          how: [],
          every: 1,
          order: 100,
          paliers: [5, 10],
        },
      ],
    };
    const r = buildBundle(studio, "2026-11-30", NOW);
    expect(r.errors).toEqual([]);
    for (const f of ["seances.json", "reperes.json"])
      expect(new TextDecoder().decode(r.files[f])).not.toContain("secret");
  });

  it("daily passe de la note au bundle", async () => {
    const base = await load();
    const studio = {
      ...base,
      seances: base.seances.map((s, i) => (i === 0 ? { ...s, daily: true } : s)),
    };
    const r = buildBundle(studio, "2026-11-26", NOW);
    expect(r.errors).toEqual([]);
    const seances = parse(r.files, "seances.json") as { daily?: boolean }[];
    expect(seances[0]?.daily).toBe(true);
    expect(seances.slice(1).every((s) => !("daily" in s))).toBe(true);
    const plain = buildBundle(base, "2026-11-26", NOW);
    const others = parse(plain.files, "seances.json") as object[];
    expect(others.every((s) => !("daily" in s))).toBe(true);
  });

  it("depart passe de la note au bundle", async () => {
    const base = await load();
    const studio = {
      ...base,
      seances: base.seances.map((s, i) => (i === 0 ? { ...s, depart: true as const } : s)),
    };
    const r = buildBundle(studio, "2026-11-26", NOW);
    expect(r.errors).toEqual([]);
    const seances = parse(r.files, "seances.json") as { depart?: boolean }[];
    expect(seances[0]?.depart).toBe(true);
    expect(seances.slice(1).every((s) => !("depart" in s))).toBe(true);
  });

  it("daily et quick ensemble : compilation refusée", async () => {
    const base = await load();
    const first = base.seances[0]!;
    const studio = {
      ...base,
      seances: [{ ...first, daily: true, quick: true }, ...base.seances.slice(1)],
    };
    const r = buildBundle(studio, "2026-11-26", NOW);
    expect(r.errors).toEqual([
      `data/seances/${first.slug}.md : « daily » et « quick » ne vont pas ensemble (chaque jour, ou à la demande)`,
    ]);
    expect(r.files).toEqual({});
  });

  it("séance sans type : avertissement, pas une erreur", async () => {
    const base = await load();
    const first = base.seances[0]!;
    const untyped = { ...first, type: undefined };
    const r = buildBundle(
      { ...base, seances: [untyped, ...base.seances.slice(1)] },
      "2026-11-26",
      NOW,
    );
    expect(r.errors).toEqual([]);
    expect(r.warnings).toContain(`data/seances/${first.slug}.md : pas de « type » (icône absente)`);
  });

  it("light traverse la compilation et le schéma du bundle", async () => {
    const base = await load();
    const studio = {
      ...base,
      seances: base.seances.map((s, i) => (i === 0 ? { ...s, light: true } : s)),
    };
    const r = buildBundle(studio, "2026-11-26", NOW);
    expect(r.errors).toEqual([]);
    const seances = parse(r.files, "seances.json") as { slug: string; light?: boolean }[];
    expect(seances[0]?.light).toBe(true);
    expect(seances.slice(1).every((s) => !("light" in s))).toBe(true);
    const parsed = BundleSchema.parse({
      manifest: parse(r.files, "manifest.json"),
      exos: parse(r.files, "exos.json"),
      seances,
      programme: parse(r.files, "programme.json"),
      conseils: parse(r.files, "conseils.json"),
    });
    expect(parsed.seances[0]?.light).toBe(true);
  });

  it("type, variantOf et minutes traversent la compilation ; minutes sans type", async () => {
    const base = await load();
    const studio = {
      ...base,
      seances: base.seances.map((s, i) =>
        i === 0 ? { ...s, type: "renfo" as const, variantOf: "autre" } : s,
      ),
    };
    const r = buildBundle(studio, "2026-11-26", NOW);
    expect(r.errors).toEqual([]);
    const seances = parse(r.files, "seances.json") as {
      type?: string;
      variantOf?: string;
      minutes: number;
    }[];
    expect(seances[0]).toMatchObject({ type: "renfo", variantOf: "autre" });
    expect(seances.every((s) => Number.isInteger(s.minutes) && s.minutes >= 1)).toBe(true);
    expect(seances.slice(1).every((s) => !("type" in s))).toBe(true);
    const parsed = BundleSchema.parse({
      manifest: parse(r.files, "manifest.json"),
      exos: parse(r.files, "exos.json"),
      seances,
      programme: parse(r.files, "programme.json"),
      conseils: parse(r.files, "conseils.json"),
    });
    expect(parsed.seances[0]?.type).toBe("renfo");
  });

  it("conseils.json : actifs seulement, id = slug, sans ref ni notes ni active", async () => {
    const base = await load();
    const mk = (slug: string, active: boolean) => ({
      slug,
      text: `Conseil ${slug}`,
      source: "moi" as const,
      anchor: { exercice: "planche" },
      date: "2026-11-20",
      ref: "journal/2026-11-19",
      active,
      notes: "corps de la note",
    });
    const studio = { ...base, conseils: [mk("c-actif", true), mk("c-inactif", false)] };
    const r = buildBundle(studio, "2026-11-26", NOW);
    expect(r.errors).toEqual([]);
    expect(parse(r.files, "conseils.json")).toEqual([
      {
        id: "c-actif",
        source: "moi",
        date: "2026-11-20",
        anchor: { exercice: "planche" },
        text: "Conseil c-actif",
      },
    ]);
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

  it("equipment et place recopiés ; un exos.json sans ces champs reste valide", async () => {
    const r = buildBundle(await load(), "2026-11-26", NOW);
    const exos = parse(r.files, "exos.json") as Record<string, unknown>[];
    const planche = exos.find((e) => e.slug === "planche");
    expect(planche?.equipment).toEqual(["matelas"]);
    expect(planche).not.toHaveProperty("place");
    const old = { slug: "x", name: "X", type: "renfo", zones: [], cues: [], postures: [] };
    const parsed = BundleSchema.parse({
      manifest: parse(r.files, "manifest.json"),
      exos: [old],
      seances: [],
      programme: null,
      conseils: [],
    });
    expect(parsed.exos[0]?.equipment).toEqual([]);
    expect(parsed.exos[0]?.place).toBeUndefined();
  });

  it("variantes de la note recopiées ; sans liste, pas de clé ; un bundle sans elles se lit", async () => {
    const base = await load();
    const studio = {
      ...base,
      exercises: base.exercises.map((e) =>
        e.slug === "planche"
          ? { ...e, notes: "Variantes et repères :\n\n- Plus facile : sur les genoux\n" }
          : { ...e, notes: "Note libre.\n" },
      ),
    };
    const r = buildBundle(studio, "2026-11-26", NOW);
    const exos = parse(r.files, "exos.json") as { slug: string; variants?: string[] }[];
    expect(exos.find((e) => e.slug === "planche")?.variants).toEqual([
      "Plus facile : sur les genoux",
    ]);
    expect(exos.filter((e) => "variants" in e)).toHaveLength(1);
    const read = BundleSchema.parse({
      manifest: parse(r.files, "manifest.json"),
      exos,
      seances: [],
      programme: null,
      conseils: [],
    });
    expect(read.exos.filter((e) => e.variants !== undefined).map((e) => e.slug)).toEqual([
      "planche",
    ]);
  });

  it("références : liens web au téléphone, liens internes au studio seulement", async () => {
    const base = await load();
    const web = { titre: "Page", url: "https://exemple.org/p" };
    const refs = [web, { titre: "Ma source", vers: "source:x" }];
    const only = [{ titre: "Ma source", vers: "source:x" }];
    const [first, ...others] = base.seances;
    const studio = {
      ...base,
      exercises: base.exercises.map((e) => ({ ...e, refs: e.slug === "planche" ? refs : only })),
      seances: [{ ...first!, refs }, ...others],
    };
    const r = buildBundle(studio, "2026-11-26", NOW);
    const exos = parse(r.files, "exos.json") as { slug: string; refs?: unknown }[];
    expect(exos.find((e) => e.slug === "planche")?.refs).toEqual([web]);
    expect(exos.filter((e) => "refs" in e)).toHaveLength(1);
    const seances = parse(r.files, "seances.json") as { refs?: unknown }[];
    expect(seances.filter((s) => "refs" in s).map((s) => s.refs)).toEqual([[web]]);
  });

  it("geste, muscles et articulations recopiés ; absents, pas de clé et bundle lisible", async () => {
    const studio = await load();
    const body = {
      movement: "tronc-face" as const,
      muscles: { principal: ["ventre" as const], aide: ["epaules" as const] },
      joints: ["epaules" as const],
    };
    const exercises = studio.exercises.map((e) => {
      if (e.slug === "planche") return { ...e, ...body };
      const bare = { ...e };
      delete bare.movement;
      return bare;
    });
    const r = buildBundle({ ...studio, exercises }, "2026-11-26", NOW);
    const exos = parse(r.files, "exos.json") as Record<string, unknown>[];
    expect(exos.find((e) => e.slug === "planche")).toMatchObject(body);
    const pont = exos.find((e) => e.slug === "pont-fessier");
    for (const key of ["movement", "muscles", "joints"]) expect(pont).not.toHaveProperty(key);
    const read = BundleSchema.parse({
      manifest: parse(r.files, "manifest.json"),
      exos,
      seances: [],
      programme: null,
      conseils: [],
    });
    expect(read.exos.find((e) => e.slug === "planche")).toMatchObject(body);
    expect(read.exos.find((e) => e.slug === "pont-fessier")?.muscles).toBeUndefined();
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

  it("règle de dose : une étape sans dose n'a pas d'entrée, même si l'exercice a une dose", async () => {
    const studio = await load();
    expect(studio.exercises.find((e) => e.slug === "planche")?.dose).toBeDefined();
    const r = buildBundle(studio, "2026-11-26", NOW);
    const prog = parse(r.files, "programme.json") as {
      schedule: { doses: Record<string, Record<string, unknown>> }[];
    };
    for (const week of prog.schedule) {
      expect(week.doses["renfo-base"]).not.toHaveProperty("planche-1");
    }
    const exos = parse(r.files, "exos.json") as { slug: string; dose?: unknown }[];
    expect(exos.find((e) => e.slug === "planche")?.dose).toBeDefined();
  });

  it("keys : copie de cles du programme actif, absent sans cles", async () => {
    const studio = await load();
    const p = studio.programmes[0]!;
    const without = buildBundle(
      { ...studio, programmes: [{ ...p, cles: undefined }] },
      "2026-11-26",
      NOW,
    );
    expect(parse(without.files, "programme.json")).not.toHaveProperty("keys");
    const withKeys = buildBundle(
      { ...studio, programmes: [{ ...p, cles: ["poids-demo", "souplesse-demo"] }] },
      "2026-11-26",
      NOW,
    );
    expect(parse(withKeys.files, "programme.json")).toMatchObject({
      keys: ["poids-demo", "souplesse-demo"],
    });
  });

  it("résout tous les programmes : l'erreur d'un programme inactif bloque aussi", async () => {
    const studio = await load();
    const p = studio.programmes[0]!;
    const old = {
      ...p,
      slug: "ancien",
      start: "2027-01-04",
      blocks: [
        ...p.blocks,
        {
          weeks: 1,
          days: {},
          changes: [{ seance: "renfo-base", step: "fautif-1", dose: { reps: 5 } }],
        },
      ],
    };
    const current = { ...p, start: "2026-11-23" };
    const r = buildBundle({ ...studio, programmes: [current, old] }, "2026-11-26", NOW);
    expect(r.files).toEqual({});
    expect(r.errors.join("\n")).toContain("ancien");
    expect(r.errors.join("\n")).toContain("fautif-1");
  });

  it("même chemin de posture, deux sources : erreur", async () => {
    const studio = await load();
    const planche = studio.exercises.find((e) => e.slug === "planche")!;
    const twin = { ...planche, slug: "planche-bis", private: true };
    const r = buildBundle({ ...studio, exercises: [...studio.exercises, twin] }, "2026-11-26", NOW);
    expect(r.files).toEqual({});
    expect(r.errors.join("\n")).toContain("postures/planche.png");
  });
});

describe("BundleSchema : programme", () => {
  const base = {
    manifest: { format: 1, compiledAt: NOW },
    exos: [],
    seances: [],
    conseils: [],
  };
  const programme = (over: object) => ({
    slug: "p",
    name: "P",
    start: "2026-11-02",
    weeks: 1,
    goal: "g",
    rules: [],
    schedule: [{ week: 1, block: 1, days: {}, doses: {}, changed: [] }],
    ...over,
  });
  it("refuse un programme sans semaine", () => {
    const r = BundleSchema.safeParse({ ...base, programme: programme({ schedule: [] }) });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe("programme sans semaine");
  });
  it("refuse weeks < 1 et accepte un programme minimal", () => {
    expect(BundleSchema.safeParse({ ...base, programme: programme({ weeks: 0 }) }).success).toBe(
      false,
    );
    expect(BundleSchema.safeParse({ ...base, programme: programme({}) }).success).toBe(true);
  });
});

it("BundleSchema : date de conseil non ISO refusée", () => {
  const c = {
    id: "c",
    source: "moi",
    date: "28/11/2026",
    anchor: { exercice: "planche" },
    text: "ok",
  };
  const r = BundleSchema.safeParse({ ...bundleFixture, conseils: [c] });
  expect(r.success).toBe(false);
});

describe("images des tests", () => {
  const NOTE =
    "---\nlabel: Mon test\nkind: palier\npaliers: [a, b]\nimages: [solo.png, planche.png]\n---\n";
  const exo = (slug: string, priv: boolean) =>
    `---\nname: ${slug}\ntype: renfo\npostures: [{ image: ${slug}.png, label: P }]\nprivate: ${priv}\n---\n`;
  const files = {
    notes: [
      { path: "data/catalogue/solo.md", text: exo("solo", true) },
      { path: "catalogue/planche.md", text: exo("planche", false) },
      { path: "data/reperes/t.md", text: NOTE },
    ],
    images: new Set(["data/catalogue/solo.png", "catalogue/planche.png"]),
  };

  it("images ajoutées aux postures, sans double, et références au format du bundle", () => {
    const { studio, errors } = checkStudio(files);
    expect(errors).toEqual([]);
    const r = buildBundle(studio, "2026-11-26", NOW);
    expect(r.errors).toEqual([]);
    expect(r.postures).toEqual({
      "postures/solo.png": "data/catalogue/solo.png",
      "postures/planche.png": "catalogue/planche.png",
    });
    expect(parse(r.files, "reperes.json")).toMatchObject([
      { images: ["postures/solo.png", "postures/planche.png"] },
    ]);
  });
});

describe("révisions de paliers", () => {
  it("renumbers passe tel quel dans reperes.json et survit à BundleSchema", () => {
    const { studio, errors } = checkStudio({
      notes: [
        {
          path: "data/reperes/t.md",
          text: "---\nlabel: Mon test\nkind: palier\npaliers: [a, c, b]\nrenumbers:\n  - { id: r1, avant: [a, b, c] }\n---\n",
        },
      ],
      images: new Set(),
    });
    expect(errors).toEqual([]);
    const r = buildBundle(studio, "2026-11-26", NOW);
    const reperes = parse(r.files, "reperes.json");
    expect(reperes).toMatchObject([{ renumbers: [{ id: "r1", avant: ["a", "b", "c"] }] }]);
    expect(BundleSchema.safeParse({ ...bundleFixture, reperes }).success).toBe(true);
  });
});

describe("réponses du coach", () => {
  it("reponses.json écrit sans le nom de fichier, absent sans réponse, lu après zip", () => {
    const notes = [
      {
        path: "data/reponses/a.md",
        text: "---\ndate: 2026-12-02\nentry: e1\nnote: Genou raide\n---\nMerci.\n",
      },
    ];
    const none = checkStudio({ notes: [], images: new Set() });
    expect(buildBundle(none.studio, "2026-11-26", NOW).files["reponses.json"]).toBeUndefined();
    const { studio, errors } = checkStudio({ notes, images: new Set() });
    expect(errors).toEqual([]);
    const r = buildBundle(studio, "2026-11-26", NOW);
    expect(parse(r.files, "reponses.json")).toEqual([
      { date: "2026-12-02", entry: "e1", note: "Genou raide", text: "Merci." },
    ]);
  });
});

describe("étape qui vise un test", () => {
  it("repere survit à la compilation et à la relecture du bundle", () => {
    const { studio, errors } = checkStudio({
      notes: [
        {
          path: "data/reperes/t.md",
          text: "---\nlabel: Mon test\nkind: nombre\npaliers: [5]\n---\n",
        },
        {
          path: "data/seances/bilan.md",
          text: "---\ntitle: Bilan\nphases:\n  - title: Tout\n    steps:\n      - { id: echauf-1, label: Marche }\n      - { id: test-1, repere: t, label: Mon test }\n---\n",
        },
      ],
      images: new Set(),
    });
    expect(errors).toEqual([]);
    const r = buildBundle(studio, "2026-11-26", NOW);
    expect(r.errors).toEqual([]);
    const seances = parse(r.files, "seances.json") as { phases: { steps: object[] }[] }[];
    expect(seances[0]!.phases[0]!.steps[1]).toMatchObject({ id: "test-1", repere: "t" });
    expect(BundleSchema.safeParse({ ...bundleFixture, seances }).success).toBe(true);
  });
});

describe("parcours de footing", () => {
  const trace: [number, number][] = [
    [0, 0],
    [10, 5],
  ];
  const carte = { image: "lac.png", largeur: 100, hauteur: 80 };
  const lac = { id: "lac", nom: "Lac", km: 5, passages: ["Gare", "Lac"], trace, carte };

  it("la carte part au téléphone seulement si elle est demandée", async () => {
    const studio = await load();
    const off = buildBundle({ ...studio, parcours: { parcours: [lac] } }, "2026-11-26", NOW);
    expect(off.postures).not.toHaveProperty("parcours/lac.png");
    expect(JSON.stringify(parse(off.files, "parcours.json"))).not.toContain("lac.png");
    const on = buildBundle(
      { ...studio, parcours: { fond: true, parcours: [lac] } },
      "2026-11-26",
      NOW,
    );
    expect(on.postures["parcours/lac.png"]).toBe("data/parcours/lac.png");
    expect(parse(on.files, "parcours.json")).toMatchObject({
      parcours: [{ id: "lac", carte: { image: "parcours/lac.png" } }],
    });
  });
});
