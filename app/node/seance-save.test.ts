import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseNote } from "../domain/note.ts";
import type { Gio } from "./phone.ts";
import { handleStudio } from "./studio-api.ts";
import type { StudioState } from "./studio-state.ts";

const SEANCE = "data/seances/renfo-base.md";
const MATERIEL = "data/profil/materiel.md";
const PROG = (name: string, start: string) => `---
name: ${name}
start: ${start}
weeks: 4
goal: Régularité
blocks:
  - weeks: 2
    days:
      lun: { items: [{ seance: renfo-base, main: true }] }
  - weeks: 2
    # un commentaire gardé
    days:
      lun: { items: [{ seance: renfo-base, main: true }] }
    changes:
      - { seance: renfo-base, step: gainage-1, dose: { sets: 3, hold: 20 } }
      - { seance: renfo-base, step: pont-1, dose: { sets: 3, reps: 12 } }
---
Notes du programme.
`;
const MATERIEL_TEXT = `---
# mes affaires
interieur: [matelas] # au salon
exterieur: [barre]
dehors: []
---
Mot repère : zyxprofil.
`;

let root: string;
const read = (p: string) => readFile(join(root, p), "utf8");
const write = (p: string, t: string) => writeFile(join(root, p), t);

/** Jamais la vraie publication : les dates reçues sont gardées ici. */
let published: string[];
let online: boolean;
const publish = async (_root: string, compiledAt: string) => {
  published.push(compiledAt);
  return online;
};

const post = async (path: string, body: unknown, gio?: Gio, day = "2026-12-02") => {
  const r = await handleStudio(
    root,
    5173,
    {
      method: "POST",
      url: `/api/studio/${path}`,
      headers: { host: "127.0.0.1:5173", "content-type": "application/json" },
      remoteAddress: "127.0.0.1",
      body: new TextEncoder().encode(JSON.stringify(body)),
    },
    () => new Date(`${day}T12:00:00`),
    gio,
    publish,
  );
  return { status: r.status, body: r.body as Record<string, unknown> };
};
const state = async () =>
  (
    await handleStudio(
      root,
      5173,
      {
        method: "GET",
        url: "/api/studio/state",
        headers: { host: "127.0.0.1:5173" },
        remoteAddress: "127.0.0.1",
        body: new Uint8Array(),
      },
      () => new Date(),
    )
  ).body as StudioState;

type Data = { phases: { steps: { id: string; dose?: unknown }[] }[] };
const payload = async (edit: (d: Data) => void = () => {}) => {
  const data = structuredClone(parseNote(await read(SEANCE)).data) as Data;
  edit(data);
  return { base: (await state()).versions[SEANCE], data, body: "Séance simple." };
};
const without = (id: string) => (d: Data) => {
  d.phases[0]!.steps = d.phases[0]!.steps.filter((s) => s.id !== id);
};

