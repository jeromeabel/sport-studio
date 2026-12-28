import { chmod, cp, mkdir, mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseNote } from "../domain/note.ts";
import { handleStudio, MAX_BODY, responseHeaders, type ApiRequest } from "./studio-api.ts";
import type { StudioState } from "./studio-state.ts";

// Panne d'écriture injectée : les chemins listés échouent (le fichier reste intact, comme avec une écriture atomique).
const failing = vi.hoisted(() => ({ suffixes: [] as string[] }));
vi.mock("./write", async (orig) => {
  const real = await orig<typeof import("./write.ts")>();
  return {
    ...real,
    writeFileAtomic: (path: string, data: Uint8Array) => {
      if (failing.suffixes.some((s) => path.endsWith(s))) {
        return Promise.reject(new Error("panne injectée"));
      }
      return real.writeFileAtomic(path, data);
    },
  };
});

const FIXTURES = "app/test/fixtures/studio";
const PORT = 5173;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const b64 = (u: Uint8Array) => Buffer.from(u).toString("base64");

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "studio-api-"));
  await cp(FIXTURES, root, { recursive: true });
});
afterEach(() => {
  failing.suffixes = [];
  return rm(root, { recursive: true, force: true });
});

const at = (iso: string) => () => new Date(`${iso}T12:00:00`);

function req(
  method: string,
  url: string,
  json?: unknown,
  over: Partial<ApiRequest> & { type?: string } = {},
): ApiRequest {
  const { type, ...rest } = over;
  const body =
    rest.body ??
    (json === undefined ? new Uint8Array() : new TextEncoder().encode(JSON.stringify(json)));
  const headers: Record<string, string | undefined> = { host: `127.0.0.1:${PORT}` };
  if (method !== "GET") headers["content-type"] = type ?? "application/json";
  return { method, url, headers, remoteAddress: "127.0.0.1", body, ...rest };
}

const call = (r: ApiRequest, now = at("2026-11-27")) => handleStudio(root, PORT, r, now);
const read = (p: string) => readFile(join(root, p), "utf8");
const state = async () => (await call(req("GET", "/api/studio/state"))).body as StudioState;

const exerciseData = (over: Record<string, unknown> = {}) => ({
  name: "Fente",
  type: "renfo",
  zones: ["jambes"],
  postures: [{ image: "fente.png", label: "Position basse" }],
  private: true,
  ...over,
});

describe("garde", () => {
  it("refuse une adresse distante hors loopback", async () => {
    const r = await call(
      req("GET", "/api/studio/state", undefined, { remoteAddress: "192.168.1.5" }),
    );
    expect(r.status).toBe(403);
  });

  it("refuse un Host étranger", async () => {
    const r = await call(
      req("GET", "/api/studio/state", undefined, { headers: { host: "evil.test:5173" } }),
    );
    expect(r.status).toBe(403);
  });

  it("refuse une Origin étrangère", async () => {
    const r = await call(
      req("GET", "/api/studio/state", undefined, {
        headers: { host: `127.0.0.1:${PORT}`, origin: "https://evil.test" },
      }),
    );
    expect(r.status).toBe(403);
  });

  it("accepte sans Origin avec Host 127.0.0.1:<port> ou localhost:<port>", async () => {
    expect((await call(req("GET", "/api/studio/state"))).status).toBe(200);
    const local = await call(
      req("GET", "/api/studio/state", undefined, {
        headers: { host: `localhost:${PORT}`, origin: `http://localhost:${PORT}` },
      }),
    );
    expect(local.status).toBe(200);
  });

  it("refuse une écriture en text/plain", async () => {
    const r = await call(
      req("PUT", "/api/studio/note", { kind: "seance", slug: "x" }, { type: "text/plain" }),
    );
    expect(r.status).toBe(403);
  });

  it("refuse une requête cross-site (Sec-Fetch-Site), même sans Origin", async () => {
    for (const site of ["cross-site", "same-site"]) {
      const r = await call(
        req("GET", "/api/studio/image/private/fente.png", undefined, {
          headers: { host: `127.0.0.1:${PORT}`, "sec-fetch-site": site },
        }),
      );
      expect(r.status).toBe(403);
    }
  });

  it("accepte Sec-Fetch-Site same-origin, none ou absent", async () => {
    for (const site of ["same-origin", "none", undefined]) {
      const r = await call(
        req("GET", "/api/studio/state", undefined, {
          headers: { host: `127.0.0.1:${PORT}`, "sec-fetch-site": site },
        }),
      );
      expect(r.status).toBe(200);
    }
  });

  it("en-têtes de réponse : Cross-Origin-Resource-Policy same-origin", () => {
    for (const type of ["image/png", "application/json; charset=utf-8"]) {
      const h = responseHeaders(type);
      expect(h["Cross-Origin-Resource-Policy"]).toBe("same-origin");
      expect(h["Content-Type"]).toBe(type);
      expect(h["X-Content-Type-Options"]).toBe("nosniff");
    }
  });

  it("accepte ::1 et ::ffff:127.0.0.1", async () => {
    for (const remoteAddress of ["::1", "::ffff:127.0.0.1"]) {
      const r = await call(req("GET", "/api/studio/state", undefined, { remoteAddress }));
      expect(r.status).toBe(200);
    }
  });
});

describe("lecture", () => {
  it("sert un PNG public ou privé, refuse un nom hors motif", async () => {
    const r = await call(req("GET", "/api/studio/image/private/gainage-lateral.png"));
    expect(r.status).toBe(200);
    expect(r.type).toBe("png");
    expect(r.body).toBeInstanceOf(Uint8Array);
    expect((await call(req("GET", "/api/studio/image/public/absent.png"))).status).toBe(404);
    expect((await call(req("GET", "/api/studio/image/public/..%2Fx.png"))).status).toBe(400);
  });
});

