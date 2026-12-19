import Dexie, { type EntityTable } from "dexie";
import type { Bundle } from "../domain/bundle";
import { pruneAdjustments, type Adjustment } from "../domain/dose-view";
import type { JournalEntry } from "../domain/journal";
import type { PlanStep, PlayerState } from "../domain/player";
import { readBundle, summarize } from "../domain/read-bundle";
import { renumberJournal } from "../domain/renumber";
import { programmeWeek } from "../domain/week";
import type { SyncDir } from "./sync";

export type BundleRow = { id: "current"; bundle: Bundle; importedAt: string };
/** Posture : octets + type MIME ; l'URL d'affichage est créée à la demande. */
export type PostureRow = { path: string; bytes: Uint8Array; mime: string };
export type AdjustmentRow = Adjustment & { key: string };
/**
 * Séance en cours : son propre plan figé, jamais touché par un import. `date` : jour local de
 * départ ; `week` : semaine bornée du programme, `null` sans programme.
 */
export type SessionRow = {
  id: "current";
  seance: string;
  date: string;
  week: number | null;
  programme?: string;
  /** Séance prévue que celle-ci remplace (imprévu « séance légère »). */
  replaces?: string;
  /** Partie 2 du bilan de départ (lot 18) : à la fin, retour au bilan, pas de fête. */
  depart?: true;
  plan: PlanStep[];
  state: PlayerState;
  lastSeenAt: number;
};

/** Dossier de synchronisation choisi (lot 15) : la poignée du navigateur, gardée telle quelle. */
export type FolderRow = { id: "current"; handle: SyncDir };

/** Révision de paliers déjà appliquée au journal (lot 19f) : `<repere>/<id>`, une fois par téléphone. */
export type RenumberedRow = { key: string };

export const adjustmentKey = (seance: string, step: string, date?: string) =>
  date === undefined ? `${seance}/${step}` : `${seance}/${step}@${date}`;

export class SportDb extends Dexie {
  bundle!: EntityTable<BundleRow, "id">;
  postures!: EntityTable<PostureRow, "path">;
  journal!: EntityTable<JournalEntry, "id">;
  adjustments!: EntityTable<AdjustmentRow, "key">;
  session!: EntityTable<SessionRow, "id">;
  folder!: EntityTable<FolderRow, "id">;
  renumbered!: EntityTable<RenumberedRow, "key">;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      bundle: "id",
      postures: "path",
      journal: "id, date",
      adjustments: "key",
      session: "id",
    });
    this.version(2).stores({ folder: "id" });
    this.version(3).stores({ renumbered: "key" });
  }
}

export const makeDb = (name = "sport-studio"): SportDb => new SportDb(name);
export const db = makeDb();

export type ImportResult =
  { ok: true; summary: string; droppedAdjustments: number } | { ok: false; errors: string[] };

/** Tout ou rien : bundle, postures et ajustements dans une transaction ; journal et séance intacts. */
export async function importBundle(
  target: SportDb,
  zip: Uint8Array,
  today: string,
  now: () => string = () => new Date().toISOString(),
): Promise<ImportResult> {
  const read = readBundle(zip);
  if (!read.ok) return read;
  const { bundle, postures } = read;
  const week = bundle.programme ? programmeWeek(bundle.programme, today).week : null;

  try {
    const dropped = await target.transaction(
      "rw",
      target.bundle,
      target.postures,
      target.adjustments,
      target.journal,
      target.renumbered,
      async () => {
        const before = await target.adjustments.toArray();
        const kept = pruneAdjustments(before, bundle, week, today);
        await target.bundle.put({ id: "current", bundle, importedAt: now() });
        await target.postures.clear();
        await target.postures.bulkPut(
          Object.entries(postures).map(([path, bytes]) => ({ path, bytes, mime: "image/png" })),
        );
        // Paliers réordonnés : les relevés dont le texte colle suivent, une seule fois (lot 19f).
        const done = new Set((await target.renumbered.toArray()).map((r) => r.key));
        const { changed, keys } = renumberJournal(
          await target.journal.toArray(),
          (bundle.reperes ?? []).flatMap((r) => (r.kind === "palier" ? [r] : [])),
          done,
        );
        // Datés d'ici : le remap gagne à la fusion et arrive aussi dans le journal de l'ordinateur.
        const updatedAt = now();
        if (changed.length) await target.journal.bulkPut(changed.map((e) => ({ ...e, updatedAt })));
        if (keys.length) await target.renumbered.bulkPut(keys.map((key) => ({ key })));
        await target.adjustments.clear();
        await target.adjustments.bulkPut(
          kept.map((a) => ({ ...a, key: adjustmentKey(a.seance, a.step, a.date) })),
        );
        // Un « Cette fois » d'un autre jour expire sans bruit : seul compte ce que le bundle a changé.
        return before.filter((a) => !kept.includes(a) && (a.date ?? today) === today).length;
      },
    );
    void navigator.storage?.persist?.()?.catch(() => undefined);
    return { ok: true, summary: summarize(bundle, today).text, droppedAdjustments: dropped };
  } catch {
    return { ok: false, errors: ["écriture impossible dans le stockage du téléphone"] };
  }
}
