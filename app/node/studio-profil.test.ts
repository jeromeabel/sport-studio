import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleStudio } from "./studio-api.ts";
import { sha256 } from "./studio-state.ts";

const failing = vi.hoisted(() => ({ suffixes: [] as string[] }));
vi.mock("./write", async (orig) => {
  const real = await orig<typeof import("./write.ts")>();
  return {
    ...real,
    writeFileAtomic: (path: string, data: Uint8Array) =>
      failing.suffixes.some((s) => path.endsWith(s))
        ? Promise.reject(new Error("panne injectée"))
        : real.writeFileAtomic(path, data),
  };
});

let root: string;
const file = (name: string) => join(root, "data/profil", `${name}.md`);
const put = (name: string, text: string | Uint8Array) => writeFile(file(name), text);
const read = (name: string) => readFile(file(name), "utf8");

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "studio-profil-"));
  await cp("app/test/fixtures/studio", root, { recursive: true });
  await mkdir(join(root, "data/reperes"), { recursive: true });
});
afterEach(() => {
  failing.suffixes = [];
  return rm(root, { recursive: true, force: true });
});

// Réponses JSON lues au plus court dans les attentes.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Res = { status: number; body: Record<string, any> };
async function call(method: string, path: string, body?: unknown): Promise<Res> {
  const raw = body instanceof Uint8Array ? body : new TextEncoder().encode(JSON.stringify(body));
  const r = await handleStudio(
    root,
    5173,
    {
      method,
      url: `/api/studio/${path}`,
      headers: { host: "127.0.0.1:5173", "content-type": "application/json" },
      remoteAddress: "127.0.0.1",
      body: body === undefined ? new Uint8Array() : raw,
    },
    () => new Date("2026-11-27T12:00:00"),
  );
  return r as Res;
}

const TEXT = "\uFEFF# Contexte\r\n\r\nSecret 42\r\n\r\n## Suite\r\n\r\n- a";
const OBJECTIFS = `---
objectifs:
  # gardé
  - id: dos
    texte: Un dos solide
    rang: prioritaire
  - id: souplesse
    texte: Toucher mes pieds
    rang: general
---
Libre.
`;
const repere = (objectifs: string) =>
  `---\nlabel: Toucher le sol\nhow: [ Se pencher ]\nkind: nombre\npaliers: [ 1, 2 ]\nobjectifs: ${objectifs}\n---\nNote.\n`;

