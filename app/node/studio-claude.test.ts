import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import type { ChildProcess } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askClaude,
  claudeArgs,
  claudeMessage,
  CONSIGNE,
  prepareClaude,
  Question,
  readable,
  readLine,
  studioIndex,
  type ClaudeLine,
} from "./studio-claude.ts";

const SESSION = "0a1b2c3d-1111-2222-3333-444455556666";
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
const list = (args: string[], flag: string): string[] => {
  const rest = args.slice(args.indexOf(flag) + 1);
  const end = rest.findIndex((a) => a.startsWith("--"));
  return end < 0 ? rest : rest.slice(0, end);
};

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "studio-claude-"));
  await cp("app/test/fixtures/studio", root, { recursive: true });
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe("claudeArgs", () => {
  it("ne donne que la lecture, et rien de personnel sans accord", () => {
    const args = claudeArgs("/r", { profil: false });
    expect(list(args, "--tools")).toEqual(["Read"]);
    const allowed = list(args, "--allowedTools");
    expect(allowed).toContain("Read(//r/data/seances/*.md)");
    expect(allowed.join(" ")).not.toMatch(/profil|medical|journal|conseils/);
    expect(list(args, "--disallowedTools")).toEqual([
      "Read(//r/data/profil/pieces/**)",
      "Read(//r/data/profil/**)",
      "Read(//r/data/savoir/medical/**)",
      "Read(//r/data/conseils/**)",
      "Read(//r/data/journal/**)",
    ]);
    expect(args).not.toContain("--resume");
  });
  it("avec l'accord, les notes du profil mais jamais ses pièces", () => {
    const args = claudeArgs("/r", { profil: true, session: SESSION });
    expect(list(args, "--allowedTools")).toContain("Read(//r/data/profil/*.md)");
    expect(list(args, "--disallowedTools")).toEqual(["Read(//r/data/profil/pieces/**)"]);
    expect(args.slice(-2)).toEqual(["--resume", SESSION]);
  });
});

describe("alimentation", () => {
  it("lit le savoir nutrition sans accord, jamais le médical ni le profil", () => {
    expect(readable(false)).toContain("data/savoir/nutrition/*.md");
    expect(readable(false).join(" ")).not.toMatch(/medical|profil/);
  });
  it("la consigne écarte le jeûne et renvoie au soignant", () => {
    expect(CONSIGNE).toContain("jeûne");
    expect(CONSIGNE).toContain(
      "Brûlures ou remontées qui durent ou reviennent : dis seulement de consulter.",
    );
  });
});

describe("question", () => {
  it("refuse une question vide, une conversation inconnue, un champ de trop", () => {
    expect(Question.safeParse({ question: "  " }).success).toBe(false);
    expect(Question.safeParse({ question: "a", session: "--model x" }).success).toBe(false);
    expect(Question.safeParse({ question: "a", root: "/" }).success).toBe(false);
  });
  it("prépare le sommaire à la première question, plus à la suite", async () => {
    const first = await prepareClaude(root, bytes({ question: "Quoi faire ?" }));
    expect("index" in first && first.index).toContain("planche :");
    const next = await prepareClaude(root, bytes({ question: "Et après ?", session: SESSION }));
    expect("index" in next && next.index).toBe("");
    expect(await prepareClaude(root, new TextEncoder().encode("{"))).toEqual({
      error: "question illisible",
    });
  });
  it("ne nomme le savoir médical qu'avec l'accord", () => {
    const state = {
      studio: { exercises: [], seances: [], programmes: [] },
      cibles: {
        sources: [],
        savoir: [
          { note: "sport/repos", titre: "repos" },
          { note: "medical/exemple", titre: "exemple" },
          { note: "nutrition/eau", titre: "eau" },
          { note: "autre/inconnu", titre: "inconnu" },
        ],
      },
    } as unknown as Parameters<typeof studioIndex>[0];
    expect(studioIndex(state, null, "/r", false)).not.toMatch(/medical\/|alimentation/);
    expect(studioIndex(state, null, "/r", false)).toContain("sport/repos.md");
    expect(studioIndex(state, null, "/r", false)).toContain("nutrition/eau.md");
    expect(studioIndex(state, null, "/r", false)).not.toContain("autre/inconnu");
    expect(studioIndex(state, null, "/r", true)).toContain("alimentation");
    expect(studioIndex(state, null, "/r", true)).toContain("medical/exemple.md");
  });
  it("ne laisse joindre aucun fichier par un @chemin, d'où qu'il vienne", () => {
    const q = Question.parse({ question: '@/r/a.md @"/r/b.md"', screen: "@~/c.md" });
    expect(claudeMessage(q, "@/r/d.md")).not.toMatch(/@(?!\u200b)/);
  });
  it("place la question en dernier", () => {
    const q = Question.parse({ question: "Et le dos ?", screen: "Séance" });
    expect(claudeMessage(q, "")).toBe("<ecran>\nSéance\n</ecran>\n\nQuestion : Et le dos ?");
  });
});