describe("PUT note", () => {
  const seanceText = (title: string) => ({
    kind: "seance",
    slug: "renfo-base",
    data: {
      title,
      phases: [{ title: "Corps", steps: [{ id: "planche-1", slug: "planche", label: "Planche" }] }],
    },
    body: "Séance simple.\n",
  });

  it("écrit la note quand la base est à jour", async () => {
    const s = await state();
    const r = await call(
      req("PUT", "/api/studio/note", {
        ...seanceText("Renfo"),
        base: s.versions["data/seances/renfo-base.md"],
      }),
    );
    expect(r.status).toBe(200);
    const text = await read("data/seances/renfo-base.md");
    expect(text).toContain("title: Renfo");
    expect(text.endsWith("Séance simple.\n")).toBe(true);
  });

  it("409 si base périmée, fichier inchangé", async () => {
    const s = await state();
    const path = "data/seances/renfo-base.md";
    const edited = (await read(path)).replace("Séance simple.", "Modifiée ailleurs.");
    await writeFile(join(root, path), edited);
    const r = await call(
      req("PUT", "/api/studio/note", { ...seanceText("Renfo"), base: s.versions[path] }),
    );
    expect(r.status).toBe(409);
    expect(await read(path)).toBe(edited);
  });

  it("422 avec erreurs par champ si le schéma refuse", async () => {
    const s = await state();
    const r = await call(
      req("PUT", "/api/studio/note", {
        kind: "seance",
        slug: "renfo-base",
        base: s.versions["data/seances/renfo-base.md"],
        data: { title: 3, phases: [] },
        body: "",
      }),
    );
    expect(r.status).toBe(422);
    expect(Object.keys((r.body as { fields: object }).fields)).toContain("title");
  });

  it("400 si le slug est invalide", async () => {
    const r = await call(
      req("PUT", "/api/studio/note", { ...seanceText("x"), slug: "../x", base: null }),
    );
    expect(r.status).toBe(400);
  });

  it("exercice : corps = cues + notes", async () => {
    const s = await state();
    const r = await call(
      req("PUT", "/api/studio/note", {
        kind: "exercise",
        slug: "planche",
        base: s.versions["catalogue/planche.md"],
        data: exerciseData({
          name: "Planche",
          postures: [{ image: "planche.png", label: "Tenue" }],
          private: false,
        }),
        cues: ["Dos plat", "Souffler"],
        notes: "Base du gainage.\n",
      }),
    );
    expect(r.status).toBe(200);
    expect(parseNote(await read("catalogue/planche.md")).body).toBe(
      "- Dos plat\n- Souffler\n\nBase du gainage.\n",
    );
  });

  it("exercice : geste, muscles et articulations écrits puis relus", async () => {
    const s = await state();
    const body = {
      movement: "tronc-face",
      muscles: { principal: ["ventre"], aide: ["epaules"] },
      joints: ["epaules"],
    };
    const r = await call(
      req("PUT", "/api/studio/note", {
        kind: "exercise",
        slug: "planche",
        base: s.versions["catalogue/planche.md"],
        data: exerciseData({
          name: "Planche",
          ...body,
          postures: [{ image: "planche.png", label: "Tenue" }],
          private: false,
        }),
        cues: [],
        notes: "",
      }),
    );
    expect(r.status).toBe(200);
    expect(parseNote(await read("catalogue/planche.md")).data).toMatchObject(body);
    const after = (await state()).studio.exercises.find((e) => e.slug === "planche");
    expect(after).toMatchObject(body);
  });

  it("exercice public avec champ perso → 422 (schéma strict), fichier inchangé", async () => {
    const s = await state();
    const before = await read("catalogue/planche.md");
    const r = await call(
      req("PUT", "/api/studio/note", {
        kind: "exercise",
        slug: "planche",
        base: s.versions["catalogue/planche.md"],
        data: exerciseData({
          name: "Planche",
          postures: [{ image: "planche.png", label: "Tenue" }],
          private: false,
          status: "paused",
        }),
        cues: [],
        notes: "",
      }),
    );
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toMatch(/note invalide/);
    expect(await read("catalogue/planche.md")).toBe(before);
  });

  it("note avec champ perso et schéma invalide → 422 de schéma, pas de fuite", async () => {
    const s = await state();
    const r = await call(
      req("PUT", "/api/studio/note", {
        kind: "exercise",
        slug: "planche",
        base: s.versions["catalogue/planche.md"],
        data: exerciseData({
          name: "Planche",
          type: "inconnu",
          postures: [{ image: "planche.png", label: "Tenue" }],
          private: false,
          status: "paused",
        }),
        cues: [],
        notes: "",
      }),
    );
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toMatch(/note invalide/);
    expect((r.body as { fields?: unknown }).fields).toBeDefined();
  });

  describe("PNG orphelins", () => {
    const putFente = async (postures: { image: string; label: string }[]) => {
      const s = await state();
      return call(
        req("PUT", "/api/studio/note", {
          kind: "exercise",
          slug: "fente",
          base: s.versions["data/catalogue/fente.md"],
          data: exerciseData({ postures }),
          cues: [],
          notes: "",
        }),
      );
    };
    const two = [
      { image: "fente.png", label: "Haut" },
      { image: "fente-2.png", label: "Bas" },
    ];
    beforeEach(async () => {
      const r = await call(
        req("POST", "/api/studio/exercise", {
          slug: "fente",
          data: exerciseData({ postures: two }),
          cues: [],
          notes: "",
          images: [
            { name: "fente.png", base64: b64(PNG) },
            { name: "fente-2.png", base64: b64(PNG) },
          ],
        }),
      );
      expect(r.status).toBe(200);
    });

    it("retirer une posture supprime son PNG", async () => {
      const r = await putFente([two[0]]);
      expect(r.status).toBe(200);
      expect(existsSync(join(root, "data/catalogue/fente-2.png"))).toBe(false);
      expect(existsSync(join(root, "data/catalogue/fente.png"))).toBe(true);
    });

    it("PNG gardé s'il est cité par une autre note", async () => {
      // Note à part (slug fente-2) qui cite le même PNG : état déjà en erreur, la note le garde.
      await writeFile(
        join(root, "data/catalogue/fente-2.md"),
        "---\nname: Fente 2\ntype: renfo\nzones: [jambes]\npostures: [{ image: fente-2.png, label: x }]\nprivate: true\n---\n",
      );
      const r = await putFente([two[0]]);
      expect(r.status).toBe(200);
      expect(existsSync(join(root, "data/catalogue/fente-2.png"))).toBe(true);
    });

    it("retirer une posture qui sert un test : refusé, PNG gardé", async () => {
      await mkdir(join(root, "data/reperes"), { recursive: true });
      await writeFile(
        join(root, "data/reperes/mon-test.md"),
        "---\nlabel: Mon test\nkind: palier\npaliers: [a]\nimages: [fente-2.png]\n---\n",
      );
      const r = await putFente([two[0]]);
      expect(r.status).toBe(422);
      expect(existsSync(join(root, "data/catalogue/fente-2.png"))).toBe(true);
    });

    it("refus (422) : aucun PNG supprimé", async () => {
      const r = await putFente([{ image: "absent.png", label: "x" }]);
      expect(r.status).toBe(422);
      expect(existsSync(join(root, "data/catalogue/fente.png"))).toBe(true);
      expect(existsSync(join(root, "data/catalogue/fente-2.png"))).toBe(true);
    });
  });

  it("séance retirant une étape visée par un change → 422, fichier inchangé", async () => {
    await writeFile(join(root, "data/programmes/automne.md"), withChange);
    const s = await state();
    const path = "data/seances/renfo-base.md";
    const before = await read(path);
    const r = await call(
      req("PUT", "/api/studio/note", {
        kind: "seance",
        slug: "renfo-base",
        base: s.versions[path],
        data: {
          title: "Renfo de base",
          phases: [
            { title: "Corps", steps: [{ id: "pont-1", slug: "pont-fessier", label: "Pont" }] },
          ],
        },
        body: "",
      }),
    );
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toMatch(/planche-1/);
    expect(await read(path)).toBe(before);
  });
});

describe("POST exercise", () => {
  const create = (over: Record<string, unknown> = {}) =>
    call(
      req("POST", "/api/studio/exercise", {
        slug: "fente",
        data: exerciseData(),
        cues: ["Genou au-dessus de la cheville"],
        notes: "",
        images: [{ name: "fente.png", base64: b64(PNG) }],
        ...over,
      }),
    );

  it("écrit PNG et note, état sans erreur", async () => {
    const r = await create();
    expect(r.status).toBe(200);
    expect(existsSync(join(root, "data/catalogue/fente.png"))).toBe(true);
    expect(await read("data/catalogue/fente.md")).toContain("- Genou au-dessus de la cheville");
    const s = await state();
    expect(s.errors).toEqual([]);
    expect(s.studio.exercises.map((e) => e.slug)).toContain("fente");
  });

  it("409 si le slug existe dans l'autre dossier", async () => {
    const r = await create({
      slug: "planche",
      data: exerciseData({ postures: [{ image: "planche.png", label: "x" }] }),
      images: [{ name: "planche.png", base64: b64(PNG) }],
    });
    expect(r.status).toBe(409);
    expect(existsSync(join(root, "data/catalogue/planche.md"))).toBe(false);
    expect(existsSync(join(root, "data/catalogue/planche.png"))).toBe(false);
  });

  it("400 si l'image n'a pas la signature PNG, aucun fichier", async () => {
    const r = await create({ images: [{ name: "fente.png", base64: b64(new Uint8Array(12)) }] });
    expect(r.status).toBe(400);
    expect(existsSync(join(root, "data/catalogue/fente.png"))).toBe(false);
    expect(existsSync(join(root, "data/catalogue/fente.md"))).toBe(false);
  });

  it("400 si le nom d'image est ../x.png", async () => {
    const r = await create({ images: [{ name: "../x.png", base64: b64(PNG) }] });
    expect(r.status).toBe(400);
    expect(existsSync(join(root, "data/x.png"))).toBe(false);
  });

  it("400 « base64 invalide » si l'image n'est pas du base64, rien d'écrit", async () => {
    const r = await create({ images: [{ name: "fente.png", base64: "!!pas du base64" }] });
    expect(r.status).toBe(400);
    expect((r.body as { error: string }).error).toMatch(/base64 invalide/);
    expect(existsSync(join(root, "data/catalogue/fente.png"))).toBe(false);
    expect(existsSync(join(root, "data/catalogue/fente.md"))).toBe(false);
  });

  it("PNG existant non référencé → écrasé, 200", async () => {
    await writeFile(join(root, "data/catalogue/fente.png"), new Uint8Array([0x89, 0x50]));
    const r = await create();
    expect(r.status).toBe(200);
    expect(new Uint8Array(await readFile(join(root, "data/catalogue/fente.png")))).toEqual(PNG);
  });

  it("PNG existant référencé par une note → 409, PNG intact", async () => {
    const r = await create({
      slug: "autre",
      data: exerciseData({
        name: "Autre",
        postures: [{ image: "gainage-lateral.png", label: "x" }],
      }),
      images: [{ name: "gainage-lateral.png", base64: b64(PNG) }],
    });
    expect(r.status).toBe(409);
    expect((await readFile(join(root, "data/catalogue/gainage-lateral.png"))).length).not.toBe(
      PNG.length,
    );
  });

  it("422 si la note serait invalide, aucun PNG laissé", async () => {
    const r = await create({
      data: exerciseData({ postures: [{ image: "autre.png", label: "x" }] }),
    });
    expect(r.status).toBe(422);
    expect(existsSync(join(root, "data/catalogue/fente.png"))).toBe(false);
  });
});

describe("POST image", () => {
  it("ajoute une posture à un exercice existant sous le nom suivant", async () => {
    const r = await call(
      req("POST", "/api/studio/image/planche", undefined, { type: "image/png", body: PNG }),
    );
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ name: "planche-2.png" });
    expect(existsSync(join(root, "catalogue/planche-2.png"))).toBe(true);
  });

  it("400 sans signature PNG ; 404 exercice inconnu", async () => {
    const bad = await call(
      req("POST", "/api/studio/image/planche", undefined, {
        type: "image/png",
        body: new Uint8Array(9),
      }),
    );
    expect(bad.status).toBe(400);
    const missing = await call(
      req("POST", "/api/studio/image/absent", undefined, { type: "image/png", body: PNG }),
    );
    expect(missing.status).toBe(404);
  });

  it("413 si le corps dépasse 10 Mo", async () => {
    const big = new Uint8Array(MAX_BODY + 1);
    big.set(PNG);
    const r = await call(
      req("POST", "/api/studio/image/planche", undefined, { type: "image/png", body: big }),
    );
    expect(r.status).toBe(413);
  });
});

