import { execFileSync } from "node:child_process";
import { isCatalogueNote, type TrackedFile } from "../domain/leaks";

const git = (cwd: string, args: string[]) =>
  execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

/** Fichiers de l'index (ajoutés, copiés, modifiés, renommés, changés de type) ; contenu lu pour les notes du catalogue seulement. */
export function stagedFiles(cwd: string): TrackedFile[] {
  return git(cwd, ["diff", "--cached", "--name-only", "--diff-filter=ACMRT", "-z"])
    .split("\0")
    .filter(Boolean)
    .map((path) => ({
      path,
      content: isCatalogueNote(path) ? git(cwd, ["show", `:${path}`]) : "",
    }));
}

/** Fichiers suivis, contenu lu depuis l'index. */
export function trackedFiles(cwd: string): TrackedFile[] {
  return git(cwd, ["ls-files", "-z"])
    .split("\0")
    .filter(Boolean)
    .map((path) => ({
      path,
      content: isCatalogueNote(path) ? git(cwd, ["show", `:${path}`]) : "",
    }));
}
