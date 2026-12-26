import type {
  Block,
  ProgrammeFrontmatter,
  ProgrammeTest,
  SeanceFrontmatter,
} from "../../domain/schema";
import type { Fiche } from "../../domain/fiche";
import type { JournalEntry } from "../../domain/journal";
import type { CarryPlan } from "../../domain/programme-edit";
import type { StudioState } from "../../node/studio-state";
import type { SendResult } from "../../node/studio-send";
import type {
  FicheNote,
  MaterielNote,
  ObjectifsNote,
  ProfilEdit,
  ProfilName,
  ProfilNote,
  ProfilSaved,
  TextNote,
} from "../../node/studio-profil";

import type { Reference, ReferenceText } from "../../node/references";
import type { ClaudeLine, Question } from "../../node/studio-claude";
import { withoutPaths } from "./text";

export type { CarryPlan, ClaudeLine, Reference, ReferenceText, SendResult, StudioState };
export type {
  FicheNote,
  MaterielNote,
  ObjectifsNote,
  ProfilEdit,
  ProfilName,
  ProfilNote,
  TextNote,
};
export type ApiResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: number;
      error: string;
      fields?: Record<string, string>;
      errors?: string[];
      usedBy?: string[];
      /** Note en cause (conflit sur une autre note que celle enregistrée). */
      path?: string;
      /** Idées du coach qui citent ce qu'on retire (slugs). */
      propositions?: string[];
    };

export type Kind = "exercise" | "seance" | "programme" | "conseil" | "repere";
export type SaveRequest = {
  kind: Kind;
  slug: string;
  base: string | null;
  data: Record<string, unknown>;
  cues?: string[];
  notes?: string;
  body?: string;
};
export type CreateExerciseRequest = {
  slug: string;
  data: Record<string, unknown>;
  cues?: string[];
  notes?: string;
  images: { name: string; base64: string }[];
};
export type DeleteRequest = { kind: Kind; slug: string; base: string };
export type CompileResult = { path: string; bytes: number; warnings?: string[] };

const BASE = "/api/studio";

async function call<T>(method: string, path: string, type?: string, body?: BodyInit) {
  try {
    const res = await fetch(`${BASE}/${path}`, {
      method,
      headers: type ? { "Content-Type": type } : undefined,
      body,
    });
    const payload: unknown = await res.json().catch(() => null);
    if (res.ok) return { ok: true, data: payload as T } as const;
    const e = (payload ?? {}) as Record<string, unknown>;
    return {
      ok: false,
      status: res.status,
      error: typeof e.error === "string" ? withoutPaths(e.error) : `erreur HTTP ${res.status}`,
      fields: e.fields as Record<string, string> | undefined,
      errors: (e.errors as string[] | undefined)?.map((x) => withoutPaths(x)),
      usedBy: e.usedBy as string[] | undefined,
      path: typeof e.path === "string" ? e.path : undefined,
      propositions: e.propositions as string[] | undefined,
    } as const;
  } catch {
    return {
      ok: false,
      status: 0,
      error: "serveur de dev injoignable (pnpm dev est-il lancé ?)",
    } as const;
  }
}

const json = <T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> =>
  call<T>(method, path, body === undefined ? undefined : "application/json", JSON.stringify(body));

export const getState = () => call<StudioState>("GET", "state");
/** Journal rangé sur l'ordinateur, entrées effacées exclues. */
export const getJournal = () => call<{ entries: JournalEntry[] }>("GET", "journal");
export const postJournal = (entry: JournalEntry) =>
  json<{ entries: JournalEntry[] }>("POST", "journal", { entry });
export const saveNote = (req: SaveRequest) => json<StudioState>("PUT", "note", req);
export type SaveSeanceRequest = {
  base: string | null;
  data: SeanceFrontmatter;
  body: string;
  /** « Se fait dehors », écrit dans `materiel.md` avec la séance ; absent = inchangé. */
  dehors?: boolean;
  /** Versions des notes que l'enregistrement peut toucher, par chemin. */
  bases: Record<string, string>;
};
export type SaveSeanceResult = {
  state: StudioState;
  dropped: { programme: string; label: string }[];
};
export const saveSeance = (slug: string, req: SaveSeanceRequest) =>
  json<SaveSeanceResult>("POST", `save-seance/${slug}`, req);
export const getProfilNote = (name: ProfilName) => call<ProfilNote>("GET", `profil/${name}`);
export const getFiche = () => call<FicheNote>("GET", "profil/fiche");
export const saveFiche = (version: string | null, data: Fiche) =>
  json<FicheNote>("PUT", "profil/fiche", { version, data });
/** `version` nulle = note encore absente, créée ici. */
export type SaveProfilRequest = { version: string | null } & (
  | { edit: ProfilEdit }
  | { data: Record<string, unknown>; body: string; bases?: Record<string, string> }
);
export const saveProfilNote = (name: ProfilName, req: SaveProfilRequest) =>
  json<ProfilSaved>("PUT", `profil/${name}`, req);