describe("kind conseil", () => {
  const conseil = (over: Record<string, unknown> = {}, dataOver: Record<string, unknown> = {}) => ({
    kind: "conseil",
    slug: "nouveau",
    base: null,
    data: {
      text: "Souffler en montant",
      source: "moi",
      anchor: { exercice: "planche" },
      date: "2026-12-02",
      ...dataOver,
    },
    body: "Détail.\n",
    ...over,
  });
  const put = (body: unknown) => call(req("PUT", "/api/studio/note", body));

  it("PUT crée la note", async () => {
    const r = await put(conseil());
    expect(r.status).toBe(200);
    const text = await read("data/conseils/nouveau.md");
    expect(text).toContain("text: Souffler en montant");
    expect(text.endsWith("Détail.\n")).toBe(true);
  });

  it("texte de 121 caractères → 422 avec fields.text", async () => {
    const r = await put(conseil({}, { text: "x".repeat(121) }));
    expect(r.status).toBe(422);
    expect(Object.keys((r.body as { fields: Record<string, string> }).fields)).toContain("text");
    expect(existsSync(join(root, "data/conseils/nouveau.md"))).toBe(false);
  });

  it("ancre inconnue → 422", async () => {
    const r = await put(conseil({}, { anchor: { exercice: "inconnu" } }));
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toContain("introuvable");
  });

  it("texte avec saut de ligne → 422, rien écrit", async () => {
    const r = await put(conseil({}, { text: "Souffler\nen montant" }));
    expect(r.status).toBe(422);
    expect(existsSync(join(root, "data/conseils/nouveau.md"))).toBe(false);
  });

  it("PUT avec base périmée → 409, note intacte", async () => {
    const before = await read("data/conseils/coudes.md");
    const r = await put(conseil({ slug: "coudes", base: "0".repeat(64) }, { text: "Autre texte" }));
    expect(r.status).toBe(409);
    expect(await read("data/conseils/coudes.md")).toBe(before);
  });

  it("DELETE supprime la note", async () => {
    const s = await state();
    const r = await call(
      req("DELETE", "/api/studio/note", {
        kind: "conseil",
        slug: "coudes",
        base: s.versions["data/conseils/coudes.md"],
      }),
    );
    expect(r.status).toBe(200);
    expect(existsSync(join(root, "data/conseils/coudes.md"))).toBe(false);
  });

  it("exercice visé par un conseil : suppression refusée (422)", async () => {
    await call(
      req("POST", "/api/studio/exercise", {
        slug: "fente",
        data: exerciseData(),
        cues: [],
        notes: "",
        images: [{ name: "fente.png", base64: b64(PNG) }],
      }),
    );
    expect((await put(conseil({}, { anchor: { exercice: "fente" } }))).status).toBe(200);
    const s = await state();
    const r = await call(
      req("DELETE", "/api/studio/note", {
        kind: "exercise",
        slug: "fente",
        base: s.versions["data/catalogue/fente.md"],
      }),
    );
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toContain("data/conseils/");
    expect(existsSync(join(root, "data/catalogue/fente.md"))).toBe(true);
  });

  it("séance visée par un conseil : suppression refusée (422)", async () => {
    const libre = {
      kind: "seance",
      slug: "libre",
      base: null,
      data: {
        title: "Libre",
        phases: [
          { title: "Corps", steps: [{ id: "planche-1", slug: "planche", label: "Planche" }] },
        ],
      },
      body: "",
    };
    expect((await put(libre)).status).toBe(200);
    expect((await put(conseil({}, { anchor: { seance: "libre" } }))).status).toBe(200);
    const s = await state();
    const r = await call(
      req("DELETE", "/api/studio/note", {
        kind: "seance",
        slug: "libre",
        base: s.versions["data/seances/libre.md"],
      }),
    );
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toContain("data/conseils/");
  });

  it("kind inconnu : message mis à jour", async () => {
    const r = await put(conseil({ kind: "autre" }));
    expect(r.status).toBe(400);
    expect((r.body as { error: string }).error).toContain("conseil");
  });
});

describe("kind repere", () => {
  const repere = (over: Record<string, unknown> = {}, dataOver: Record<string, unknown> = {}) => ({
    kind: "repere",
    slug: "tractions",
    base: null,
    data: { label: "Tractions", kind: "nombre", paliers: [1, 3, 5], ...dataOver },
    body: "",
    ...over,
  });
  const put = (body: unknown) => call(req("PUT", "/api/studio/note", body));
  const del = async (slug: string) => {
    const s = await state();
    return call(
      req("DELETE", "/api/studio/note", {
        kind: "repere",
        slug,
        base: s.versions[`data/reperes/${slug}.md`],
      }),
    );
  };

  it("PUT crée data/reperes/<slug>.md", async () => {
    const r = await put(repere());
    expect(r.status).toBe(200);
    expect(await read("data/reperes/tractions.md")).toContain("label: Tractions");
  });

  it("frontmatter invalide → 422 avec fields, rien écrit", async () => {
    const r = await put(repere({}, { paliers: [5, 3] }));
    expect(r.status).toBe(422);
    expect(Object.keys((r.body as { fields: Record<string, string> }).fields)).toContain("paliers");
    expect(existsSync(join(root, "data/reperes/tractions.md"))).toBe(false);
  });

  it("création sur un slug pris → 409", async () => {
    expect((await put(repere())).status).toBe(200);
    expect((await put(repere())).status).toBe(409);
  });

  it("base périmée → 409, note intacte", async () => {
    await put(repere());
    const before = await read("data/reperes/tractions.md");
    const r = await put(repere({ base: "0".repeat(64) }, { label: "Autre" }));
    expect(r.status).toBe(409);
    expect(await read("data/reperes/tractions.md")).toBe(before);
  });

  it("DELETE d'un repère non cité le supprime", async () => {
    await put(repere());
    expect((await del("tractions")).status).toBe(200);
    expect(existsSync(join(root, "data/reperes/tractions.md"))).toBe(false);
  });

  it("DELETE d'un repère cité par une séance → 422 usedBy", async () => {
    await put(repere());
    const bilan = {
      kind: "seance",
      slug: "bilan-x",
      base: null,
      data: {
        title: "Bilan",
        phases: [
          {
            title: "Tests",
            steps: [
              { id: "e-1", label: "Marche" },
              { id: "t-1", repere: "tractions", label: "T" },
            ],
          },
        ],
      },
      body: "",
    };
    expect((await put(bilan)).status).toBe(200);
    const r = await del("tractions");
    expect(r.status).toBe(422);
    expect((r.body as { usedBy: string[] }).usedBy).toEqual(["bilan-x"]);
    expect(existsSync(join(root, "data/reperes/tractions.md"))).toBe(true);
  });
});

describe("DELETE note", () => {
  it("exercice utilisé → 422 avec les slugs de séances", async () => {
    const s = await state();
    const r = await call(
      req("DELETE", "/api/studio/note", {
        kind: "exercise",
        slug: "planche",
        base: s.versions["catalogue/planche.md"],
      }),
    );
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toContain("renfo-base");
    expect(existsSync(join(root, "catalogue/planche.md"))).toBe(true);
  });

  it("exercice dont une image sert un test → 422 qui nomme le test", async () => {
    await mkdir(join(root, "data/reperes"), { recursive: true });
    await writeFile(
      join(root, "data/reperes/mon-test.md"),
      "---\nlabel: Mon test\nkind: palier\npaliers: [a]\nimages: [fente.png]\n---\n",
    );
    await create();
    const s = await state();
    const r = await call(
      req("DELETE", "/api/studio/note", {
        kind: "exercise",
        slug: "fente",
        base: s.versions["data/catalogue/fente.md"],
      }),
    );
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toContain("Mon test");
    expect(existsSync(join(root, "data/catalogue/fente.png"))).toBe(true);
  });

  it("exercice libre : note et PNG retirés", async () => {
    await create();
    const s = await state();
    const r = await call(
      req("DELETE", "/api/studio/note", {
        kind: "exercise",
        slug: "fente",
        base: s.versions["data/catalogue/fente.md"],
      }),
    );
    expect(r.status).toBe(200);
    expect(existsSync(join(root, "data/catalogue/fente.md"))).toBe(false);
    expect(existsSync(join(root, "data/catalogue/fente.png"))).toBe(false);
  });

  it("409 si base périmée", async () => {
    const r = await call(
      req("DELETE", "/api/studio/note", {
        kind: "seance",
        slug: "renfo-base",
        base: "0".repeat(64),
      }),
    );
    expect(r.status).toBe(409);
  });

  const create = () =>
    call(
      req("POST", "/api/studio/exercise", {
        slug: "fente",
        data: exerciseData(),
        cues: [],
        notes: "",
        images: [{ name: "fente.png", base64: b64(PNG) }],
      }),
    );
});

describe("publication et compilation", () => {
  it("publie : note + PNG déplacés", async () => {
    const r = await call(req("POST", "/api/studio/publish/gainage-lateral"));
    expect(r.status).toBe(200);
    expect(existsSync(join(root, "catalogue/gainage-lateral.md"))).toBe(true);
    expect(existsSync(join(root, "catalogue/gainage-lateral.png"))).toBe(true);
    expect(existsSync(join(root, "data/catalogue/gainage-lateral.md"))).toBe(false);
    expect(existsSync(join(root, "data/catalogue/gainage-lateral.png"))).toBe(false);
  });

  it("publication : PNG manquant → 422, rien déplacé", async () => {
    await rm(join(root, "data/catalogue/gainage-lateral.png"));
    const r = await call(req("POST", "/api/studio/publish/gainage-lateral"));
    expect(r.status).toBe(422);
    expect(existsSync(join(root, "data/catalogue/gainage-lateral.md"))).toBe(true);
    expect(existsSync(join(root, "catalogue/gainage-lateral.md"))).toBe(false);
  });

  it("publication : slug inconnu → 404", async () => {
    const r = await call(req("POST", "/api/studio/publish/inconnu"));
    expect(r.status).toBe(404);
  });

  it("compile : écrit data/build/bundle.zip et rend sa taille", async () => {
    const r = await call(req("POST", "/api/studio/compile"));
    expect(r.status).toBe(200);
    const body = r.body as { path: string; bytes: number };
    expect(body.path).toBe("data/build/bundle.zip");
    expect(body.bytes).toBeGreaterThan(0);
    expect(existsSync(join(root, "data/build/bundle.zip"))).toBe(true);
  });
});