describe("lecture", () => {
  it("liste fermée, présence et version ; `pieces` et les autres fichiers n'y sont pas", async () => {
    await put("contexte", TEXT);
    const r = await call("GET", "profil");
    expect(r.status).toBe(200);
    expect(r.body.notes.map((n: { name: string }) => n.name)).toEqual([
      "materiel",
      "objectifs",
      "points-faibles",
      "contexte",
      "historique-medical",
      "avis-soignants",
    ]);
    expect(r.body.notes[3]).toEqual({ name: "contexte", present: true, version: sha256(TEXT) });
    expect(r.body.notes[4]).toEqual({ name: "historique-medical", present: false, version: null });
    expect(JSON.stringify(r.body)).not.toContain("Secret");
  });

  it("nom hors liste ou chemin : 404", async () => {
    await put("notes", "Secret");
    for (const name of ["notes", "pieces", "..%2F..%2FCLAUDE", "materiel.md", "MATERIEL"]) {
      expect((await call("GET", `profil/${name}`)).status, name).toBe(404);
      expect((await call("PUT", `profil/${name}`, { version: null })).status, name).toBe(404);
    }
    expect((await call("GET", "profil/contexte/x")).status).toBe(404);
  });

  it("texte brut, BOM compris ; absente : texte vide", async () => {
    await put("contexte", TEXT);
    expect((await call("GET", "profil/contexte")).body).toEqual({
      name: "contexte",
      present: true,
      version: sha256(TEXT),
      text: TEXT,
    });
    expect((await call("GET", "profil/points-faibles")).body).toMatchObject({
      present: false,
      version: null,
      text: "",
    });
  });

  it("matériel et objectifs : données validées et texte libre ; illisible : dit sans le citer", async () => {
    await put("objectifs", OBJECTIFS);
    const r = await call("GET", "profil/objectifs");
    expect(r.body.data.objectifs).toHaveLength(2);
    expect(r.body.body).toBe("Libre.\n");
    await put("materiel", "---\ninterieur: [secret-42\n---\n");
    const bad = await call("GET", "profil/materiel");
    expect(bad.status).toBe(200);
    expect(bad.body).toMatchObject({ present: true, data: null });
    expect(bad.body.error).toContain("illisible");
    expect(JSON.stringify(bad.body)).not.toContain("secret-42");
  });

  it("fiche : absente, lue, ou fautive sans citer", async () => {
    expect((await call("GET", "profil/fiche")).body).toEqual({
      present: false,
      version: null,
      data: null,
      error: null,
    });
    await put("fiche", "---\ntaille: 170\n---\nLibre secret-42.\n");
    const r = await call("GET", "profil/fiche");
    expect(r.body).toMatchObject({ present: true, error: null, data: { taille: 170 } });
    expect(JSON.stringify(r.body)).not.toContain("secret-42");
    await put("fiche", "---\ntaille: secret-42\n---\n");
    const bad = await call("GET", "profil/fiche");
    expect(bad.status).toBe(200);
    expect(bad.body).toMatchObject({ present: true, data: null });
    expect(bad.body.error).toContain("taille");
    expect(JSON.stringify(bad.body)).not.toContain("secret-42");
    // Une fiche illisible n'est jamais écrasée.
    const over = await call("PUT", "profil/fiche", { version: bad.body.version, data: {} });
    expect(over.status).toBe(422);
    expect(await read("fiche")).toContain("secret-42");
  });

  it("fiche : seules les rubriques changées sont réécrites ; version dépassée refusée", async () => {
    const RAW = "---\n# à garder\ntaille: 170 # mesurée\npoidsVise: abc\n---\nLibre.\n";
    await put("fiche", RAW);
    const { version, data } = (await call("GET", "profil/fiche")).body;
    const r = await call("PUT", "profil/fiche", { version, data: { ...data, poidsVise: "58" } });
    expect(r.status).toBe(200);
    expect(r.body.data.poidsVise).toBe("58");
    const now = await read("fiche");
    expect(now).toContain("# à garder\ntaille: 170 # mesurée");
    expect(now).toContain("Libre.");
    expect(r.body.version).toBe(sha256(now));
    expect((await call("PUT", "profil/fiche", { version, data })).status).toBe(409);
    expect(await read("fiche")).toBe(now);
  });

  it("fiche : absente, elle se crée ; invalide, l'erreur dit où sans citer", async () => {
    const bad = await call("PUT", "profil/fiche", { version: null, data: { taille: "secret-42" } });
    expect(bad.status).toBe(422);
    expect(bad.body.fields).toEqual({ taille: "à corriger" });
    expect(JSON.stringify(bad.body)).not.toContain("secret-42");
    const r = await call("PUT", "profil/fiche", { version: null, data: { taille: 170 } });
    expect(r.status).toBe(200);
    expect(await read("fiche")).toContain("taille: 170");
  });

  it("pas en UTF-8 : refusé", async () => {
    await put("contexte", new Uint8Array([0x23, 0x20, 0xe9]));
    const r = await call("GET", "profil/contexte");
    expect(r.status).toBe(422);
    expect(r.body.error).toContain("UTF-8");
  });
});

