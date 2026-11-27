import { describe, expect, it } from "vitest";
import { checkSavoirNote } from "./savoir";

const note = (fm: string) => `---\n${fm}\n---\nCorps.\n`;
const ok =
  "origine: web\nsource: https://exemple.org/a\ndate: 2026-11-01\nconfiance: moyenne\nconcerne: [renfo]";

describe("checkSavoirNote", () => {
  it("note valide → []", () => expect(checkSavoirNote("s.md", note(ok))).toEqual([]));
  it("source vide → erreur", () => {
    const fm = ok.replace("source: https://exemple.org/a", 'source: ""');
    expect(checkSavoirNote("s.md", note(fm))).not.toEqual([]);
  });
  it("origine inconnue → erreur", () => {
    expect(checkSavoirNote("s.md", note(ok.replace("web", "ami"))).join()).toContain("origine");
  });
  it("clé inconnue → erreur", () => {
    expect(checkSavoirNote("s.md", note(`${ok}\nextra: 1`))).not.toEqual([]);
  });
  it("YAML absent → erreur préfixée", () => {
    expect(checkSavoirNote("s.md", "rien")[0]).toMatch(/^s\.md : /);
  });
});