const withChange = `---
name: Automne
start: 2026-11-30
weeks: 4
goal: Régularité
blocks:
  - weeks: 2
    days:
      lun: { items: [{ seance: renfo-base, main: true }] }
  - weeks: 2
    days:
      lun: { items: [{ seance: renfo-base, main: true }] }
    changes:
      - { seance: renfo-base, step: planche-1, dose: { sets: 4 } }
---
`;

describe("état du bundle", () => {
  const ZIP = "data/build/bundle.zip";
  const stamp = (path: string, iso: string) => {
    const d = new Date(iso);
    return utimes(join(root, path), d, d);
  };

  it("sans bundle : state.bundle est null", async () => {
    expect((await state()).bundle).toBeNull();
  });

  it("après compile : date du fichier, rien de changé ; une séance réécrite apparaît", async () => {
    await call(req("POST", "/api/studio/compile"));
    await stamp(ZIP, "2100-01-01T10:00:00.000Z");
    const built = (await state()).bundle;
    expect(built).toEqual({ builtAt: "2100-01-01T10:00:00.000Z", changed: [] });

    await writeFile(
      join(root, "data/seances/renfo-base.md"),
      await read("data/seances/renfo-base.md"),
    );
    await stamp("data/seances/renfo-base.md", "2100-01-02T10:00:00.000Z");
    expect((await state()).bundle?.changed).toEqual([
      {
        kind: "seance",
        slug: "renfo-base",
        path: "data/seances/renfo-base.md",
        change: "modified",
      },
    ]);
  });

  it("PNG d'exercice plus récent que le zip : ligne exercice modifié", async () => {
    await call(req("POST", "/api/studio/compile"));
    await stamp(ZIP, "2100-01-01T10:00:00.000Z");
    await stamp("catalogue/planche.png", "2100-01-02T10:00:00.000Z");
    expect((await state()).bundle?.changed).toEqual([
      { kind: "exercise", slug: "planche", path: "catalogue/planche.png", change: "modified" },
    ]);
  });

  it("note listée dans bundle-sources.json puis supprimée : ligne deleted", async () => {
    await call(req("POST", "/api/studio/compile"));
    await stamp(ZIP, "2100-01-01T10:00:00.000Z");
    await rm(join(root, "data/seances/renfo-base.md"));
    expect((await state()).bundle?.changed).toContainEqual({
      kind: "seance",
      slug: "renfo-base",
      path: "data/seances/renfo-base.md",
      change: "deleted",
    });
  });

  it("sans bundle-sources.json : comportement d'avant, aucune deleted", async () => {
    await call(req("POST", "/api/studio/compile"));
    await stamp(ZIP, "2100-01-01T10:00:00.000Z");
    await rm(join(root, "data/build/bundle-sources.json"));
    await rm(join(root, "data/seances/renfo-base.md"));
    expect((await state()).bundle?.changed).toEqual([]);
    await writeFile(join(root, "data/build/bundle-sources.json"), "{pas du json");
    expect((await state()).bundle?.changed).toEqual([]);
  });

  it("compileToDisk écrit bundle-sources.json (notes et PNG lus)", async () => {
    await call(req("POST", "/api/studio/compile"));
    const { paths } = JSON.parse(await read("data/build/bundle-sources.json")) as {
      paths: string[];
    };
    expect(paths).toContain("catalogue/planche.md");
    expect(paths).toContain("catalogue/planche.png");
    expect(paths).toEqual([...paths].sort());
  });

  it("GET bundle : zip servi ; absent → 404", async () => {
    const missing = await call(req("GET", "/api/studio/bundle"));
    expect(missing.status).toBe(404);
    expect((missing.body as { error: string }).error).toBe(
      "aucun bundle : Préparer pour le téléphone",
    );
    await call(req("POST", "/api/studio/compile"));
    const r = await call(req("GET", "/api/studio/bundle"));
    expect(r.status).toBe(200);
    expect(r.type).toBe("zip");
    expect(responseHeaders("application/zip")["Content-Type"]).toBe("application/zip");
    expect((r.body as Uint8Array).length).toBeGreaterThan(0);
    expect(
      Buffer.from(r.body as Uint8Array)
        .subarray(0, 2)
        .toString(),
    ).toBe("PK");
  });
});

describe("report des niveaux", () => {
  beforeEach(() => writeFile(join(root, "data/programmes/automne.md"), withChange));

  it("programme en cours → refusé (422), séance inchangée", async () => {
    const path = "data/seances/renfo-base.md";
    const before = await read(path);
    const now = at("2026-12-02");
    const plan = await call(req("GET", "/api/studio/carry-levels/automne"), now);
    expect(plan.status).toBe(200);
    expect((plan.body as { allowed: boolean }).allowed).toBe(false);
    const s = await state();
    const r = await call(
      req("POST", "/api/studio/carry-levels/automne", { bases: { [path]: s.versions[path] } }),
      now,
    );
    expect(r.status).toBe(422);
    expect(await read(path)).toBe(before);
  });

  it("programme terminé → doses écrites dans la séance", async () => {
    const path = "data/seances/renfo-base.md";
    const now = at("2027-01-04");
    const plan = await call(req("GET", "/api/studio/carry-levels/automne"), now);
    expect(plan.body).toMatchObject({
      allowed: true,
      updates: [{ seance: "renfo-base", step: "planche-1" }],
    });
    const s = await state();
    const r = await call(
      req("POST", "/api/studio/carry-levels/automne", { bases: { [path]: s.versions[path] } }),
      now,
    );
    expect(r.status).toBe(200);
    const data = parseNote(await read(path)).data as {
      phases: { steps: { id: string; dose?: unknown }[] }[];
    };
    expect(data.phases[0].steps.find((x) => x.id === "planche-1")?.dose).toEqual({ sets: 4 });
  });

  it("409 si une séance touchée a changé depuis", async () => {
    const r = await call(
      req("POST", "/api/studio/carry-levels/automne", {
        bases: { "data/seances/renfo-base.md": "0".repeat(64) },
      }),
      at("2027-01-04"),
    );
    expect(r.status).toBe(409);
  });

  it("404 programme inconnu", async () => {
    expect((await call(req("GET", "/api/studio/carry-levels/absent"))).status).toBe(404);
  });
});

