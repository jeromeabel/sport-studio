import { join } from "node:path";
import { ownedFor, seanceMissing } from "../domain/materiel.ts";
import { addWeeks, pickActiveProgramme } from "../domain/programme.ts";
import { checkStudio, type Studio } from "../domain/studio.ts";
import { compileToDisk, localDate } from "./compile-disk.ts";
import { loadConfig } from "./config.ts";
import { loadStudioFiles } from "./load.ts";
import { loadMateriel } from "./materiel.ts";
import { BUNDLE_NAME, findPhoneDownload, sendToPhone, type Gio } from "./phone.ts";
import type { PublishVersion } from "./publish-version.ts";
import { sentState, writeSent } from "./unsent.ts";

export type SendError = { path: string | null; message: string; step?: string };
export type SendResult =
  /** `published` : la date est en ligne, le téléphone saura qu'il faut importer. */
  | { code: "sent"; published: boolean }
  | { code: "no-phone" }
  | { code: "busy" }
  | { code: "errors"; errors: SendError[] }
  | {
      code: "infeasible";
      seances: { slug: string; title: string; step: string; missing: string[] }[];
    };

/** Séances qui servent : programme en cours (dès cette semaine) et à venir, pauses, « chaque jour ». */
export function usedSeances(studio: Studio, today: string): Set<string> {
  const used = new Set(studio.seances.filter((s) => s.quick || s.daily).map((s) => s.slug));
  const active = pickActiveProgramme(studio.programmes, today);
  for (const p of studio.programmes) {
    if (p !== active && p.start <= today) continue;
    let week = 0;
    for (const b of p.blocks) {
      week += b.weeks;
      if (addWeeks(p.start, week) <= today) continue;
      for (const plan of Object.values(b.days)) {
        for (const i of plan.items) if ("seance" in i) used.add(i.seance);
      }
    }
  }
  return used;
}

export function parseCompileError(line: string): SendError {
  const m = /^(\S+\.md)\s*:\s*(.*)$/s.exec(line);
  if (!m) return { path: null, message: line };
  const step = /étape ([a-z0-9-]{3,})/.exec(m[2]!)?.[1];
  return { path: m[1]!, message: m[2]!, ...(step ? { step } : {}) };
}

const sending = new Set<string>();

/** Prépare le fichier puis le copie sur le téléphone ; un seul envoi à la fois. */
export async function sendBundle(
  root: string,
  now: Date,
  gio: Gio,
  force: boolean,
  publish: PublishVersion,
): Promise<SendResult> {
  if (sending.has(root)) return { code: "busy" };
  sending.add(root);
  try {
    // Lu avant la préparation : ce qui change pendant la copie reste compté « à envoyer ».
    const state = await sentState(root, now);
    const compiled = await compileToDisk(root, now);
    if (!compiled.ok) return { code: "errors", errors: compiled.errors.map(parseCompileError) };
    const { materiel } = await loadMateriel(root);
    if (materiel && !force) {
      const { studio } = checkStudio(await loadStudioFiles(root));
      const used = usedSeances(studio, localDate(now));
      const seances = studio.seances.flatMap((s) => {
        const gaps = used.has(s.slug) ? seanceMissing(s, studio, ownedFor(materiel, s.slug)) : [];
        const missing = [...new Set(gaps.flatMap((g) => g.missing))];
        return gaps.length > 0
          ? [{ slug: s.slug, title: s.title, step: gaps[0]!.step, missing }]
          : [];
      });
      if (seances.length > 0) return { code: "infeasible", seances };
    }
    const download = await findPhoneDownload(gio, (await loadConfig(root)).phoneDir);
    if (!download) return { code: "no-phone" };
    // Débranché pendant la copie : même message, il n'y a rien d'autre à faire.
    const copied = await sendToPhone(gio, download, join(root, "data", "build", BUNDLE_NAME)).then(
      () => true,
      () => false,
    );
    if (!copied) return { code: "no-phone" };
    // Le téléphone a reçu le fichier : un compteur pas écrit ne fait pas échouer l'envoi.
    await writeSent(root, state).catch(() => {});
    return { code: "sent", published: await publish(root, now.toISOString()) };
  } finally {
    sending.delete(root);
  }
}
