import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isMap, isSeq, type Document } from "yaml";
import { MATERIEL_PATH, parseMateriel } from "../domain/materiel.ts";
import { editFrontmatter, parseNote } from "../domain/note.ts";
import { dropDoses, staleSteps } from "../domain/programme-follow.ts";
import { SeanceFrontmatter } from "../domain/schema.ts";
import { checkStudio } from "../domain/studio.ts";
import { loadStudioFiles } from "./load.ts";
import { checkFuture, notePath, readState, sha256 } from "./studio-state.ts";
import {
  buildNote,
  checkBase,
  HttpError,
  isRecord,
  json,
  refuseNewErrors,
  textAt,
  writeAll,
  type Json,
  type WriteOp,
} from "./studio-write.ts";

const STALE = "note modifiée ailleurs, recharger";

function dropChanges(doc: Document, seance: string, steps: readonly string[]) {
  const blocks = doc.get("blocks");
  if (!isSeq(blocks)) return;
  for (const block of blocks.items) {
    const changes = isMap(block) ? block.get("changes") : undefined;
    if (!isSeq(changes)) continue;
    changes.items = changes.items.filter(
      (c) =>
        !isMap(c) || c.get("seance") !== seance || !steps.includes(String(c.get("step") ?? "")),
    );
    if (changes.items.length === 0 && isMap(block)) block.delete("changes");
  }
}

/** `dehors` de `materiel.md` avec ou sans la séance ; `null` = déjà ainsi, ou pas de matériel. */
async function dehorsOp(root: string, slug: string, dehors: boolean, base: unknown) {
  const text = await readFile(join(root, MATERIEL_PATH), "utf8").catch(
    (e: NodeJS.ErrnoException) => {
      if (e.code === "ENOENT") return null;
      throw e;
    },
  );
  if (text === null) return null;
  const { materiel } = parseMateriel(MATERIEL_PATH, text);
  if (!materiel) throw new HttpError(422, "La note Matériel est illisible : à corriger d'abord.");
  if (materiel.dehors.includes(slug) === dehors) return null;
  if (sha256(text) !== base) throw new HttpError(409, STALE, { path: MATERIEL_PATH });
  const next = dehors ? [...materiel.dehors, slug] : materiel.dehors.filter((s) => s !== slug);
  const op: WriteOp = {
    path: MATERIEL_PATH,
    text: editFrontmatter(text, (doc) => doc.set("dehors", doc.createNode(next, { flow: true }))),
    before: text,
  };
  return op;
}

/**
 * Enregistre une séance et ce qui la suit : les doses de programme devenues fausses, et la liste
 * « dehors ». Toutes les versions sont vérifiées, puis tout est écrit, ou rien.
 */
export async function saveSeance(root: string, slug: string, input: Json) {
  const bases = isRecord(input.bases) ? input.bases : {};
  const files = await loadStudioFiles(root);
  const path = notePath("seance", slug);
  checkBase(files, "seance", slug, path, input.base);
  const { text } = buildNote("seance", slug, input);
  const after = SeanceFrontmatter.parse(parseNote(text).data);

  const { studio } = checkStudio(files);
  const before = studio.seances.find((s) => s.slug === slug);
  const ops: WriteOp[] = [{ path, text, before: textAt(files, path) }];
  const dropped: { programme: string; label: string }[] = [];
  const stale = before ? staleSteps(before, after) : [];
  for (const p of stale.length > 0 ? studio.programmes : []) {
    if (!dropDoses(p, slug, stale)) continue;
    const at = notePath("programme", p.slug);
    const old = textAt(files, at)!;
    if (sha256(old) !== bases[at]) throw new HttpError(409, STALE, { path: at });
    ops.push({
      path: at,
      text: editFrontmatter(old, (d) => dropChanges(d, slug, stale)),
      before: old,
    });
    const hit = new Set(
      p.blocks.flatMap((b) => b.changes.filter((c) => c.seance === slug).map((c) => c.step)),
    );
    for (const st of before!.phases.flatMap((ph) => ph.steps)) {
      if (stale.includes(st.id) && hit.has(st.id)) {
        dropped.push({ programme: p.name, label: st.label });
      }
    }
  }
  refuseNewErrors(checkFuture(files, ops));
  if (typeof input.dehors === "boolean") {
    const op = await dehorsOp(root, slug, input.dehors, bases[MATERIEL_PATH]);
    if (op) ops.push(op);
  }
  await writeAll(root, ops);
  return json({ state: await readState(root), dropped });
}