describe("propositions", () => {
  const POINT = "data/propositions/2026-12-07-point.md";
  const SEANCE = "data/propositions/2026-12-07-mobilite.md";
  const PROG = "data/programmes/automne.md";
  const now = at("2026-12-02");
  const url = (slug: string, action: string) => `/api/studio/proposition/${slug}/${action}`;
  const POINT_SLUG = "2026-12-07-point";
  const SEANCE_SLUG = "2026-12-07-mobilite";

  const decide = async (item: string, decision: string, extra: object = {}) => {
    const s = await state();
    return call(
      req("PUT", url(POINT_SLUG, "decision"), {
        base: s.versions[POINT],
        item,
        decision,
        ...extra,
      }),
      now,
    );
  };
  const decideAll = async () => {
    expect((await decide("i1", "accepted")).status).toBe(200);
    expect((await decide("i2", "seen")).status).toBe(200);
  };
  const applyBody = async () => {
    const s = await state();
    return { base: s.versions[POINT], programmeBase: s.versions[PROG] };
  };

  it("l'état contient les propositions et leur version", async () => {
    const s = await state();
    expect(s.propositions.map((p) => p.slug).sort()).toEqual([SEANCE_SLUG, POINT_SLUG]);
    expect(s.versions[POINT]).toBeTypeOf("string");
    expect(s.versions[SEANCE]).toBeTypeOf("string");
    expect(Array.isArray(s.journal)).toBe(true);
  });

  it("decision : note réécrite, corps préservé, status open", async () => {
    const r = await decide("i1", "accepted");
    expect(r.status).toBe(200);
    const note = parseNote(await read(POINT));
    const data = note.data as { status: string; items: { id: string; decision?: string }[] };
    expect(data.status).toBe("open");
    expect(data.items.find((i) => i.id === "i1")?.decision).toBe("accepted");
    expect(note.body).toContain("Point de fixture");
  });

  it("decision : base périmée → 409, décision interdite → 422, slug invalide → 400", async () => {
    const before = await read(POINT);
    const stale = await call(
      req("PUT", url(POINT_SLUG, "decision"), {
        base: "0".repeat(64),
        item: "i1",
        decision: "accepted",
      }),
      now,
    );
    expect(stale.status).toBe(409);
    expect((stale.body as { error: string }).error).toBe("note modifiée ailleurs, recharger");
    expect((await decide("i2", "accepted")).status).toBe(422);
    expect((await call(req("PUT", url("..%2Fx", "decision"), {}), now)).status).toBe(400);
    expect(await read(POINT)).toBe(before);
  });

  it("apply : programme coupé, proposition done avec outcome, semaine renvoyée", async () => {
    await decideAll();
    const r = await call(req("POST", url(POINT_SLUG, "apply"), await applyBody()), now);
    expect(r.status).toBe(200);
    const body = r.body as { outcomes: { id: string; outcome: string }[]; week: number };
    expect(body.week).toBe(2);
    expect(body.outcomes).toEqual([{ id: "i1", outcome: "applied" }]);
    const prog = parseNote(await read(PROG)).data as { blocks: { weeks: number }[] };
    expect(prog.blocks.map((b) => b.weeks)).toEqual([1, 1]);
    const prop = parseNote(await read(POINT)).data as {
      status: string;
      items: { outcome?: string }[];
    };
    expect(prop.status).toBe("done");
    expect(prop.items[0].outcome).toBe("applied");
  });

  it("apply : programmeBase périmée → 409, rien modifié", async () => {
    await decideAll();
    const b = await applyBody();
    const [p1, p2] = [await read(POINT), await read(PROG)];
    const r = await call(
      req("POST", url(POINT_SLUG, "apply"), { ...b, programmeBase: "0".repeat(64) }),
      now,
    );
    expect(r.status).toBe(409);
    expect([await read(POINT), await read(PROG)]).toEqual([p1, p2]);
  });

  it("apply sur une note done → 422", async () => {
    await decideAll();
    expect((await call(req("POST", url(POINT_SLUG, "apply"), await applyBody()), now)).status).toBe(
      200,
    );
    const r = await call(req("POST", url(POINT_SLUG, "apply"), await applyBody()), now);
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toBe("proposition déjà traitée");
  });

  it("apply : programme fini → 422 avec la raison, rien écrit", async () => {
    await decideAll();
    const [p1, p2] = [await read(POINT), await read(PROG)];
    const r = await call(
      req("POST", url(POINT_SLUG, "apply"), await applyBody()),
      at("2026-12-09"),
    );
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toContain("programme fini");
    expect([await read(POINT), await read(PROG)]).toEqual([p1, p2]);
  });

  it.skipIf(process.getuid?.() === 0)(
    "apply : échec d'écriture de la proposition → programme restauré",
    async () => {
      await decideAll();
      const b = await applyBody();
      const prog = await read(PROG);
      const original = await read(POINT);
      const dir = join(root, "data/propositions");
      await chmod(dir, 0o555);
      try {
        const r = await call(req("POST", url(POINT_SLUG, "apply"), b), now);
        expect(r.status).toBe(500);
        expect((r.body as { error: string }).error).toMatch(/EACCES/);
        expect(await read(PROG)).toBe(prog);
        expect(await read(POINT)).toBe(original);
      } finally {
        await chmod(dir, 0o755);
      }
    },
  );

  it("apply : panne de la proposition (dossier inscriptible) → proposition et programme intacts", async () => {
    await decideAll();
    const b = await applyBody();
    const [original, prog] = [await read(POINT), await read(PROG)];
    failing.suffixes = ["2026-12-07-point.md"];
    const r = await call(req("POST", url(POINT_SLUG, "apply"), b), now);
    expect(r.status).toBe(500);
    expect(await read(POINT)).toBe(original);
    expect(await read(PROG)).toBe(prog);
  });

  it("seance : panne de la proposition → proposition intacte, séance créée retirée", async () => {
    const s = await state();
    const original = await read(SEANCE);
    failing.suffixes = ["2026-12-07-mobilite.md"];
    const r = await call(
      req("POST", url(SEANCE_SLUG, "seance"), { base: s.versions[SEANCE], slug: "mobilite" }),
      now,
    );
    expect(r.status).toBe(500);
    expect(await read(SEANCE)).toBe(original);
    expect(existsSync(join(root, "data/seances/mobilite.md"))).toBe(false);
  });

  it("apply : étape mise en pause après coup → item blocked, les autres appliqués", async () => {
    const two = (await read(POINT)).replace(
      "  - id: i2",
      `  - id: i3
    seance: renfo-base
    step: pont-1
    action: up
    to: { sets: 2, reps: 8 }
    why: Test.
  - id: i2`,
    );
    await writeFile(join(root, POINT), two);
    expect((await decide("i1", "accepted")).status).toBe(200);
    expect((await decide("i3", "accepted")).status).toBe(200);
    expect((await decide("i2", "seen")).status).toBe(200);
    const seancePath = join(root, "data/seances/renfo-base.md");
    await writeFile(
      seancePath,
      (await readFile(seancePath, "utf8")).replace(
        "{ id: pont-1, slug: pont-fessier, label: Pont fessier }",
        "{ id: pont-1, slug: pont-fessier, label: Pont fessier, status: paused }",
      ),
    );
    const r = await call(req("POST", url(POINT_SLUG, "apply"), await applyBody()), now);
    expect(r.status).toBe(200);
    const outcomes = (r.body as { outcomes: { id: string; outcome: string }[] }).outcomes;
    expect(outcomes.map((o) => [o.id, o.outcome])).toEqual([
      ["i1", "applied"],
      ["i3", "blocked"],
    ]);
  });

  it("apply : programme introuvable → 422, rien écrit", async () => {
    const bad = (await read(POINT)).replace("programme: automne", "programme: absent");
    await writeFile(join(root, POINT), bad);
    const s = await state();
    const r = await call(
      req("POST", url(POINT_SLUG, "apply"), { base: s.versions[POINT], programmeBase: "x" }),
      now,
    );
    expect(r.status).toBe(422);
    expect(await read(POINT)).toBe(bad);
  });

  it("apply : `from` différent de la dose résolue → obsolète, seule la proposition est écrite", async () => {
    const text = (await read(POINT)).replace("hold: 20 }", "hold: 25 }");
    await writeFile(join(root, POINT), text);
    await decideAll();
    const prog = await read(PROG);
    const r = await call(req("POST", url(POINT_SLUG, "apply"), await applyBody()), now);
    expect(r.status).toBe(200);
    expect((r.body as { outcomes: { outcome: string }[] }).outcomes[0].outcome).toBe("obsolete");
    expect(await read(PROG)).toBe(prog);
    expect((parseNote(await read(POINT)).data as { status: string }).status).toBe("done");
  });

  it("close : point non décidé → 422 ; tout décidé → done, programme intact", async () => {
    const s = await state();
    const refused = await call(
      req("POST", url(POINT_SLUG, "close"), { base: s.versions[POINT] }),
      now,
    );
    expect(refused.status).toBe(422);
    await decideAll();
    const prog = await read(PROG);
    const r = await call(
      req("POST", url(POINT_SLUG, "close"), { base: (await state()).versions[POINT] }),
      now,
    );
    expect(r.status).toBe(200);
    expect((parseNote(await read(POINT)).data as { status: string }).status).toBe("done");
    expect(await read(PROG)).toBe(prog);
    const again = await call(
      req("POST", url(POINT_SLUG, "close"), { base: (await state()).versions[POINT] }),
      now,
    );
    expect(again.status).toBe(422);
  });

  it("close : proposition de séance → done", async () => {
    const s = await state();
    const r = await call(req("POST", url(SEANCE_SLUG, "close"), { base: s.versions[SEANCE] }), now);
    expect(r.status).toBe(200);
    expect((parseNote(await read(SEANCE)).data as { status: string }).status).toBe("done");
  });

  it("seance : crée la note et clôt la proposition", async () => {
    const s = await state();
    const r = await call(
      req("POST", url(SEANCE_SLUG, "seance"), { base: s.versions[SEANCE], slug: "mobilite" }),
      now,
    );
    expect(r.status).toBe(200);
    expect((r.body as { slug: string }).slug).toBe("mobilite");
    const note = parseNote(await read("data/seances/mobilite.md"));
    expect((note.data as { title: string }).title).toBe("Mobilité");
    expect(note.body).toBe("");
    expect((parseNote(await read(SEANCE)).data as { status: string }).status).toBe("done");
  });

  it("seance : une proposition portant variantOf l'écrit dans la note", async () => {
    await writeFile(
      join(root, SEANCE),
      `---
kind: seance
date: 2026-12-07
status: open
summary: Variante légère
slug: renfo-leger
variantOf: renfo-base
seance:
  title: Renfo léger
  light: true
  phases:
    - title: Corps
      steps:
        - { id: gainage-1, slug: gainage-lateral, label: Gainage latéral, dose: { sets: 1, hold: 20 } }
---
Raisonnement.
`,
    );
    const s = await state();
    const r = await call(
      req("POST", url(SEANCE_SLUG, "seance"), { base: s.versions[SEANCE], slug: "renfo-leger" }),
      now,
    );
    expect(r.status).toBe(200);
    const note = parseNote(await read("data/seances/renfo-leger.md"));
    expect((note.data as { variantOf?: string }).variantOf).toBe("renfo-base");
  });

  it("seance : slug pris → 409, slug invalide → 400, rien écrit", async () => {
    const s = await state();
    const before = await read(SEANCE);
    const taken = await call(
      req("POST", url(SEANCE_SLUG, "seance"), { base: s.versions[SEANCE], slug: "renfo-base" }),
      now,
    );
    expect(taken.status).toBe(409);
    expect((taken.body as { error: string }).error).toBe(
      "data/seances/renfo-base.md : existe déjà",
    );
    const bad = await call(
      req("POST", url(SEANCE_SLUG, "seance"), { base: s.versions[SEANCE], slug: "../x" }),
      now,
    );
    expect(bad.status).toBe(400);
    expect(await read(SEANCE)).toBe(before);
  });

  describe("brouillon et acceptation modifiée", () => {
    const edited = (over: Record<string, unknown> = {}) => ({
      title: "Mobilité modifiée",
      phases: [
        {
          title: "Corps",
          steps: [
            {
              id: "pont-1",
              slug: "pont-fessier",
              label: "Pont fessier",
              dose: { sets: 3, reps: 8 },
            },
          ],
        },
      ],
      ...over,
    });
    const put = async (body: object) => call(req("PUT", url(SEANCE_SLUG, "seance"), body), now);

    it("PUT remplace la séance, garde status, summary et les sources encore valides", async () => {
      const s = await state();
      const r = await put({ base: s.versions[SEANCE], seance: edited(), variantOf: "renfo-base" });
      expect(r.status).toBe(200);
      const data = parseNote(await read(SEANCE)).data as {
        seance: { title: string };
        variantOf?: string;
        status: string;
        summary: string;
        sources: unknown[];
      };
      expect(data.seance.title).toBe("Mobilité modifiée");
      expect(data.variantOf).toBe("renfo-base");
      expect(data.status).toBe("open");
      expect(data.summary).toBe("Petite séance de mobilité");
      expect(data.sources).toEqual([{ step: "pont-1", text: "Exercice simple et court" }]);
      // variantOf retiré quand absent
      const again = await put({ base: (await state()).versions[SEANCE], seance: edited() });
      expect(again.status).toBe(200);
      expect(parseNote(await read(SEANCE)).data).not.toHaveProperty("variantOf");
    });

    it("PUT : une source dont l'étape a disparu est retirée", async () => {
      const s = await state();
      const seance = edited({
        phases: [{ title: "Corps", steps: [{ id: "libre-1", label: "Marche", detail: "2 min" }] }],
      });
      expect((await put({ base: s.versions[SEANCE], seance })).status).toBe(200);
      expect((parseNote(await read(SEANCE)).data as { sources: unknown[] }).sources).toEqual([]);
    });

    it("PUT : base périmée → 409, déjà traitée → 422, invalide → 422 sans écriture", async () => {
      const s = await state();
      const before = await read(SEANCE);
      expect((await put({ base: "périmée", seance: edited() })).status).toBe(409);
      const bad = await put({ base: s.versions[SEANCE], seance: { title: "x" } });
      expect(bad.status).toBe(422);
      expect((bad.body as { errors?: string[] }).errors?.length).toBeGreaterThan(0);
      expect(await read(SEANCE)).toBe(before);
      await call(req("POST", url(SEANCE_SLUG, "close"), { base: s.versions[SEANCE] }), now);
      const done = await put({ base: (await state()).versions[SEANCE], seance: edited() });
      expect(done.status).toBe(422);
      expect((done.body as { error: string }).error).toBe("proposition déjà traitée");
    });

    it("POST seance avec seance : écrit cette séance, proposition done", async () => {
      const s = await state();
      const r = await call(
        req("POST", url(SEANCE_SLUG, "seance"), {
          base: s.versions[SEANCE],
          slug: "mobilite",
          seance: edited(),
        }),
        now,
      );
      expect(r.status).toBe(200);
      expect(
        (parseNote(await read("data/seances/mobilite.md")).data as { title: string }).title,
      ).toBe("Mobilité modifiée");
      expect((parseNote(await read(SEANCE)).data as { status: string }).status).toBe("done");
    });

    it("POST seance avec seance invalide → 422, rien écrit", async () => {
      const s = await state();
      const r = await call(
        req("POST", url(SEANCE_SLUG, "seance"), {
          base: s.versions[SEANCE],
          slug: "mobilite",
          seance: { title: "x" },
        }),
        now,
      );
      expect(r.status).toBe(422);
      expect(existsSync(join(root, "data/seances/mobilite.md"))).toBe(false);
    });
  });

  it("proposition en erreur (exercice inconnu) → apply et seance 422", async () => {
    const text = (await read(SEANCE)).replace("slug: pont-fessier", "slug: inconnu");
    await writeFile(join(root, SEANCE), text);
    const s = await state();
    const base = s.versions[SEANCE];
    const r1 = await call(req("POST", url(SEANCE_SLUG, "seance"), { base, slug: "mob" }), now);
    expect(r1.status).toBe(422);
    expect(existsSync(join(root, "data/seances/mob.md"))).toBe(false);
    const r2 = await call(
      req("POST", url(SEANCE_SLUG, "apply"), { base, programmeBase: s.versions[PROG] }),
      now,
    );
    expect(r2.status).toBe(422);
  });
});

