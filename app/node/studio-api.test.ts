import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseNote } from "../domain/note";
import { handleStudio, MAX_BODY, responseHeaders, type ApiRequest } from "./studio-api";
import type { StudioState } from "./studio-state";

const FIXTURES = "app/test/fixtures/studio";
const PORT = 5173;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const b64 = (u: Uint8Array) => Buffer.from(u).toString("base64");

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "studio-api-"));
  await cp(FIXTURES, root, { recursive: true });
});
afterEach(() => rm(root, { recursive: true, force: true }));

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

  it("exercice public avec champ perso → 422 fuite", async () => {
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
    expect((r.body as { error: string }).error).toMatch(/fuite/);
    expect(await read("catalogue/planche.md")).toBe(before);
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
