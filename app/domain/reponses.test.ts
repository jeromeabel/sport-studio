import { describe, expect, it } from "vitest";
import {
  BundleReponse,
  ReponseFrontmatter,
  reponseKey,
  reponseTo,
  unansweredLines,
  unansweredNotes,
} from "./reponses.ts";
import type { NoteRow } from "./notes.ts";

const row = (o: Partial<NoteRow> = {}): NoteRow => ({
  entryId: "e1",
  date: "2026-01-05",
  subject: "Séance A",
  text: "Genou raide",
  ...o,
});
const rep = (o: Partial<BundleReponse> = {}): BundleReponse => ({
  date: "2026-01-06",
  entry: "e1",
  note: "Genou raide",
  text: "Merci.",
  ...o,
});

describe("formats", () => {
  it("frontmatter strict", () => {
    const ok = { date: "2026-01-06", entry: "e1", note: "x" };
    expect(ReponseFrontmatter.safeParse(ok).success).toBe(true);
    expect(ReponseFrontmatter.safeParse({ ...ok, step: "s1" }).success).toBe(true);
    expect(ReponseFrontmatter.safeParse({ ...ok, extra: 1 }).success).toBe(false);
    expect(ReponseFrontmatter.safeParse({ ...ok, note: "  " }).success).toBe(false);
  });
  it("texte de 1 à 400 caractères", () => {
    expect(BundleReponse.safeParse(rep({ text: "a".repeat(400) })).success).toBe(true);
    expect(BundleReponse.safeParse(rep({ text: "a".repeat(401) })).success).toBe(false);
    expect(BundleReponse.safeParse(rep({ text: "" })).success).toBe(false);
  });
  it("clé : entrée, plus étape", () => {
    expect(reponseKey({ entry: "e1" })).toBe("e1");
    expect(reponseKey({ entry: "e1", step: "s1" })).toBe("e1#s1");
  });
});

describe("reponseTo", () => {
  it("exacte, d'étape, modifiée, aux espaces près", () => {
    expect(reponseTo(row(), [rep()])).toEqual({ reponse: rep(), stale: false });
    expect(reponseTo(row({ step: "s1" }), [rep()])).toBeNull();
    const step = rep({ step: "s1" });
    expect(reponseTo(row({ step: "s1" }), [rep(), step])?.reponse).toBe(step);
    expect(reponseTo(row({ text: "Genou très raide" }), [rep()])?.stale).toBe(true);
    expect(reponseTo(row({ text: "Genou \n  raide " }), [rep()])?.stale).toBe(false);
  });
});

describe("unansweredNotes", () => {
  it("garde les notes sans réponse ou modifiées", () => {
    const rows = [row(), row({ entryId: "e2" }), row({ entryId: "e3", text: "autre" })];
    const reps = [rep(), rep({ entry: "e3" })];
    expect(unansweredNotes(rows, reps).map((r) => r.entryId)).toEqual(["e2", "e3"]);
  });
  it("une note effacée n'est plus une ligne : rien à répondre", () => {
    expect(unansweredNotes([], [rep()])).toEqual([]);
  });
});

describe("unansweredLines", () => {
  it("absente s'il n'y en a pas", () => {
    expect(unansweredLines([])).toEqual([]);
  });
  it("une ligne par note, 20 au plus puis le reste", () => {
    const rows = Array.from({ length: 22 }, (_, i) => row({ entryId: `e${i}` }));
    const lines = unansweredLines(rows);
    expect(lines).toContain("## Notes sans réponse");
    expect(lines.filter((l) => l.startsWith("- e") && l.includes(" · "))).toHaveLength(20);
    expect(lines).toContain("- et 2 plus anciennes");
    expect(unansweredLines([row({ step: "s1" })])).toContain(
      "- e1 · s1 · 2026-01-05 · Séance A · Genou raide",
    );
  });
});