describe("propositions conseil", () => {
  const SLUG = "2026-12-08-conseils";
  const PATH = `data/propositions/${SLUG}.md`;
  const VIEUX = "data/conseils/vieux.md";
  const now = at("2026-12-09");
  const url = (action: string) => `/api/studio/proposition/${SLUG}/${action}`;
  const vieux = `---
text: Ancien conseil du coach
source: coach
anchor: { exercice: planche }
date: 2026-11-01
---
Raisonnement d'origine.
`;
  const proposition = `---
kind: conseil
date: 2026-12-08
status: open
summary: Conseils de fixture
items:
  - id: c1
    anchor: { exercice: planche }
    text: Souffler en montant
    why: Première semaine.
    refs: [data/savoir/sport/exemple.md]
  - id: c2
    action: deactivate
    target: vieux
    why: Acquis.
---
Raisonnement de fixture.
`;

  beforeEach(async () => {
    await writeFile(join(root, VIEUX), vieux);
    await writeFile(join(root, PATH), proposition);
  });

  const decide = async (item: string, decision: string, extra: object = {}) => {
    const s = await state();
    return call(
      req("PUT", url("decision"), { base: s.versions[PATH], item, decision, ...extra }),
      now,
    );
  };
  const decideAll = async () => {
    expect((await decide("c1", "modified", { final: "Souffler en remontant" })).status).toBe(200);
    expect((await decide("c2", "accepted")).status).toBe(200);
  };
  const applyBody = async () => {
    const s = await state();
    return { base: s.versions[PATH], bases: { [VIEUX]: s.versions[VIEUX] } };
  };

  it("decision : note réécrite avec final, corps préservé", async () => {
    await decideAll();
    const note = parseNote(await read(PATH));
    const data = note.data as { status: string; items: { decision?: string; final?: string }[] };
    expect(data.status).toBe("open");
    expect(data.items[0]).toMatchObject({ decision: "modified", final: "Souffler en remontant" });
    expect(data.items[1].decision).toBe("accepted");
    expect(note.body).toBe("Raisonnement de fixture.\n");
  });

  it("decision : modified sur deactivate → 422, final non texte → 400", async () => {
    const before = await read(PATH);
    expect((await decide("c2", "modified", { final: "x" })).status).toBe(422);
    expect((await decide("c1", "modified", { final: { reps: 3 } })).status).toBe(400);
    expect((await decide("c1", "modified", { final: "x".repeat(121) })).status).toBe(422);
    expect(await read(PATH)).toBe(before);
  });

  it("apply : notes écrites et proposition done, sans programmeBase", async () => {
    await decideAll();
    const r = await call(req("POST", url("apply"), await applyBody()), now);
    expect(r.status).toBe(200);
    expect((r.body as { outcomes: unknown[] }).outcomes).toEqual([
      { id: "c1", outcome: "applied" },
      { id: "c2", outcome: "applied" },
    ]);
    const added = parseNote(await read("data/conseils/planche-1.md"));
    expect(added.data).toEqual({
      text: "Souffler en remontant",
      source: "coach",
      anchor: { exercice: "planche" },
      date: "2026-12-09",
      ref: "data/savoir/sport/exemple.md",
      active: true,
    });
    expect(added.body).toBe("Première semaine.\n");
    const off = parseNote(await read(VIEUX));
    expect((off.data as { active: boolean }).active).toBe(false);
    expect(off.body).toBe("Raisonnement d'origine.\n");
    const prop = parseNote(await read(PATH)).data as { status: string };
    expect(prop.status).toBe("done");
    expect((await state()).errors).toEqual([]);
  });

  it("apply : panne de la proposition → aucune note de conseil créée, cible et proposition intactes", async () => {
    await decideAll();
    const b = await applyBody();
    const original = await read(PATH);
    failing.suffixes = [`${SLUG}.md`];
    const r = await call(req("POST", url("apply"), b), now);
    expect(r.status).toBe(500);
    expect(existsSync(join(root, "data/conseils/planche-1.md"))).toBe(false);
    expect(await read(VIEUX)).toBe(vieux);
    expect(await read(PATH)).toBe(original);
  });

  it("apply : bases absente ou périmée pour une cible deactivate → 409, rien écrit", async () => {
    await decideAll();
    const b = await applyBody();
    const original = await read(PATH);
    const missing = await call(req("POST", url("apply"), { base: b.base }), now);
    expect(missing.status).toBe(409);
    expect((missing.body as { error: string }).error).toBe(
      `${VIEUX} : note modifiée ailleurs, recharger`,
    );
    const stale = await call(
      req("POST", url("apply"), { base: b.base, bases: { [VIEUX]: "0".repeat(64) } }),
      now,
    );
    expect(stale.status).toBe(409);
    expect(await read(PATH)).toBe(original);
    expect(await read(VIEUX)).toBe(vieux);
    expect(existsSync(join(root, "data/conseils/planche-1.md"))).toBe(false);
  });

  it("apply : note x-1 illisible sur disque → l'ajout prend x-2, pas de 409", async () => {
    await writeFile(join(root, "data/conseils/planche-1.md"), "---\ntext: [pas fermé\n---\n");
    await decideAll();
    const r = await call(req("POST", url("apply"), await applyBody()), now);
    expect(r.status).toBe(200);
    expect(existsSync(join(root, "data/conseils/planche-2.md"))).toBe(true);
    expect(await read("data/conseils/planche-1.md")).toBe("---\ntext: [pas fermé\n---\n");
  });

  it("apply : désactivation d'un conseil non coach sans bases → item bloqué, pas 409", async () => {
    await writeFile(join(root, VIEUX), vieux.replace("source: coach", "source: moi"));
    await decideAll();
    const s = await state();
    const r = await call(req("POST", url("apply"), { base: s.versions[PATH] }), now);
    expect(r.status).toBe(200);
    expect((r.body as { outcomes: unknown[] }).outcomes).toEqual([
      { id: "c1", outcome: "applied" },
      { id: "c2", outcome: "blocked", outcomeNote: "seuls les conseils du coach" },
    ]);
  });

  it("apply : désactivation d'un conseil déjà inactif sans bases → item bloqué, pas 409", async () => {
    await writeFile(join(root, VIEUX), vieux.replace("date:", "active: false\ndate:"));
    await decideAll();
    const s = await state();
    const r = await call(req("POST", url("apply"), { base: s.versions[PATH] }), now);
    expect(r.status).toBe(200);
    expect((r.body as { outcomes: unknown[] }).outcomes[1]).toMatchObject({
      id: "c2",
      outcome: "blocked",
    });
  });

  it("decision sur proposition périmée → 409", async () => {
    const s = await state();
    const r = await call(
      req("PUT", url("decision"), {
        base: "0".repeat(64),
        item: "c1",
        decision: "accepted",
      }),
      now,
    );
    expect(s.versions[PATH]).toBeDefined();
    expect(r.status).toBe(409);
  });

  it("apply : ajout sur exercice caution → item bloqué, aucune note écrite", async () => {
    const seance = "data/seances/renfo-base.md";
    await writeFile(
      join(root, seance),
      (await read(seance)).replace(
        "{ id: planche-1, slug: planche, label: Planche }",
        "{ id: planche-1, slug: planche, label: Planche, status: caution }",
      ),
    );
    await decideAll();
    const r = await call(req("POST", url("apply"), await applyBody()), now);
    expect(r.status).toBe(200);
    expect((r.body as { outcomes: unknown[] }).outcomes[0]).toEqual({
      id: "c1",
      outcome: "blocked",
      outcomeNote: "exercice en pause ou en prudence : voir avec le soignant",
    });
    expect(existsSync(join(root, "data/conseils/planche-1.md"))).toBe(false);
  });

  it("apply : bases mal formée → 400", async () => {
    await decideAll();
    const b = await applyBody();
    const r = await call(req("POST", url("apply"), { base: b.base, bases: [] }), now);
    expect(r.status).toBe(400);
  });

  it("apply : cible supprimée entre-temps → item blocked, l'ajout appliqué", async () => {
    await decideAll();
    const b = await applyBody();
    await rm(join(root, VIEUX));
    const r = await call(
      req("POST", url("apply"), { ...b, base: (await state()).versions[PATH] }),
      now,
    );
    expect(r.status).toBe(200);
    expect((r.body as { outcomes: unknown[] }).outcomes).toEqual([
      { id: "c1", outcome: "applied" },
      { id: "c2", outcome: "blocked", outcomeNote: "conseil introuvable" },
    ]);
    expect(existsSync(join(root, "data/conseils/planche-1.md"))).toBe(true);
  });

  it("apply sur une note done → 422 ; apply non décidé → 422", async () => {
    const early = await call(req("POST", url("apply"), await applyBody()), now);
    expect(early.status).toBe(422);
    await decideAll();
    expect((await call(req("POST", url("apply"), await applyBody()), now)).status).toBe(200);
    const r = await call(req("POST", url("apply"), await applyBody()), now);
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toBe("proposition déjà traitée");
  });

  it("close : non décidé → 422 ; tout refusé → done, rien écrit", async () => {
    const s = await state();
    expect((await call(req("POST", url("close"), { base: s.versions[PATH] }), now)).status).toBe(
      422,
    );
    expect((await decide("c1", "refused")).status).toBe(200);
    expect((await decide("c2", "refused")).status).toBe(200);
    const r = await call(req("POST", url("close"), { base: (await state()).versions[PATH] }), now);
    expect(r.status).toBe(200);
    expect((parseNote(await read(PATH)).data as { status: string }).status).toBe("done");
    expect(await read(VIEUX)).toBe(vieux);
  });

  it("seance depuis une proposition conseil → 422", async () => {
    const s = await state();
    const r = await call(req("POST", url("seance"), { base: s.versions[PATH], slug: "x" }), now);
    expect(r.status).toBe(422);
  });
});

