import { execFileSync } from "node:child_process";
import { isCatalogueNote, type TrackedFile } from "../domain/leaks";

const git = (cwd: string, args: string[]) =>
  execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

/** Chemins listés par une commande git `-z`, contenu lu depuis l'index pour les notes du catalogue seulement. */
const readPaths = (cwd: string, args: string[]): TrackedFile[] =>
  git(cwd, args)
    .split("\0")
    .filter(Boolean)
    .map((path) => ({
      path,
      content: isCatalogueNote(path) ? git(cwd, ["show", `:${path}`]) : "",
    }));

/** Fichiers de l'index (ajoutés, copiés, modifiés, renommés, changés de type) ; contenu lu pour les notes du catalogue seulement. */
export const stagedFiles = (cwd: string): TrackedFile[] =>
  readPaths(cwd, ["diff", "--cached", "--name-only", "--diff-filter=ACMRT", "-z"]);

/** Fichiers suivis, contenu lu depuis l'index. */
export const trackedFiles = (cwd: string): TrackedFile[] => readPaths(cwd, ["ls-files", "-z"]);
