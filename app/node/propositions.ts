import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { conseilWarnings } from "../domain/conseil.ts";
import { departDone } from "../domain/depart.ts";
import { isLive } from "../domain/journal.ts";
import { noteToEntry } from "../domain/journal-note.ts";
import { materielIssues, seanceMaterielIssues } from "../domain/materiel.ts";
import { crossCheckProgrammes, type ObjectifsState } from "../domain/programme-proposition.ts";
import { parsePropositionNote, type PropositionNote } from "../domain/proposition.ts";
import { OBJECTIFS_PATH, parseObjectifs, type Objectif } from "../domain/profil.ts";
import { parseRegles, REGLES_PATH, unknownCibles, type Regle } from "../domain/regles.ts";
import { unknownObjectifs } from "../domain/repere-facts.ts";
import { checkSavoirNote, SAVOIR_PARTS } from "../domain/savoir.ts";
import { checkStudio, type Studio } from "../domain/studio.ts";
import { localDate } from "./compile-disk.ts";
import { JOURNAL_DIR, loadEntries } from "./journal-import.ts";
import { loadStudioFiles } from "./load.ts";
import { loadMateriel } from "./materiel.ts";

export const PROPOSITIONS_DIR = "data/propositions";
export const SAVOIR_DIRS = SAVOIR_PARTS.map((part) => `data/savoir/${part}`);

export type JournalRef = { id: string; date: string; seance: string | null; label: string };

/** Noms des notes `.md` d'un dossier, triés ; dossier absent = vide. */
async function noteNames(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return [];
    throw e;
  });
  return entries
    .filter((e) => e.isFile() && e.name.endsWith(".md"))
    .map((e) => e.name)
    .sort();
}

/** Notes de proposition lues, sans contrôles croisés de programme. */
export async function loadParsedPropositions(
  root: string,
  studio: Studio,
): Promise<PropositionNote[]> {
  const notes: PropositionNote[] = [];
  for (const name of await noteNames(join(root, PROPOSITIONS_DIR))) {
    const text = await readFile(join(root, PROPOSITIONS_DIR, name), "utf8");
    notes.push(parsePropositionNote(`${PROPOSITIONS_DIR}/${name}`, text, studio));
  }
  return notes;
}

/** Notes de proposition ; les propositions de programme ouvertes reçoivent leurs contrôles croisés. */
export async function loadPropositions(
  root: string,
  studio: Studio,
  today: string = localDate(new Date()),
): Promise<PropositionNote[]> {
  const notes = await loadParsedPropositions(root, studio);
  const { state } = await loadObjectifs(root);
  return crossCheckProgrammes(notes, studio, state, today);
}

export async function loadSavoirErrors(root: string): Promise<string[]> {
  const errors: string[] = [];
  for (const dir of SAVOIR_DIRS) {
    for (const name of await noteNames(join(root, dir))) {
      const text = await readFile(join(root, dir, name), "utf8");
      errors.push(...checkSavoirNote(`${dir}/${name}`, text));
    }
  }
  return errors;
}

/**
 * Objectifs du profil ; fichier absent = `null` sans erreur. `state` distingue la note absente
 * (`null`) de la note invalide ou illisible (`"invalides"`, avec une ligne d'erreur).
 */
export async function loadObjectifs(
  root: string,
): Promise<{ objectifs: Objectif[] | null; state: ObjectifsState; errors: string[] }> {
  let text: string;
  try {
    text = await readFile(join(root, OBJECTIFS_PATH), "utf8");
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return { objectifs: null, state: null, errors: [] };
    return {
      objectifs: null,
      state: "invalides",
      errors: [`${OBJECTIFS_PATH} : illisible (${code ?? String(e)})`],
    };
  }
  const { objectifs, errors } = parseObjectifs(OBJECTIFS_PATH, text);
  return { objectifs, state: objectifs ?? "invalides", errors };
}

/** Règles du profil ; fichier absent = aucune règle, aucune erreur. */
export async function loadRegles(
  root: string,
  studio: Studio,
): Promise<{ items: Regle[]; errors: string[] }> {
  let text: string;
  try {
    text = await readFile(join(root, REGLES_PATH), "utf8");
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    return {
      items: [],
      errors: code === "ENOENT" ? [] : [`${REGLES_PATH} : illisible (${code ?? "?"})`],
    };
  }
  const { regles, errors } = parseRegles(text);
  return { items: regles, errors: [...errors, ...unknownCibles(regles, studio)] };
}

/** Index du journal pour résoudre les `refs` ; une note illisible est ignorée. */
export async function loadJournalIndex(root: string): Promise<JournalRef[]> {
  const refs: JournalRef[] = [];
  for (const name of await noteNames(join(root, JOURNAL_DIR))) {
    try {
      const e = noteToEntry(await readFile(join(root, JOURNAL_DIR, name), "utf8"));
      if (!isLive(e)) continue;
      refs.push(
        e.kind === "note"
          ? { id: e.id, date: e.date, seance: null, label: "Note du jour" }
          : e.kind === "activity" || e.kind === "releve" || e.kind === "endroit"
            ? { id: e.id, date: e.date, seance: null, label: e.label }
            : { id: e.id, date: e.date, seance: e.seance, label: "" },
      );
    } catch {
      continue;
    }
  }
  return refs;
}

