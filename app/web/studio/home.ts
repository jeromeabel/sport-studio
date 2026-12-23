import { splitParts } from "../../domain/note-parts";
import type { ProgrammeProposition } from "../../domain/proposition";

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

const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/**
 * « Programme proposé · 2 décembre · 6 semaines » (complet) ou « Bloc suivant proposé · … » (suite ;
 * semaines des blocs proposés seulement).
 */
export function programmePropositionLine(p: ProgrammeProposition): string {
  const blocks = p.complet?.blocks ?? p.suite?.blocks ?? [];
  const weeks = blocks.reduce((n, b) => n + b.weeks, 0);
  const what = p.complet ? "Programme proposé" : "Bloc suivant proposé";
  return `${what} · ${longDate(p.date)} · ${plural(weeks, "semaine", "semaines")}`;
}

/** Un avis : `date` nulle si le titre n'en porte pas ; `text` = le Markdown recopié, tel quel. */
export type Avis = { date: string | null; who: string; text: string };
const AVIS_TITLE = /^(\d{4}-\d{2}(?:-\d{2})?)\s*[—–-]\s*(.*)$/;

/** Parties de niveau 2 avec leurs sous-parties ; les plus récentes d'abord, sans date à la fin. */
export function avisOf(note: string): Avis[] {
  const parts = splitParts(note);
  const list = parts.flatMap((p, i): Avis[] => {
    if (p.level !== 2) return [];
    const end = parts.slice(i + 1).find((n) => n.level <= 2)?.start ?? note.length;
    const own = note.slice(p.start, end).replace(/\r\n?/g, "\n");
    const text = own.slice(own.indexOf("\n") + 1 || own.length);
    const m = AVIS_TITLE.exec(p.title);
    return [
      {
        date: m?.[1] ?? null,
        who: m?.[2] ?? p.title,
        text: text.replace(/\n\s*-{3,}\s*$/, "").trim(),
      },
    ];
  });
  // Jour non précisé : fin du mois ; à date égale, le dernier écrit dans la note d'abord.
  const rank = (a: Avis): string => (a.date?.length === 7 ? `${a.date}-99` : (a.date ?? ""));
  return list.reverse().sort((a, b) => rank(b).localeCompare(rank(a)));
}

/** `AAAA-MM-JJ` ou `AAAA-MM` → « 4 mars 2026 », « mars 2026 ». */
export const avisDate = (date: string): string =>
  `${date.length > 7 ? longDate(date) : MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

/** Zones en jeu : les titres des parties des points faibles, tels qu'ils sont écrits. */
export const zonesOf = (note: string): string[] =>
  splitParts(note).flatMap((p) => (p.level === 2 && p.title ? [p.title] : []));
