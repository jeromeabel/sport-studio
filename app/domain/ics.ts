import { addDays } from "./calendar.ts";
import { DAYS, type Day } from "./schema.ts";
import { dayOf } from "./week.ts";

const BYDAY: Record<Day, string> = {
  lun: "MO",
  mar: "TU",
  mer: "WE",
  jeu: "TH",
  ven: "FR",
  sam: "SA",
  dim: "SU",
};

/** Un seul rappel par appareil : le même identifiant, pour qu'un agenda puisse le remplacer. */
export const REMINDER_UID = "rappel-seance@sport-studio";

export const escapeIcs = (text: string): string =>
  text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Plie une ligne à 75 octets (RFC 5545), sans couper un caractère. */
export function foldIcs(line: string): string {
  const size = (s: string) => new TextEncoder().encode(s).length;
  const out: string[] = [];
  let current = "";
  let used = 0;
  for (const c of line) {
    const n = size(c);
    if (used + n > 75) {
      out.push(current);
      current = " "; // la suite commence par une espace, comptée dans les 75
      used = 1;
    }
    current += c;
    used += n;
  }
  return [...out, current].join("\r\n");
}

/**
 * Rappel hebdomadaire à importer dans l'agenda du téléphone. Heure locale sans fuseau (« 18:00 »
 * reste 18:00 partout), alarme à l'heure dite, texte neutre : aucune donnée de santé ni de séance.
 */
export function reminderIcs(a: {
  days: readonly Day[];
  /** `HH:MM` */
  time: string;
  /** Premier jour possible, `AAAA-MM-JJ`. */
  from: string;
  now: Date;
}): string {
  const days = DAYS.filter((d) => a.days.includes(d));
  if (days.length === 0) throw new Error("Choisis au moins un jour.");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time)) throw new Error("Choisis une heure.");
  // Le début doit être l'un des jours choisis, sinon l'agenda ajoute une date en trop.
  let start = a.from;
  while (!days.includes(dayOf(start))) start = addDays(start, 1);
  const stamp = a.now.toISOString().replace(/[-:]|\.\d+/g, "");
  const title = escapeIcs("Séance du jour");
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Sport Studio//Rappel//FR",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:${REMINDER_UID}`,
      `DTSTAMP:${stamp}`,
      `SEQUENCE:${Math.floor(a.now.getTime() / 60_000)}`,
      `DTSTART:${start.replaceAll("-", "")}T${a.time.replace(":", "")}00`,
      "DURATION:PT30M",
      `RRULE:FREQ=WEEKLY;WKST=MO;BYDAY=${days.map((d) => BYDAY[d]).join(",")}`,
      `SUMMARY:${title}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${title}`,
      "TRIGGER:PT0S",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
    ]
      .map(foldIcs)
      .join("\r\n") + "\r\n"
  );
}
