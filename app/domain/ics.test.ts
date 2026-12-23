import { describe, expect, test } from "vitest";
import { escapeIcs, foldIcs, reminderIcs } from "./ics";

const now = new Date("2026-11-10T08:05:09.123Z"); // mardi
const make = (o: Partial<Parameters<typeof reminderIcs>[0]> = {}) =>
  reminderIcs({ days: ["ven", "lun"], time: "18:30", from: "2026-11-10", now, ...o });

describe("reminderIcs", () => {
  test("répété aux jours choisis, dès le premier qui vient, heure locale sans fuseau", () => {
    const lines = make().split("\r\n");
    expect(lines).toContain("RRULE:FREQ=WEEKLY;WKST=MO;BYDAY=MO,FR");
    expect(lines).toContain("DTSTART:20261113T183000");
    expect(lines).toContain("DTSTAMP:20261110T080509Z");
    expect(make()).not.toContain("TZID");
  });
  test("aujourd'hui choisi : commence aujourd'hui ; passage de mois", () => {
    expect(make({ days: ["mar"] })).toContain("DTSTART:20261110T183000");
    expect(make({ days: ["mar"], from: "2026-11-25" })).toContain("DTSTART:20261201T");
  });
  test("alarme à l'heure, texte neutre, identifiant stable", () => {
    const ics = make();
    expect(ics).toContain("BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Séance du jour");
    expect(ics).toContain("TRIGGER:PT0S");
    const uid = (s: string) => /UID:(.+)\r/.exec(s)![1];
    expect(uid(make({ days: ["dim"], time: "07:00" }))).toBe(uid(ics));
  });
  test("CRLF partout, ligne finale comprise", () => {
    expect(make().replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
    expect(make().endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  test("sans jour ou heure vide : refusé", () => {
    expect(() => make({ days: [] })).toThrow("jour");
    expect(() => make({ time: "" })).toThrow("heure");
    expect(() => make({ time: "25:00" })).toThrow("heure");
  });
});

test("escapeIcs : virgule, point-virgule, barre et retour à la ligne", () => {
  expect(escapeIcs("a, b; c\\d\ne")).toBe("a\\, b\\; c\\\\d\\ne");
});

test("foldIcs : 75 octets au plus par ligne, accents entiers, rien de perdu", () => {
  const line = `SUMMARY:${"é".repeat(120)}`;
  const parts = foldIcs(line).split("\r\n");
  expect(parts.length).toBeGreaterThan(1);
  for (const p of parts) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
  expect(parts.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe(line);
  expect(foldIcs("court")).toBe("court");
});
