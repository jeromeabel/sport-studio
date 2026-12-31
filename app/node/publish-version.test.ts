import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { publishVersion } from "./publish-version.ts";

let dir: string;
let root: string;
let remote: string;
const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@t.invalid", ...args], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  }).trim();

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "sport-version-"));
  root = join(dir, "studio");
  remote = join(dir, "remote.git");
  git(dir, "init", "-q", "--bare", "-b", "main", remote);
  git(dir, "init", "-q", "-b", "main", root);
  git(root, "remote", "add", "origin", remote);
  await writeFile(join(root, "code.txt"), "code");
  git(root, "add", ".");
  git(root, "commit", "-q", "-m", "code");
  git(root, "push", "-q", "origin", "main");
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const A = "2026-12-01T08:00:00.000Z";
const B = "2026-12-02T08:00:00.000Z";

describe("publishVersion", () => {
  test("la branche ne porte qu'un fichier, avec la date et rien d'autre", async () => {
    expect(await publishVersion(root, A)).toBe(true);
    expect(git(remote, "ls-tree", "-r", "--name-only", "version")).toBe("version.json");
    expect(JSON.parse(git(remote, "show", "version:version.json"))).toEqual({ compiledAt: A });
  });

  test("l'auteur du commit est neutre : ni le nom ni l'adresse de l'utilisateur", async () => {
    await publishVersion(root, A);
    expect(git(remote, "log", "-1", "--format=%an %ae %cn %ce", "version")).toBe(
      "sport-studio version@sport-studio.invalid sport-studio version@sport-studio.invalid",
    );
  });

  test("deux envois se suivent sans forcer ; main et le dossier de travail ne bougent pas", async () => {
    const main = git(remote, "rev-parse", "main");
    await writeFile(join(root, "code.txt"), "en cours");
    expect(await publishVersion(root, A)).toBe(true);
    expect(await publishVersion(root, B)).toBe(true);
    expect(git(remote, "rev-list", "--count", "version")).toBe("2");
    expect(JSON.parse(git(remote, "show", "version:version.json"))).toEqual({ compiledAt: B });
    expect(git(remote, "rev-parse", "main")).toBe(main);
    expect(git(root, "branch", "--show-current")).toBe("main");
    expect(git(root, "status", "--porcelain")).toBe("M code.txt");
  });

  test("dépôt en ligne injoignable, ou pas de dépôt : faux, sans lever", async () => {
    await rm(remote, { recursive: true });
    expect(await publishVersion(root, A)).toBe(false);
    expect(await publishVersion(dir, A)).toBe(false);
  });

  test("autre chose qu'une date : refusé, rien ne part", async () => {
    expect(await publishVersion(root, "ma séance")).toBe(false);
    expect(git(remote, "branch", "--list", "version")).toBe("");
  });
});
