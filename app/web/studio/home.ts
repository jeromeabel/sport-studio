import type { PropositionNote } from "../../domain/proposition";
import type { Studio } from "../../domain/studio";
import type { JournalRef } from "../../node/propositions";
import type { StudioState } from "./api";
import { exercisePath, TYPE_LABELS } from "./catalogue";
import { itemView } from "./propositions";
import { errorsFor } from "./text";
import { doseLine } from "./usage";

const MONTHS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

const dayMonth = (day: number, month: number): string =>
  `${day === 1 ? "1er" : day} ${MONTHS[month]}`;

/** `AAAA-MM-JJ` → « 2 décembre », « 1er décembre ». */
export const longDate = (iso: string): string =>
  dayMonth(Number(iso.slice(8, 10)), Number(iso.slice(5, 7)) - 1);

/** Instant ISO → « 1er décembre à 21 h 40 » (heure locale). */
export function longDateTime(iso: string): string {
  const d = new Date(iso);
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${dayMonth(d.getDate(), d.getMonth())} à ${d.getHours()} h ${mm}`;
}

const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** `to` : séance → l'éditeur de séance (relecture fine), sinon la fiche de la proposition. */
export type ReviewRow = { slug: string; title: string; line: string; newCount: number; to: string };

/** Une ligne par proposition ouverte et lisible (même règle que le compte de la nav). */
export function reviewRows(
  propositions: PropositionNote[],
  studio: Studio,
  journal: JournalRef[],
  fresh: ReadonlySet<string>,
): ReviewRow[] {
  return propositions.flatMap((n): ReviewRow[] => {
    const p = n.proposition;
    if (!p || p.status !== "open" || n.blocking.length > 0) return [];
    const date = longDate(p.date);
    if (p.kind === "seance") {
      const steps = p.seance.phases.flatMap((ph) => ph.steps);
      const newCount = new Set(steps.flatMap((s) => (s.slug && fresh.has(s.slug) ? [s.slug] : [])))
        .size;
      const dont = newCount > 0 ? `, dont ${plural(newCount, "nouveau", "nouveaux")}` : "";
      return [
        {
          slug: n.slug,
          title: p.seance.title,
          line: `Séance proposée · ${date} · ${plural(steps.length, "exercice", "exercices")}${dont}`,
          newCount,
          to: `/studio/propositions/${n.slug}/seance`,
        },
      ];
    }
    if (p.kind === "point") {
      const [only] = p.items;
      if (p.items.length === 1 && only) {
        const v = itemView(only, studio, journal);
        const what = v.to ? `${v.from} → ${v.to}` : v.action;
        return [
          {
            slug: n.slug,
            title: `${v.seanceTitle} › ${v.stepLabel}`,
            line: `Palier proposé · ${date} · ${[what, only.why].filter(Boolean).join(", ")}`,
            newCount: 0,
            to: `/studio/propositions/${n.slug}`,
          },
        ];
      }
      return [
        {
          slug: n.slug,
          title: p.summary,
          line: `Paliers proposés · ${date} · ${plural(p.items.length, "étape", "étapes")}`,
          newCount: 0,
          to: `/studio/propositions/${n.slug}`,
        },
      ];
    }
    return [
      {
        slug: n.slug,
        title: p.summary,
        line: `${p.items.length > 1 ? "Conseils proposés" : "Conseil proposé"} · ${date} · ${plural(p.items.length, "conseil", "conseils")}`,
        newCount: 0,
        to: `/studio/propositions/${n.slug}`,
      },
    ];
  });
}

export type NewExerciseRow = {
  slug: string;
  name: string;
  /** « Renfo · dans Gainage débutant » */
  line: string;
  /** Première posture, absente si son image manque. */
  image?: string;
  private: boolean;
  noImage: boolean;
};

/** Exercice nouveau → ligne : « Sans image » quand une image de posture manque. */
export function newExerciseRows(
  fresh: { slug: string; in: string[] }[],
  studio: Studio,
  errors: readonly string[],
): NewExerciseRow[] {
  return fresh.flatMap(({ slug, in: within }): NewExerciseRow[] => {
    const e = studio.exercises.find((x) => x.slug === slug);
    if (!e) return [];
    const noImage = errorsFor(errors, exercisePath(e.slug, e.private)).some(
      (m) => m.includes(" : postures.") && m.endsWith("introuvable"),
    );
    const where = within.length ? `dans ${within.join(", ")}` : "dans aucune séance";
    return [
      {
        slug,
        name: e.name,
        line: `${TYPE_LABELS[e.type]} · ${where}`,
        ...(!noImage && e.postures[0] ? { image: e.postures[0].image } : {}),
        private: e.private,
        noImage,
      },
    ];
  });
}

const KIND_NAMES = {
  exercise: "Exercice",
  seance: "Séance",
  programme: "Programme",
  conseil: "Conseil",
} as const;

const clip = (s: string, n = 40): string => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

/** Note modifiée depuis le dernier bundle → nature + nom (le slug si la note est illisible). */
export function changedRows(
  bundle: NonNullable<StudioState["bundle"]>,
  studio: Studio,
): { path: string; kind: string; name: string }[] {
  return bundle.changed.map((c) => {
    const name =
      c.kind === "exercise"
        ? studio.exercises.find((x) => x.slug === c.slug)?.name
        : c.kind === "seance"
          ? studio.seances.find((x) => x.slug === c.slug)?.title
          : c.kind === "programme"
            ? studio.programmes.find((x) => x.slug === c.slug)?.name
            : (() => {
                const text = studio.conseils.find((x) => x.slug === c.slug)?.text;
                return text ? `« ${clip(text)} »` : undefined;
              })();
    return { path: c.path, kind: KIND_NAMES[c.kind], name: name ?? c.slug };
  });
}

export { doseLine };
