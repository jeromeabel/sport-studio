import { describe, expect, it } from "vitest";
import {
  BundleReponse,
  ReponseFrontmatter,
  reponseKey,
  reponseSeenId,
  unreadReponses,
  unreadText,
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

describe("réponses non lues", () => {
  it("identifiant : clé, date et texte", () => {
    const a = reponseSeenId(rep());
    expect(reponseSeenId(rep())).toBe(a);
    expect(reponseSeenId(rep({ date: "2026-01-07" }))).not.toBe(a);
    expect(reponseSeenId(rep({ text: "Autre." }))).not.toBe(a);
    expect(reponseSeenId(rep({ step: "s1" }))).not.toBe(a);
  });
  it("non lue tant que pas vue, lue après", () => {
    const r = rep();
    expect(unreadReponses([row()], [r], new Set())).toEqual([r]);
    expect(unreadReponses([row()], [r], new Set([reponseSeenId(r)]))).toEqual([]);
  });
  it("refaite : redevient non lue", () => {
    const seen = new Set([reponseSeenId(rep())]);
    const again = rep({ text: "Plus précis." });
    expect(unreadReponses([row()], [again], seen)).toEqual([again]);
  });
  it("note effacée : rien", () => {
    expect(unreadReponses([], [rep()], new Set())).toEqual([]);
  });
  it("note modifiée : encore comptée", () => {
    expect(unreadReponses([row({ text: "Genou mieux" })], [rep()], new Set())).toHaveLength(1);
  });
  it("note d'étape", () => {
    const r = rep({ step: "s1" });
    expect(unreadReponses([row()], [r], new Set())).toEqual([]);
    expect(unreadReponses([row({ step: "s1" })], [r], new Set())).toEqual([r]);
  });
  it("sans réponses", () => {
    expect(unreadReponses([row()], [], new Set())).toEqual([]);
  });
});

describe("texte du lien", () => {
  it("singulier, pluriel, rien", () => {
    expect(unreadText(0)).toBeNull();
    expect(unreadText(1)).toBe("1 réponse du coach");
    expect(unreadText(2)).toBe("2 réponses du coach");
  });
});