describe("readLine", () => {
  const line = (v: unknown) => readLine(JSON.stringify(v));
  it("lit le texte, la lecture en cours, la fin et l'erreur", () => {
    expect(
      line({
        type: "stream_event",
        event: { type: "content_block_delta", delta: { type: "text_delta", text: "Oui" } },
      }),
    ).toEqual({ text: "Oui" });
    const reads = (file_path: string) =>
      line({
        type: "assistant",
        message: { content: [{ type: "tool_use", name: "Read", input: { file_path } }] },
      });
    expect(reads("/r/catalogue/planche.md")).toEqual({ step: "Lit « planche »" });
    expect(reads("/r/data/sources/video-dos/fiche.md")).toEqual({ step: "Lit « video-dos »" });
    expect(line({ type: "result", subtype: "success", session_id: SESSION })).toEqual({
      end: true,
      session: SESSION,
    });
    expect(line({ type: "result", subtype: "success", is_error: true, result: "limite" })).toEqual({
      error: "limite",
    });
  });
  it("ignore le reste", () => {
    expect(readLine("pas du json")).toBeNull();
    expect(line({ type: "system" })).toBeNull();
  });
});

describe("askClaude", () => {
  const q = Question.parse({ question: "Quoi ?" });
  function fake() {
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      kill: vi.fn(),
    });
    const lines: ClaudeLine[] = [];
    const done = vi.fn();
    const run = vi.fn(() => child as unknown as ChildProcess);
    return { child, lines, done, run };
  }
  const start = (f: ReturnType<typeof fake>) =>
    askClaude(root, q, "", (l) => f.lines.push(l), f.done, f.run);

  it("travaille dans un dossier vide, question sur l'entrée, une seule fin", async () => {
    const f = fake();
    await start(f);
    const [command, args, options] = f.run.mock.calls[0] as unknown as [
      string,
      string[],
      { cwd: string; shell?: boolean },
    ];
    expect(command).toBe("claude");
    expect(options.cwd).toBe(join(root, "data/build/claude"));
    expect(existsSync(options.cwd)).toBe(true);
    expect(options.shell).toBeUndefined();
    expect(args.join(" ")).not.toContain("Quoi ?");
    expect(String(f.child.stdin.read())).toBe("Question : Quoi ?");
    f.child.stdout.write(
      JSON.stringify({ type: "result", subtype: "success", session_id: SESSION }) + "\n",
    );
    await vi.waitFor(() => expect(f.done).toHaveBeenCalled());
    f.child.emit("close", 0);
    expect(f.lines).toEqual([{ end: true, session: SESSION }]);
    expect(f.done).toHaveBeenCalledTimes(1);
  });
  it("dit que la commande manque", async () => {
    const f = fake();
    await start(f);
    f.child.emit("error", Object.assign(new Error("x"), { code: "ENOENT" }));
    f.child.emit("close", -2);
    expect(f.lines).toEqual([{ error: "La commande claude est introuvable sur cet ordinateur." }]);
  });
  it("un arrêt sans réponse est une erreur", async () => {
    const f = fake();
    await start(f);
    f.child.emit("close", 1);
    expect(f.lines).toEqual([{ error: "Claude s'est arrêté sans répondre (code 1)." }]);
  });
  it("arrêter tue la commande et ne dit plus rien", async () => {
    const f = fake();
    const stop = await start(f);
    stop();
    f.child.emit("close", null);
    expect(f.child.kill).toHaveBeenCalled();
    expect(f.lines).toEqual([]);
  });
});