describe("proposition de programme", () => {
  const OBJ = [
    "---",
    "objectifs:",
    "  - { id: souplesse-hanches, texte: Souplesse des hanches, rang: prioritaire }",
    "  - { id: entretien-cardio, texte: Entretien cardio, rang: general }",
    "---",
    "",
  ].join("\n");
  const REP = [
    "repartition:",
    "  - { objectif: souplesse-hanches, ou: [renfo-base] }",
    "  - { objectif: entretien-cardio, ou: [velo] }",
  ];
  const DAYS = [
    "      days:",
    "        lun: { items: [{ seance: renfo-base, main: true }] }",
    "        mer: { items: [{ activity: velo, label: Vélo, main: true }] }",
  ];
  const note = (lines: string[]) =>
    [
      "---",
      "kind: programme",
      "date: 2026-12-03",
      "status: open",
      "summary: Essai",
      ...lines,
      "---",
      "",
    ].join("\n");
  const COMPLET = (start: string, slug = "hiver", seances = "") =>
    note([
      `programme: ${slug}`,
      ...(seances ? [`seances: [${seances}]`] : []),
      "complet:",
      "  name: Hiver",
      `  start: ${start}`,
      "  weeks: 2",
      "  goal: Souplesse",
      "  blocks:",
      "    - weeks: 2",
      ...DAYS,
      ...REP,
    ]);
  const SUITE = note([
    "programme: automne",
    "suite:",
    "  blocks:",
    "    - weeks: 2",
    ...DAYS,
    ...REP,
  ]);
  const P = "data/propositions/2026-12-03-programme.md";
  const SLUG = "2026-12-03-programme";
  const AUTOMNE = "data/programmes/automne.md";
  const url = (a: string) => `/api/studio/proposition/${SLUG}/${a}`;
  const now = at("2026-12-02");
  const put = (text: string) => writeFile(join(root, P), text);
  const versions = async () => (await state()).versions;

  beforeEach(async () => {
    await mkdir(join(root, "data/profil"), { recursive: true });
    await writeFile(join(root, "data/profil/objectifs.md"), OBJ);
  });

  it("brouillon enregistré puis relu", async () => {
    await put(COMPLET("2026-12-07"));
    const base = (await versions())[P];
    const r = await call(
      req("PUT", url("programme"), {
        base,
        complet: {
          name: "Hiver bis",
          start: "2026-12-14",
          weeks: 2,
          goal: "Souplesse",
          blocks: [
            {
              weeks: 2,
              days: {
                lun: { items: [{ seance: "renfo-base", main: true }] },
                mer: { items: [{ activity: "velo", label: "Vélo", main: true }] },
              },
            },
          ],
        },
      }),
      now,
    );
    expect(r.status).toBe(200);
    const data = parseNote(await read(P)).data as { complet: { name: string } };
    expect(data.complet.name).toBe("Hiver bis");
  });

  it("brouillon invalide : 422 avec fields", async () => {
    await put(COMPLET("2026-12-07"));
    const r = await call(
      req("PUT", url("programme"), { base: (await versions())[P], complet: { name: "x" } }),
      now,
    );
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toBe("brouillon invalide");
    expect((r.body as { fields?: unknown }).fields).toBeDefined();
  });

  it("acceptation complète : écrit le programme, proposition done", async () => {
    await put(COMPLET("2026-12-07"));
    const r = await call(req("POST", url("programme"), { base: (await versions())[P] }), now);
    expect(r.status).toBe(200);
    expect((r.body as { slug: string }).slug).toBe("hiver");
    const prog = parseNote(await read("data/programmes/hiver.md"));
    expect((prog.data as { name: string }).name).toBe("Hiver");
    expect(prog.body).toBe("");
    expect((parseNote(await read(P)).data as { status: string }).status).toBe("done");
  });

  it("slug de programme existant : 409", async () => {
    await put(COMPLET("2026-12-07", "automne"));
    const before = await read(AUTOMNE);
    const r = await call(req("POST", url("programme"), { base: (await versions())[P] }), now);
    expect(r.status).toBe(409);
    expect(await read(AUTOMNE)).toBe(before);
  });

  it("début passé : 422", async () => {
    await put(COMPLET("2026-11-23"));
    const r = await call(req("POST", url("programme"), { base: (await versions())[P] }), now);
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toBe("début passé : choisir un lundi à venir");
    expect(existsSync(join(root, "data/programmes/hiver.md"))).toBe(false);
  });

  it("séance citée encore ouverte : 422 avec l'id", async () => {
    await put(COMPLET("2026-12-07", "hiver", "2026-12-07-mobilite"));
    const r = await call(req("POST", url("programme"), { base: (await versions())[P] }), now);
    expect(r.status).toBe(422);
    expect((r.body as { error: string }).error).toContain(
      "séances à relire d'abord : 2026-12-07-mobilite",
    );
    expect(existsSync(join(root, "data/programmes/hiver.md"))).toBe(false);
  });

  it("suite : programmeBase périmé → 409, aucun fichier modifié", async () => {
    await put(SUITE);
    const v = await versions();
    const stale = v[AUTOMNE];
    const autre = (await read(AUTOMNE)).replace("Régularité", "Autre but");
    await writeFile(join(root, AUTOMNE), autre);
    const r = await call(req("POST", url("programme"), { base: v[P], programmeBase: stale }), now);
    expect(r.status).toBe(409);
    expect(await read(AUTOMNE)).toBe(autre);
    expect(await read(P)).toBe(SUITE);
  });

  it("suite : programmeBase périmé + blocs en erreur → 409 (pas 422)", async () => {
    await put(SUITE);
    const v = await versions();
    const autre = (await read(AUTOMNE)).replace("Régularité", "Autre but");
    await writeFile(join(root, AUTOMNE), autre);
    const r = await call(
      req("POST", url("programme"), {
        base: v[P],
        programmeBase: v[AUTOMNE],
        blocks: [{ weeks: 2, days: { lun: { items: [{ seance: "renfo-base", main: true }] } } }],
      }),
      now,
    );
    expect(r.status).toBe(409);
    expect(await read(AUTOMNE)).toBe(autre);
  });

  it("suite : programmeBase absent → 400", async () => {
    await put(SUITE);
    const r = await call(req("POST", url("programme"), { base: (await versions())[P] }), now);
    expect(r.status).toBe(400);
  });

  it("suite acceptée : weeks recalculé, blocs passés intacts, corps gardé", async () => {
    await put(SUITE);
    await writeFile(join(root, AUTOMNE), `${await read(AUTOMNE)}\nMes notes.\n`);
    const v = await versions();
    const r = await call(
      req("POST", url("programme"), { base: v[P], programmeBase: v[AUTOMNE] }),
      now,
    );
    expect(r.status).toBe(200);
    const prog = parseNote(await read(AUTOMNE));
    const data = prog.data as { weeks: number; blocks: { weeks: number }[] };
    expect(data.blocks.map((b) => b.weeks)).toEqual([1, 2]);
    expect(data.weeks).toBe(3);
    expect(prog.body).toContain("Mes notes.");
    expect(data).not.toHaveProperty("slug");
    expect(data).not.toHaveProperty("notes");
    expect((parseNote(await read(P)).data as { status: string }).status).toBe("done");
  });

  const day = (items: object[]) => ({ lun: { items } });
  const RENFO = { seance: "renfo-base", main: true };
  const VELO = { activity: "velo", label: "Vélo", main: true };

  it("suite avec blocs modifiés : écrit les blocs modifiés", async () => {
    await put(SUITE);
    const v = await versions();
    const r = await call(
      req("POST", url("programme"), {
        base: v[P],
        programmeBase: v[AUTOMNE],
        blocks: [{ weeks: 3, days: { ...day([RENFO]), mer: { items: [VELO] } } }],
      }),
      now,
    );
    expect(r.status).toBe(200);
    const data = parseNote(await read(AUTOMNE)).data as {
      weeks: number;
      blocks: { weeks: number }[];
    };
    expect(data.blocks.map((b) => b.weeks)).toEqual([1, 3]);
    expect(data.weeks).toBe(4);
  });

  it("suite : les tests clés proposés survivent à un brouillon retouché", async () => {
    await put(SUITE.replace("suite:\n", "suite:\n  cles: [planche, squat]\n"));
    await mkdir(join(root, "data/reperes"), { recursive: true });
    for (const slug of ["planche", "squat"]) {
      await writeFile(
        join(root, `data/reperes/${slug}.md`),
        "---\nlabel: Test\nkind: nombre\npaliers: [10]\n---\n",
      );
    }
    const v = await versions();
    const r = await call(
      req("PUT", url("programme"), {
        base: v[P],
        blocks: [{ weeks: 3, days: { ...day([RENFO]), mer: { items: [VELO] } } }],
      }),
      now,
    );
    expect(r.status).toBe(200);
    const data = parseNote(await read(P)).data as { suite: { cles?: string[] } };
    expect(data.suite.cles).toEqual(["planche", "squat"]);
  });

  it("suite avec tests : écrits sur le programme ; test d'une semaine commencée refusé", async () => {
    await put(SUITE);
    await mkdir(join(root, "data/reperes"), { recursive: true });
    await writeFile(
      join(root, "data/reperes/planche.md"),
      "---\nlabel: Planche\nkind: nombre\npaliers: [10]\n---\n",
    );
    const v = await versions();
    const blocks = [{ weeks: 3, days: { ...day([RENFO]), mer: { items: [VELO] } } }];
    const bad = await call(
      req("POST", url("programme"), {
        base: v[P],
        programmeBase: v[AUTOMNE],
        blocks,
        tests: [{ week: 1, day: "mer", repere: "planche" }],
      }),
      now,
    );
    expect(bad.status).toBe(422);
    const r = await call(
      req("POST", url("programme"), {
        base: v[P],
        programmeBase: v[AUTOMNE],
        blocks,
        tests: [{ week: 3, day: "mer", repere: "planche" }],
      }),
      now,
    );
    expect(r.status).toBe(200);
    const data = parseNote(await read(AUTOMNE)).data as { tests?: unknown[] };
    expect(data.tests).toEqual([{ week: 3, day: "mer", repere: "planche" }]);
  });

  it("complet modifié : écrit la version modifiée", async () => {
    await put(COMPLET("2026-12-07"));
    const r = await call(
      req("POST", url("programme"), {
        base: (await versions())[P],
        complet: {
          name: "Hiver modifié",
          start: "2026-12-14",
          weeks: 4,
          goal: "Souplesse",
          blocks: [{ weeks: 4, days: { ...day([RENFO]), mer: { items: [VELO] } } }],
        },
      }),
      now,
    );
    expect(r.status).toBe(200);
    const data = parseNote(await read("data/programmes/hiver.md")).data as {
      name: string;
      start: string;
    };
    expect(data.name).toBe("Hiver modifié");
    expect(data.start).toBe("2026-12-14");
  });

  it("blocs modifiés qui oublient un objectif : l'utilisateur décide, la suite est écrite", async () => {
    await put(SUITE);
    const v = await versions();
    const r = await call(
      req("POST", url("programme"), {
        base: v[P],
        programmeBase: v[AUTOMNE],
        blocks: [{ weeks: 2, days: day([RENFO]) }],
      }),
      now,
    );
    expect(r.status).toBe(200);
    expect(await read(P)).toContain("status: done");
  });

  it("complet sur une suite et blocs sur un complet : 422", async () => {
    await put(SUITE);
    const v = await versions();
    const a = await call(
      req("POST", url("programme"), { base: v[P], programmeBase: v[AUTOMNE], complet: {} }),
      now,
    );
    expect(a.status).toBe(422);
    await put(COMPLET("2026-12-07"));
    const b = await call(
      req("POST", url("programme"), {
        base: (await versions())[P],
        blocks: [{ weeks: 1, days: day([RENFO]) }],
      }),
      now,
    );
    expect(b.status).toBe(422);
  });

  it("proposition done : 422", async () => {
    await put(COMPLET("2026-12-07").replace("status: open", "status: done"));
    const base = (await versions())[P];
    expect((await call(req("POST", url("programme"), { base }), now)).status).toBe(422);
    expect((await call(req("PUT", url("programme"), { base }), now)).status).toBe(422);
  });
});

