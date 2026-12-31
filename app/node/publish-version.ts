import { spawn } from "node:child_process";
import { PUBLISHED_BRANCH, PUBLISHED_FILE, publishedText } from "../domain/published.ts";

/** Publie la date des données ; vrai si elle est en ligne. Injectable : les tests n'envoient rien. */
export type PublishVersion = (root: string, compiledAt: string) => Promise<boolean>;

const TIMEOUT_MS = 20_000;
const AUTHOR = "sport-studio";
const EMAIL = "version@sport-studio.invalid";
const ENV = {
  // Jamais de question à l'écran : sans accès, on renonce.
  GIT_TERMINAL_PROMPT: "0",
  GIT_AUTHOR_NAME: AUTHOR,
  GIT_AUTHOR_EMAIL: EMAIL,
  GIT_COMMITTER_NAME: AUTHOR,
  GIT_COMMITTER_EMAIL: EMAIL,
};

function git(root: string, args: string[], input = ""): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn("git", args, {
      cwd: root,
      env: { ...process.env, ...ENV },
      stdio: ["pipe", "pipe", "ignore"],
      timeout: TIMEOUT_MS,
    });
    let out = "";
    p.stdout.on("data", (c: Buffer) => (out += c.toString()));
    p.stdin.on("error", () => undefined);
    p.on("error", reject);
    p.on("close", (code) =>
      code === 0 ? resolve(out.trim()) : reject(new Error(`git ${args[0]} : ${code}`)),
    );
    p.stdin.end(input);
  });
}

/**
 * Écrit la date dans la branche `version` du dépôt en ligne, sans toucher aux fichiers, à la branche
 * courante ni à `main` (rien n'est donc redéployé). Toujours à la suite, jamais en forçant.
 */
export const publishVersion: PublishVersion = async (root, compiledAt) => {
  try {
    const text = publishedText(compiledAt);
    const ref = `refs/heads/${PUBLISHED_BRANCH}`;
    const tip = (await git(root, ["ls-remote", "origin", ref])).split(/\s/)[0];
    if (tip)
      await git(root, ["fetch", "--quiet", "--no-tags", "--no-write-fetch-head", "origin", ref]);
    const blob = await git(root, ["hash-object", "-w", "--stdin"], text);
    const tree = await git(root, ["mktree"], `100644 blob ${blob}\t${PUBLISHED_FILE}\n`);
    const parent = tip ? ["-p", tip] : [];
    const commit = await git(root, ["commit-tree", tree, ...parent, "-m", "Date des données"]);
    await git(root, ["push", "--quiet", "origin", `${commit}:${ref}`]);
    return true;
  } catch {
    return false;
  }
};
