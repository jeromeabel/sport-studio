import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Gio } from "./phone.ts";
import { sendBundle } from "./studio-send.ts";
import { readState } from "./studio-state.ts";
import {
  countUnsent,
  readSent,
  sentState,
  writeSent,
  SENT_PATH,
  type SentState,
} from "./unsent.ts";

const FIXTURES = "app/test/fixtures/studio";
const PROGRAMME = "data/programmes/automne.md";
const SEANCE = "data/seances/renfo-base.md";
const NOW = new Date("2026-12-02T12:00:00");
let root: string;

const read = (p: string) => readFile(join(root, p), "utf8");
const write = (p: string, t: string) => writeFile(join(root, p), t);

type Plan = { name?: string; weeks?: number; extra?: string; blocks?: string };
const day = (d: string, seance = "renfo-base") =>
  `${d}: { items: [{ seance: ${seance}, main: true }] }`;
const block = (weeks: number, days: string[], change = "") =>
  `  - weeks: ${weeks}\n    days:\n${days.map((d) => `      ${d}\n`).join("")}${change}`;
const dose = (step: string, value: string) =>
  `    changes:\n      - { seance: renfo-base, step: ${step}, dose: ${value} }\n`;
const plan = ({ name = "Automne", weeks = 6, extra = "", blocks }: Plan = {}) =>
  `---\nname: ${name}\nstart: 2026-11-30\nweeks: ${weeks}\ngoal: Régularité\n${extra}blocks:\n${
    blocks ?? block(weeks, [day("lun")])
  }---\n`;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "unsent-"));
  await cp(FIXTURES, root, { recursive: true });
  await write(PROGRAMME, plan());
});
afterEach(() => rm(root, { recursive: true, force: true }));

const mark = async () => writeSent(root, await sentState(root, NOW));
const count = async (now = NOW) =>
  countUnsent((await readSent(root)) as SentState, await sentState(root, now));

describe("countUnsent", () => {
  beforeEach(mark);

  it("rien de changé : 0", async () => expect(await count()).toBe(0));

  it("une dose changée sur quatre semaines : 1", async () => {
    const change = dose("gainage-1", "{ sets: 3, hold: 20 }");
    await write(
      PROGRAMME,
      plan({ blocks: block(2, [day("lun")]) + block(4, [day("lun")], change) }),
    );
    expect(await count()).toBe(1);
  });

  it("une étape et un jour : 2", async () => {
    const change = dose("gainage-1", "{ sets: 3, hold: 20 }");
    const days = [day("lun"), day("mer")];
    await write(PROGRAMME, plan({ blocks: block(2, [day("lun")]) + block(4, days, change) }));
    expect(await count()).toBe(2);
  });

  it("un bloc coupé en deux sans rien changer : 0", async () => {
    await write(PROGRAMME, plan({ blocks: block(2, [day("lun")]) + block(4, [day("lun")]) }));
    expect(await count()).toBe(0);
  });

  it("une semaine de plus : 1, pas un par jour", async () => {
    await write(PROGRAMME, plan({ weeks: 7 }));
    expect(await count()).toBe(1);
  });

  it("autres notes changée, ajoutée, retirée : 1 chacune", async () => {
    await write("catalogue/planche.md", `${await read("catalogue/planche.md")}\n- Dos : droit\n`);
    expect(await count()).toBe(1);
    await write("data/seances/neuve.md", await read(SEANCE));
    expect(await count()).toBe(2);
    await rm(join(root, "data/conseils/coudes.md"));
    expect(await count()).toBe(3);
  });

  it("image refaite : 1", async () => {
    await write("catalogue/planche.png", "autre image");
    expect(await count()).toBe(1);
  });

  it("objectifs, avis tus et texte de la note : 0, ils ne partent pas", async () => {
    const extra =
      "objectifs:\n  - { id: objectif-a, cibles: [renfo-base] }\nvoulu: ['equilibre:s1']\n";
    await write(PROGRAMME, `${plan({ extra })}Une remarque.\n`);
    expect((await readState(root)).studio.programmes[0]!.voulu).toEqual(["equilibre:s1"]);
    expect(await count()).toBe(0);
  });

  it("le nom du plan : 1", async () => {
    await write(PROGRAMME, plan({ name: "Autre" }));
    expect(await count()).toBe(1);
  });

  it("un autre plan prend sa place : 1 ; un plan à venir ne compte pas", async () => {
    const next = plan({ blocks: block(6, [day("lun"), day("mar"), day("jeu")]) }).replace(
      "2026-11-30",
      "2026-12-14",
    );
    await write("data/programmes/hiver.md", next);
    expect(await count()).toBe(0);
    expect(await count(new Date("2026-12-15T12:00:00"))).toBe(1);
  });

  it("dose changée dans la note de séance : 1, pas un de plus par le plan", async () => {
    await write(SEANCE, (await read(SEANCE)).replace("sets: 2, hold: 20", "sets: 4, hold: 20"));
    expect(await count()).toBe(1);
  });
});

describe("envoi", () => {
  /** Jamais de vraie publication depuis un test. */
  const offline = async () => false;
  const phone =
    (mount = true): Gio =>
    async (args) => {
      const ok = (stdout = "") => ({ ok: true, stdout });
      if (args[0] === "mount") return ok(mount ? "Mount(0): Tel -> mtp://Tel/" : "");
      if (args[0] === "list" && args[1] === "mtp://Tel/") return ok("Interne\n");
      if (args[0] === "list") return ok("Download\n");
      return ok();
    };
  const exists = () =>
    read(SENT_PATH).then(
      () => true,
      () => false,
    );

  it("l'état n'est gardé qu'après un envoi réussi", async () => {
    expect((await readState(root)).unsent).toBeNull();
    expect((await sendBundle(root, NOW, phone(false), false, offline)).code).toBe("no-phone");
    expect(await exists()).toBe(false);
    const good = await read(SEANCE);
    await write(SEANCE, good.replace("slug: planche,", "slug: inconnu,"));
    expect((await sendBundle(root, NOW, phone(), false, offline)).code).toBe("errors");
    expect(await exists()).toBe(false);
    await write(SEANCE, good);
    expect((await sendBundle(root, NOW, phone(), false, offline)).code).toBe("sent");
    expect((await readState(root, NOW)).unsent).toBe(0);
  });

  it("une note changée pendant la copie reste à envoyer", async () => {
    const slow: Gio = async (args) => {
      if (args[0] === "copy") await write(PROGRAMME, plan({ name: "Autre" }));
      return phone()(args);
    };
    expect((await sendBundle(root, NOW, slow, false, offline)).code).toBe("sent");
    expect((await readState(root, NOW)).unsent).toBe(1);
  });

  it("fichier illisible : pas de compte", async () => {
    await mark();
    await write(SENT_PATH, "{ cassé");
    expect((await readState(root, NOW)).unsent).toBeNull();
    await write(SENT_PATH, '{ "at": 3 }');
    expect((await readState(root, NOW)).unsent).toBeNull();
  });
});