export const sendToPhone = (force = false) => json<SendResult>("POST", "send", { force });
export const createExercise = (req: CreateExerciseRequest) =>
  json<StudioState>("POST", "exercise", req);
export const uploadImage = (slug: string, blob: Blob) =>
  call<{ name: string }>("POST", `image/${slug}`, "image/png", blob);
export const deleteNote = (req: DeleteRequest) => json<StudioState>("DELETE", "note", req);
export const publish = (slug: string) => json<StudioState>("POST", `publish/${slug}`, {});
export const compile = () => json<CompileResult>("POST", "compile", {});
export const carryPlan = (slug: string) => call<CarryPlan>("GET", `carry-levels/${slug}`);
export const carry = (slug: string, bases: Record<string, string>) =>
  json<StudioState>("POST", `carry-levels/${slug}`, { bases });

export type Decision = "accepted" | "modified" | "refused" | "seen";
export type ApplyOutcome = {
  id: string;
  outcome: "applied" | "obsolete" | "blocked";
  outcomeNote?: string;
};
export type ApplyResult = {
  state: StudioState;
  outcomes: ApplyOutcome[];
  week: number;
  monday: string;
};

export const decideItem = (
  slug: string,
  req: { base: string; item: string; decision: Decision; final?: Record<string, unknown> | string },
) => json<StudioState>("PUT", `proposition/${slug}/decision`, req);
/** `point` : `programmeBase` ; `conseil` : `bases` (version de chaque note désactivée). */
export type ApplyRequest = {
  base: string;
  programmeBase?: string;
  bases?: Record<string, string>;
};
export const applyProposition = (slug: string, req: ApplyRequest) =>
  json<ApplyResult>("POST", `proposition/${slug}/apply`, req);
export const closeProposition = (slug: string, req: { base: string }) =>
  json<StudioState>("POST", `proposition/${slug}/close`, req);
export const seanceFromProposition = (
  slug: string,
  req: { base: string; slug: string; seance?: SeanceFrontmatter; variantOf?: string },
) => json<{ state: StudioState; slug: string }>("POST", `proposition/${slug}/seance`, req);
export const saveSeanceDraft = (
  slug: string,
  req: { base: string; seance: SeanceFrontmatter; variantOf?: string },
) => json<StudioState>("PUT", `proposition/${slug}/seance`, req);
export const saveProgrammeDraft = (
  slug: string,
  req: { base: string; complet?: ProgrammeFrontmatter; blocks?: Block[]; tests?: ProgrammeTest[] },
) => json<StudioState>("PUT", `proposition/${slug}/programme`, req);
export const acceptProgramme = (
  slug: string,
  req: {
    base: string;
    programmeBase?: string;
    complet?: ProgrammeFrontmatter;
    blocks?: Block[];
    tests?: ProgrammeTest[];
  },
) => json<{ state: StudioState; slug: string }>("POST", `proposition/${slug}/programme`, req);

/** `bundle.zip` tel que compilé (téléchargement). */
export async function getBundle(): Promise<ApiResult<Blob>> {
  try {
    const res = await fetch(`${BASE}/bundle`);
    if (res.ok) return { ok: true, data: await res.blob() };
    const e = ((await res.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    return {
      ok: false,
      status: res.status,
      error: typeof e.error === "string" ? e.error : `erreur HTTP ${res.status}`,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: "serveur de dev injoignable (pnpm dev est-il lancé ?)",
    };
  }
}

/** Notes de savoir et sources ; sans mot, toutes. */
export const findReferences = (query: string) => json<Reference[]>("POST", "references", { query });
export const getReference = (kind: string, id: string) =>
  call<ReferenceText>("GET", `reference/${kind}/${id}`);

export type AskClaude = Partial<Question> & { question: string };

/**
 * Pose une question à Claude ; la réponse arrive par morceaux. Une erreur est un morceau comme un
 * autre ; arrêter par `signal` ne dit rien de plus.
 */
export async function askClaude(
  req: AskClaude,
  say: (line: ClaudeLine) => void,
  signal: AbortSignal,
): Promise<void> {
  try {
    const res = await fetch(`${BASE}/claude`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
      signal,
    });
    if (!res.ok || !res.body) {
      const e = ((await res.json().catch(() => null)) ?? {}) as Record<string, unknown>;
      say({ error: typeof e.error === "string" ? e.error : `erreur HTTP ${res.status}` });
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let rest = "";
    for (;;) {
      const { value, done } = await reader.read();
      rest += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = rest.split("\n");
      rest = lines.pop()!;
      for (const line of lines) if (line) say(JSON.parse(line) as ClaudeLine);
      if (done) return;
    }
  } catch {
    if (!signal.aborted) say({ error: "La discussion s'est coupée. Repose ta question." });
  }
}