beforeEach(async () => {
  published = [];
  online = true;
  root = await mkdtemp(join(tmpdir(), "studio-seance-"));
  await cp("app/test/fixtures/studio", root, { recursive: true });
  await write("data/programmes/automne.md", PROG("Automne", "2026-11-30"));
  await write("data/programmes/hiver.md", PROG("Hiver", "2027-01-04"));
  await write(MATERIEL, MATERIEL_TEXT);
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe("save-seance", () => {
  it("enregistre la séance seule quand rien d'autre ne change", async () => {
    const r = await post("save-seance/renfo-base", {
      ...(await payload((d) => (d.phases[0]!.steps[2]!.dose = { sets: 3, hold: 20 }))),
      bases: {},
    });
    expect(r.status).toBe(200);
    expect(r.body.dropped).toEqual([]);
    expect(await read(SEANCE)).toMatch(/sets: 3/);
    expect(await read("data/programmes/automne.md")).toBe(PROG("Automne", "2026-11-30"));
  });

  it("retire les tours fixés sur une étape disparue", async () => {
    const at = "data/programmes/automne.md";
    const tours = "    rounds: [{ seance: renfo-base, step: gainage-1, count: 4 }]\n---\nNotes";
    await write(at, PROG("Automne", "2026-11-30").replace("---\nNotes", tours));
    expect(await read(at)).toContain("count: 4");
    const r = await post("save-seance/renfo-base", {
      ...(await payload(without("gainage-1"))),
      bases: (await state()).versions,
    });
    expect(r.status).toBe(200);
    expect(await read(at)).not.toMatch(/rounds|count: 4/);
  });

  it("retire les doses devenues fausses de tous les programmes, le reste intact", async () => {
    const r = await post("save-seance/renfo-base", {
      ...(await payload(without("gainage-1"))),
      bases: (await state()).versions,
    });
    expect(r.status).toBe(200);
    expect(r.body.dropped).toEqual([
      { programme: "Automne", label: "Gainage latéral" },
      { programme: "Hiver", label: "Gainage latéral" },
    ]);
    for (const p of ["automne", "hiver"]) {
      const text = await read(`data/programmes/${p}.md`);
      expect(text).not.toMatch(/gainage-1/);
      expect(text).toMatch(/pont-1/);
      expect(text).toMatch(/# un commentaire gardé/);
      expect(text).toMatch(/Notes du programme\./);
    }
  });

  it("ajoute puis retire « dehors » sans toucher au reste de la note", async () => {
    const versions = async () => ({ [MATERIEL]: (await state()).materiel.version! });
    let r = await post("save-seance/renfo-base", {
      ...(await payload()),
      dehors: true,
      bases: await versions(),
    });
    expect(r.status).toBe(200);
    expect((await state()).materiel.value?.dehors).toEqual(["renfo-base"]);
    const text = await read(MATERIEL);
    for (const kept of ["# mes affaires", "# au salon", "Mot repère : zyxprofil."]) {
      expect(text).toContain(kept);
    }
    r = await post("save-seance/renfo-base", {
      ...(await payload()),
      dehors: false,
      bases: await versions(),
    });
    expect(r.status).toBe(200);
    expect((await state()).materiel.value?.dehors).toEqual([]);
  });

  it("refuse tout si un des fichiers touchés a changé ailleurs", async () => {
    const seance = await read(SEANCE);
    const input = await payload(without("gainage-1"));
    const versions = (await state()).versions;
    await write("data/programmes/hiver.md", PROG("Hiver", "2027-01-11"));
    const r = await post("save-seance/renfo-base", { ...input, bases: versions });
    expect(r.status).toBe(409);
    expect(await read(SEANCE)).toBe(seance);
    expect(await read("data/programmes/automne.md")).toContain("gainage-1");
  });

  it("refuse un matériel modifié ailleurs, rien n'est écrit", async () => {
    const seance = await read(SEANCE);
    const r = await post("save-seance/renfo-base", {
      ...(await payload(without("libre-1"))),
      dehors: true,
      bases: { [MATERIEL]: "vieux" },
    });
    expect(r.status).toBe(409);
    expect(await read(SEANCE)).toBe(seance);
  });

  it("refuse une nouvelle erreur (exercice inconnu)", async () => {
    const seance = await read(SEANCE);
    const r = await post("save-seance/renfo-base", {
      ...(await payload((d) =>
        d.phases[0]!.steps.push({ id: "neuf-1", slug: "inconnu", label: "X" } as never),
      )),
      bases: (await state()).versions,
    });
    expect(r.status).toBe(422);
    expect(await read(SEANCE)).toBe(seance);
  });

  it.each(["..%2Fprofil%2Fnotes", "..", "a%2Fb"])("refuse le nom %s", async (slug) => {
    const r = await post(`save-seance/${slug}`, { ...(await payload()), bases: {} });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.status).toBeLessThan(500);
  });
});

describe("état", () => {
  it("donne le matériel validé et les séances types, jamais le texte du profil", async () => {
    await mkdir(join(root, "data/modeles"), { recursive: true });
    await write("data/modeles/a.md", await read(SEANCE));
    await write("data/modeles/b.md", "pas une note");
    const s = await state();
    expect(s.materiel).toMatchObject({ state: "ok", value: { interieur: ["matelas"] } });
    expect(s.modeles.items.map((m) => m.slug)).toEqual(["a"]);
    expect(s.modeles.errors).toHaveLength(1);
    expect(JSON.stringify(s)).not.toContain("zyxprofil");
  });

  it("dit un matériel absent ou illisible", async () => {
    await write(MATERIEL, "---\ninterieur: 3\n---\n");
    expect((await state()).materiel.state).toBe("invalid");
    await rm(join(root, MATERIEL));
    expect((await state()).materiel).toEqual({ state: "absent", value: null, version: null });
  });
});

const phone =
  (over: Partial<Record<string, boolean>> = {}, log: string[][] = []): Gio =>
  async (args) => {
    log.push(args);
    const ok = over[args[0]!] ?? true;
    if (args[0] === "mount") return { ok, stdout: "Tel -> mtp://Tel/\n" };
    if (args[0] === "list") {
      return { ok, stdout: args[1] === "mtp://Tel/" ? "Interne\n" : "Download\n" };
    }
    return { ok, stdout: "" };
  };

describe("send", () => {
  it("compile puis copie ; ni profil ni séance type dans le fichier", async () => {
    await mkdir(join(root, "data/modeles"), { recursive: true });
    await write("data/modeles/a.md", (await read(SEANCE)).replace("Séance simple.", "zyxmodele"));
    const log: string[][] = [];
    expect((await post("send", {}, phone({}, log))).body).toEqual({
      code: "sent",
      published: true,
    });
    expect(log.some((a) => a[0] === "copy")).toBe(true);
    const { unzipSync, strFromU8 } = await import("fflate");
    const zip = unzipSync(await readFile(join(root, "data/build/bundle.zip")));
    const all = Object.values(zip)
      .map((u) => strFromU8(u))
      .join("");
    expect(all).toContain("Renfo de base");
    expect(all).not.toMatch(/zyxprofil|zyxmodele/);
  });

  it("publie la date des données envoyées, et rien si rien n'est parti", async () => {
    await post("send", {}, phone({ copy: false }));
    expect(published).toEqual([]);
    await post("send", {}, phone());
    const { unzipSync, strFromU8 } = await import("fflate");
    const zip = unzipSync(await readFile(join(root, "data/build/bundle.zip")));
    const manifest = JSON.parse(strFromU8(zip["manifest.json"]!)) as { compiledAt: string };
    expect(published).toEqual([manifest.compiledAt]);
  });

  it("date non publiée (pas d'internet) : l'envoi reste réussi, et on le dit", async () => {
    online = false;
    expect((await post("send", {}, phone())).body).toEqual({ code: "sent", published: false });
  });

  it("dit le téléphone absent, ou débranché pendant la copie", async () => {
    expect((await post("send", {}, phone({ mount: false }))).body).toEqual({ code: "no-phone" });
    expect((await post("send", {}, phone({ copy: false }))).body).toEqual({ code: "no-phone" });
    expect((await post("send", {}, phone())).body).toEqual({ code: "sent", published: true });
  });

  it("refuse un second envoi pendant le premier", async () => {
    let go = () => {};
    const wait = new Promise<void>((r) => (go = r));
    let started = () => {};
    const running = new Promise<void>((r) => (started = r));
    const slow: Gio = async (args) => {
      started();
      await wait;
      return phone()(args);
    };
    const first = post("send", {}, slow);
    await running;
    expect((await post("send", {}, phone())).body).toEqual({ code: "busy" });
    go();
    expect((await first).body).toEqual({ code: "sent", published: true });
  });

  it("nomme la note en erreur, rien ne part", async () => {
    await write(SEANCE, (await read(SEANCE)).replace("slug: planche,", "slug: inconnu,"));
    const log: string[][] = [];
    const r = (await post("send", {}, phone({}, log))).body as {
      code: string;
      errors: { path: string }[];
    };
    expect(r.code).toBe("errors");
    expect(r.errors.some((e) => e.path === SEANCE)).toBe(true);
    expect(log).toEqual([]);
  });

  it("arrête une séance infaisable qui sert, sauf si on insiste ; ignore une séance inutilisée", async () => {
    const note = "catalogue/planche.md";
    await write(note, (await read(note)).replace(/^type:/m, "needs: [porte]\ntype:"));
    const r = (await post("send", {}, phone())).body;
    expect(r).toMatchObject({
      code: "infeasible",
      seances: [{ slug: "renfo-base", step: "planche-1", missing: ["porte"] }],
    });
    expect((await post("send", { force: true }, phone())).body).toEqual({
      code: "sent",
      published: true,
    });
    await rm(join(root, "data/programmes/hiver.md"));
    expect((await post("send", {}, phone(), "2027-06-01")).body).toEqual({
      code: "sent",
      published: true,
    });
  });
});
