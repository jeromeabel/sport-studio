import type { Studio } from "../../domain/studio";
import type { SendResult } from "./api";

type SendError = Extract<SendResult, { code: "errors" }>["errors"][number];
export type SendIssue = { name: string; reason: string; to: string | null };

/** Une erreur de préparation, dite avec le nom de la note et un lien vers le bon endroit. */
export function sendIssue(e: SendError, studio: Studio): SendIssue {
  const slug = e.path?.split("/").at(-1)?.replace(/\.md$/, "") ?? "";
  const kind = /(?:^|\/)(seances|programmes|conseils|reperes|catalogue)\//.exec(e.path ?? "")?.[1];
  if (kind === "seances") {
    const s = studio.seances.find((x) => x.slug === slug);
    const label = s?.phases.flatMap((p) => p.steps).find((x) => x.id === e.step)?.label;
    const reason =
      e.step && label ? e.message.replace(`étape ${e.step}`, `« ${label} »`) : e.message;
    const query = e.step ? `?etape=${encodeURIComponent(e.step)}` : "";
    return { name: s?.title ?? slug, reason, to: `/studio/seances/${slug}${query}` };
  }
  if (kind === "catalogue") {
    const x = studio.exercises.find((y) => y.slug === slug);
    return { name: x?.name ?? slug, reason: e.message, to: `/studio/exercices/${slug}/reglages` };
  }
  if (kind === "programmes") {
    const p = studio.programmes.find((x) => x.slug === slug);
    return { name: p?.name ?? slug, reason: e.message, to: `/studio/programmes/${slug}` };
  }
  if (kind === "conseils") {
    return { name: "Une consigne", reason: e.message, to: `/studio/conseils/${slug}` };
  }
  if (kind === "reperes") {
    const r = studio.reperes?.find((x) => x.slug === slug);
    return { name: r?.label ?? slug, reason: e.message, to: `/studio/tests/${slug}` };
  }
  return { name: e.path ?? "Préparation du fichier", reason: e.message, to: null };
}