/** Réponses du coach : l'entrée citée existe au journal (non effacée), l'étape y existe. */
export async function reponseIssues(root: string, studio: Studio): Promise<string[]> {
  if ((studio.reponses ?? []).length === 0) return [];
  const entries = await loadEntries(join(root, JOURNAL_DIR)).catch(() => null);
  if (entries === null) return ["data/journal/ : une note illisible, réponses non vérifiées"];
  const out: string[] = [];
  for (const r of studio.reponses ?? []) {
    const at = `data/reponses/${r.slug}.md : `;
    const entry = entries.find((e) => e.id === r.entry);
    if (!entry) out.push(`${at}entry : « ${r.entry} » introuvable au journal`);
    else if (r.step !== undefined) {
      const known = entry.kind === "seance" && entry.steps.some((s) => s.id === r.step);
      if (!known) out.push(`${at}step : « ${r.step} » introuvable dans l'entrée « ${r.entry} »`);
    }
  }
  return out;
}

/**
 * Avertissement (jamais une erreur) : une proposition de programme existe alors que le journal du
 * poste n'a pas fini le bilan de départ (le téléphone peut avoir de l'avance, journal pas encore tiré).
 */
async function departWarnings(
  root: string,
  studio: Studio,
  notes: readonly PropositionNote[],
): Promise<string[]> {
  if (!notes.some((n) => n.proposition?.kind === "programme" && n.proposition.status === "open"))
    return [];
  const entries = await loadEntries(join(root, JOURNAL_DIR)).catch(() => []);
  if (departDone(studio.reperes ?? [], entries)) return [];
  return ["bilan de départ absent du journal du poste (le téléphone est peut-être en avance)"];
}

/** Séances et propositions de séance ouvertes, infaisables avec le matériel du profil. */
async function materielErrors(
  root: string,
  studio: Studio,
  notes: readonly PropositionNote[],
): Promise<string[]> {
  const { materiel, errors } = await loadMateriel(root);
  if (materiel === null) return errors;
  return [
    ...materielIssues(studio, materiel),
    ...notes.flatMap(({ path, proposition: p }) =>
      p?.kind === "seance" && p.status === "open"
        ? seanceMaterielIssues(path, { ...p.seance, slug: p.slug }, studio, materiel)
        : [],
    ),
  ];
}

/** Lignes et nombre d'erreurs de `coach:check` ; les avertissements de prudence ne comptent pas. */
export async function coachCheckLines(
  root: string,
  wanted: string[],
): Promise<{ lines: string[]; errorCount: number }> {
  const { studio, errors } = checkStudio(await loadStudioFiles(root));
  const all = await loadPropositions(root, studio);
  const lines: string[] = [];
  let errorCount = 0;
  let count = 0;

  const targets = wanted.length === 0 ? all.map((n) => n.path) : wanted;
  for (const path of targets) {
    if (!path.startsWith(`${PROPOSITIONS_DIR}/`)) {
      lines.push(`${path} : hors de ${PROPOSITIONS_DIR}/`);
      errorCount++;
      continue;
    }
    const note = all.find((n) => n.path === path);
    count++;
    if (!note) {
      lines.push(`${path} : introuvable`);
      errorCount++;
    } else if (note.errors.length === 0) {
      lines.push(`ok  ${path}`);
    } else {
      lines.push(...note.errors);
      errorCount += note.errors.length;
    }
  }
  const departWarning = await departWarnings(root, studio, all);
  const savoir = await loadSavoirErrors(root);
  const materiel = await materielErrors(root, studio, all);
  const conseils = errors.filter((e) => e.startsWith("data/conseils/"));
  const seances = errors.filter((e) => e.startsWith("data/seances/"));
  const reponses = [
    ...errors.filter((e) => e.startsWith("data/reponses/")),
    ...(await reponseIssues(root, studio)),
  ];
  const { errors: objectifs, state } = await loadObjectifs(root);
  const { errors: regles } = await loadRegles(root, studio);
  const reperes = [
    ...errors.filter((e) => e.startsWith("data/reperes/")),
    // Objectifs invalides : leur propre erreur suffit.
    ...(state === "invalides"
      ? []
      : unknownObjectifs(studio.reperes ?? [], state?.map((o) => o.id) ?? [])),
  ];
  lines.push(
    ...savoir,
    ...objectifs,
    ...regles,
    ...reperes,
    ...reponses,
    ...seances,
    ...materiel,
    ...conseils,
    ...conseilWarnings(studio),
    ...departWarning,
  );
  errorCount +=
    savoir.length +
    objectifs.length +
    regles.length +
    reperes.length +
    reponses.length +
    seances.length +
    materiel.length +
    conseils.length;
  lines.push(`${count} proposition(s), ${errorCount} erreur(s)`);
  return { lines, errorCount };
}