describe("notes de texte", () => {
  const version = sha256(TEXT);
  it("remplace une partie, à l'octet près autour", async () => {
    await put("contexte", TEXT);
    const r = await call("PUT", "profil/contexte", {
      version,
      edit: { kind: "part", index: 1, text: "## Suite\n\n- b" },
    });
    expect(r.status).toBe(200);
    expect(await read("contexte")).toBe(TEXT.replace("- a", "- b"));
    expect(r.body.note.version).toBe(sha256(await read("contexte")));
  });

  it("ligne datée, partie ajoutée", async () => {
    await put("contexte", TEXT);
    const line = await call("PUT", "profil/contexte", {
      version,
      edit: { kind: "line", index: 1, date: "2026-12-22", text: "b" },
    });
    expect(await read("contexte")).toBe(`${TEXT}\r\n- 2026-12-22 : b`);
    await call("PUT", "profil/contexte", {
      version: line.body.note.version,
      edit: { kind: "add", title: "Fin", text: "x" },
    });
    expect(await read("contexte")).toBe(`${TEXT}\r\n- 2026-12-22 : b\r\n\r\n## Fin\r\n\r\nx\r\n`);
  });

  it("absente : créée avec son titre au premier enregistrement", async () => {
    const r = await call("PUT", "profil/points-faibles", {
      version: null,
      edit: { kind: "add", title: "Dos", text: "x" },
    });
    expect(r.status).toBe(200);
    expect(await read("points-faibles")).toBe("# Points faibles\n\n## Dos\n\nx\n");
  });

  it("modifiée ailleurs : 409, rien d'écrit, rien de cité", async () => {
    await put("contexte", TEXT);
    for (const v of ["ancienne", null]) {
      const r = await call("PUT", "profil/contexte", {
        version: v,
        edit: { kind: "part", index: 0, text: "x" },
      });
      expect(r.status).toBe(409);
      expect(JSON.stringify(r.body)).not.toContain("Secret");
    }
    expect(await read("contexte")).toBe(TEXT);
  });

  it("requêtes refusées : forme, date, taille, UTF-8", async () => {
    await put("contexte", TEXT);
    const bad = async (edit: unknown) =>
      (await call("PUT", "profil/contexte", { version, edit })).status;
    expect(await bad(undefined)).toBe(400);
    expect(await bad({ kind: "part", index: "0", text: "x" })).toBe(400);
    expect(await bad({ kind: "part", index: 7, text: "x" })).toBe(422);
    expect(await bad({ kind: "line", index: 0, date: "hier", text: "x" })).toBe(400);
    expect(await bad({ kind: "add", title: "\ud800", text: "x" })).toBe(400);
    expect(await bad({ kind: "add", title: "x", text: "a".repeat(1024 * 1024) })).toBe(413);
    const raw = new TextEncoder().encode(
      JSON.stringify({ version, edit: { kind: "add", title: "é", text: "" } }),
    );
    const cut = raw.filter((b) => b !== 0xa9);
    expect((await call("PUT", "profil/contexte", cut)).status).toBe(400);
    expect(await read("contexte")).toBe(TEXT);
  });

  it("avis de soignant : jamais vidé ni retiré", async () => {
    await put("avis-soignants", TEXT);
    const r = await call("PUT", "profil/avis-soignants", {
      version,
      edit: { kind: "part", index: 1, text: " " },
    });
    expect(r.status).toBe(422);
    expect(await read("avis-soignants")).toBe(TEXT);
  });
});

describe("matériel", () => {
  const NOTE =
    "---\n# mes objets\ninterieur: [mur]\nexterieur: [barre]\ndehors: [parc]\n---\n\nLibre.\n";
  it("garde commentaires, `dehors` et texte libre ; rend l'état à jour", async () => {
    await put("materiel", NOTE);
    const r = await call("PUT", "profil/materiel", {
      version: sha256(NOTE),
      data: { interieur: ["mur", "chaise"], exterieur: [] },
      body: "\nLibre.\n",
    });
    expect(r.status).toBe(200);
    expect(await read("materiel")).toBe(
      "---\n# mes objets\ninterieur: [ mur, chaise ]\nexterieur: []\ndehors: [ parc ]\n---\n\nLibre.\n",
    );
    expect(r.body.state.materiel.value.interieur).toEqual(["mur", "chaise"]);
    expect(r.body.state.materiel.version).toBe(r.body.note.version);
  });

  it("absente : créée ; objet inconnu ou note illisible : refusé sans rien écrire", async () => {
    const save = (version: string | null, interieur: string[]) =>
      call("PUT", "profil/materiel", { version, data: { interieur, exterieur: [] }, body: "" });
    expect((await save(null, ["piscine"])).status).toBe(422);
    expect((await save(null, ["mur"])).status).toBe(200);
    expect((await call("GET", "profil/materiel")).body.data).toEqual({
      interieur: ["mur"],
      exterieur: [],
      dehors: [],
    });
    await put("materiel", "---\nx: [\n---\n");
    expect((await save(sha256("---\nx: [\n---\n"), ["mur"])).status).toBe(422);
    expect(await read("materiel")).toBe("---\nx: [\n---\n");
  });
});