describe("parcours de footing", () => {
  const PATH = "data/parcours/footing.md";
  const list = { parcours: [{ id: "lac", nom: "Lac", km: 5, passages: ["Gare", "Lac"] }] };
  const put = (data: unknown, base: string | null) =>
    call(req("PUT", "/api/studio/note", { kind: "parcours", slug: "footing", base, data }));

  it("crée la note, puis garde son texte quand la liste change", async () => {
    expect((await put(list, null)).status).toBe(200);
    const s = await state();
    expect(s.invalid).toEqual([]);
    expect(s.studio.parcours).toEqual(list);
    await writeFile(join(root, PATH), `${await read(PATH)}\nUn mot à moi.\n`);
    const base = (await state()).versions[PATH]!;
    expect((await put({ ...list, defaut: "lac" }, base)).status).toBe(200);
    expect(await read(PATH)).toContain("Un mot à moi.");
    expect((await state()).studio.parcours?.defaut).toBe("lac");
  });

  it("refuse une carte absente, sert une carte présente", async () => {
    const carte = { image: "lac.png", largeur: 100, hauteur: 80 };
    const bad = await put({ parcours: [{ ...list.parcours[0], carte }] }, null);
    expect(bad.status).toBe(422);
    expect(existsSync(join(root, PATH))).toBe(false);
    await mkdir(join(root, "data/parcours"), { recursive: true });
    await writeFile(join(root, "data/parcours/lac.png"), PNG);
    expect((await call(req("GET", "/api/studio/image/parcours/lac.png"))).status).toBe(200);
    expect((await call(req("GET", "/api/studio/image/profil/lac.png"))).status).toBe(400);
  });
});