describe("matériel : fins de ligne et fin d'en-tête", () => {
  const save = async (raw: string, body: string) => {
    await put("materiel", raw);
    const r = await call("PUT", "profil/materiel", {
      version: sha256(raw),
      data: { interieur: ["mur"], exterieur: [] },
      body,
    });
    expect(r.status).toBe(200);
    expect(r.body.note).toMatchObject({ data: { interieur: ["mur"] }, body });
    return read("materiel");
  };

  it("fins de ligne mêlées : l'en-tête reste entier", async () => {
    const text = await save("---\r\ninterieur: []\r\n---\r\n\nUn.\nDeux.\nTrois.\n", "\nQuatre.\n");
    expect(text).toBe("---\r\ninterieur: [ mur ]\r\nexterieur: []\r\n---\r\n\r\nQuatre.\r\n");
    await save("---\ninterieur: []\n---\nUn.\r\nDeux.\r\n", "Trois.\n");
  });

  it("note finie juste après l'en-tête : le texte commence à la ligne", async () => {
    expect(await save("---\ninterieur: []\n---", "Ma remarque")).toMatch(/\n---\nMa remarque$/);
  });
});

describe("objectifs", () => {
  const dos = { id: "dos", texte: "Un dos solide", rang: "prioritaire" };
  const souplesse = { id: "souplesse", texte: "Toucher mes pieds", rang: "general" };
  const save = (objectifs: unknown[], bases: Record<string, string> = {}, body = "Libre.\n") =>
    call("PUT", "profil/objectifs", {
      version: sha256(OBJECTIFS),
      data: { objectifs },
      body,
      bases,
    });
  beforeEach(() => put("objectifs", OBJECTIFS));
  const REPERE = "data/reperes/sol.md";
  const track = (objectifs: string) => writeFile(join(root, REPERE), repere(objectifs));

  it("enregistre, ajoute, réordonne ; liste vide refusée", async () => {
    const r = await save([souplesse, { ...dos, indicateur: "sans gêne" }], {}, "Autre.\n");
    expect(r.status).toBe(200);
    expect(r.body.note.data.objectifs[1].indicateur).toBe("sans gêne");
    expect(await read("objectifs")).toMatch(/---\nAutre\.\n$/);
    expect(r.body.state.objectifs.map((o: { id: string }) => o.id)).toEqual(["souplesse", "dos"]);
    await put("objectifs", OBJECTIFS);
    expect((await save([])).status).toBe(422);
    expect(await read("objectifs")).toBe(OBJECTIFS);
  });

  it("commentaires de la liste gardés, même en changeant l'ordre et un texte", async () => {
    await save([souplesse, { ...dos, texte: "Un dos fort" }]);
    const text = await read("objectifs");
    expect(text).toContain("# gardé");
    expect(text).toContain("texte: Un dos fort");
  });

  it("retiré alors que des tests le suivent : nommés, puis retiré partout d'un coup", async () => {
    await track("[dos, souplesse]");
    const asked = await save([dos]);
    expect(asked.status).toBe(409);
    expect(asked.body.usedBy).toEqual(["Toucher le sol"]);
    expect(await read("objectifs")).toBe(OBJECTIFS);

    const text = await readFile(join(root, REPERE), "utf8");
    const done = await save([dos], { [REPERE]: sha256(text) });
    expect(done.status).toBe(200);
    expect(await readFile(join(root, REPERE), "utf8")).toBe(
      text.replace("[dos, souplesse]", "[ dos ]"),
    );
  });

  it("dernier objectif d'un test : la ligne part du test", async () => {
    await track("[souplesse]");
    const text = await readFile(join(root, REPERE), "utf8");
    await save([dos], { [REPERE]: sha256(text) });
    expect(await readFile(join(root, REPERE), "utf8")).toBe(
      text.replace("objectifs: [souplesse]\n", ""),
    );
  });

  it("panne à la deuxième écriture : la première est défaite", async () => {
    await track("[souplesse]");
    const text = await readFile(join(root, REPERE), "utf8");
    failing.suffixes = ["objectifs.md"];
    expect((await save([dos], { [REPERE]: sha256(text) })).status).toBe(500);
    expect(await readFile(join(root, REPERE), "utf8")).toBe(text);
    expect(await read("objectifs")).toBe(OBJECTIFS);
  });

  it("cité par une idée ouverte : refusé, avec l'idée", async () => {
    const prop = (status: string) => `---
kind: programme
date: 2026-11-26
status: ${status}
summary: x
programme: base
suite:
  blocks:
    - weeks: 1
      days: {}
seances: []
repartition:
  - { objectif: souplesse, ou: [renfo] }
---
`;
    const at = join(root, "data/propositions/2026-11-26-suite.md");
    await writeFile(at, prop("open"));
    const r = await save([dos]);
    expect(r.status).toBe(422);
    expect(r.body.propositions).toEqual(["2026-11-26-suite"]);
    await writeFile(at, prop("done"));
    expect((await save([dos])).status).toBe(200);
  });
});
