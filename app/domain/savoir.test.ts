import { describe, expect, it } from "vitest";
import { checkSavoirNote, extractUrls } from "./savoir.ts";

const URL_A = "https://www.has-sante.fr/a";
const fmOf = (o: { origine?: string; source?: string } = {}) =>
  `origine: ${o.origine ?? "web"}\nsource: ${o.source ?? URL_A}\ndate: 2026-11-01\nconfiance: moyenne\nconcerne: [renfo]`;
const SOURCES = `## Sources\n\n1. Titre — HAS — ${URL_A} — consulté le 2026-11-01\n`;
const BODY = `- Règle. [1]\n\n${SOURCES}`;
const note = (fm: string, body = BODY) => `---\n${fm}\n---\n${body}`;
const ok = fmOf();

describe("checkSavoirNote", () => {
  it("note valide → []", () => expect(checkSavoirNote("s.md", note(ok))).toEqual([]));
  it("source vide → erreur", () => {
    expect(checkSavoirNote("s.md", note(fmOf({ source: '""' })))).not.toEqual([]);
  });
  it("origine inconnue → erreur", () => {
    expect(checkSavoirNote("s.md", note(fmOf({ origine: "ami" }))).join()).toContain("origine");
  });
  it("clé inconnue → erreur", () => {
    expect(checkSavoirNote("s.md", note(`${ok}\nextra: 1`))).not.toEqual([]);
  });
  it("YAML absent → erreur préfixée", () => {
    expect(checkSavoirNote("s.md", "rien")[0]).toMatch(/^s\.md : /);
  });
});

describe("checkSavoirNote — notes web", () => {
  const errs = (fm: string, body?: string) => checkSavoirNote("s.md", note(fm, body));

  it("source hors liste → erreur source / liste blanche", () => {
    const e = errs(fmOf({ source: "https://example.org/a" }));
    expect(e.some((m) => m.includes("source") && m.includes("liste blanche"))).toBe(true);
  });
  it("sans ## Sources → erreur", () => {
    const e = errs(ok, "- Règle.\n");
    expect(e).toHaveLength(1);
    expect(e[0]).toContain("## Sources");
  });
  it("## Sources sans URL → erreur aucune URL", () => {
    expect(errs(ok, "- Règle. [1]\n\n## Sources\n\n1. Titre sans lien\n").join()).toContain(
      "aucune URL",
    );
  });
  it("URL de ## Sources hors liste → une erreur par URL", () => {
    const body = `${BODY}2. Autre — https://example.org/x\n3. Encore — https://bad.net/y\n`;
    const e = errs(ok, body);
    expect(e.filter((m) => m.includes("https://example.org/x"))).toHaveLength(1);
    expect(e.filter((m) => m.includes("https://bad.net/y"))).toHaveLength(1);
  });
  it("source absente de ## Sources → erreur", () => {
    const e = errs(fmOf({ source: "https://www.has-sante.fr/autre" }));
    expect(e).toHaveLength(1);
    expect(e[0]).toContain("source");
    expect(e[0]).toContain("## Sources");
  });
  it("renvoi [2] sans entrée → erreur", () => {
    const e = errs(ok, `- Règle. [1]\n- Autre. [2]\n\n${SOURCES}`);
    expect(e).toHaveLength(1);
    expect(e[0]).toContain("[2]");
  });
  it("lien [1](url) et [note] ne sont pas des renvois", () => {
    const body = `- Voir [1](${URL_A}) et [note].\n- [3](https://www.has-sante.fr/b)\n\n${SOURCES}`;
    expect(errs(ok, body)).toEqual([]);
  });
  it("URL suivie de ponctuation reconnue comme source", () => {
    const body = `- Règle. [1]\n\n## Sources\n\n1. Titre (${URL_A}).\n`;
    expect(errs(ok, body)).toEqual([]);
  });
  it("titre ## Sources avec espaces de fin toléré", () => {
    expect(errs(ok, BODY.replace("## Sources", "## Sources  "))).toEqual([]);
  });
  it("URL hors liste dans le corps → erreur", () => {
    const e = errs(ok, `- Règle (https://evil.com/x). [1]\n\n${SOURCES}`);
    expect(e).toHaveLength(1);
    expect(e[0]).toContain("https://evil.com/x");
  });
  it("second ## Sources : ses URL sont vérifiées", () => {
    const e = errs(ok, `${BODY}\n## Autre\n\n## Sources\n\n1. x https://evil.com/y\n`);
    expect(e.some((m) => m.includes("https://evil.com/y"))).toBe(true);
  });
  it("source et URL de ## Sources comparées normalisées (slash final, casse de l'hôte)", () => {
    expect(errs(fmOf({ source: "https://WWW.has-sante.fr/a/" }))).toEqual([]);
  });
  it("URL en gras ou en code reconnue comme source", () => {
    const body = (u: string) => `- Règle. [1]\n\n## Sources\n\n1. Titre — ${u}\n`;
    expect(errs(ok, body(`**${URL_A}**`))).toEqual([]);
    expect(errs(ok, body(`\`${URL_A}\``))).toEqual([]);
  });
  it("## Sources dans un bloc de code ignoré", () => {
    expect(errs(ok, `\`\`\`\n## Sources\n\`\`\`\n- Règle. [1]\n\n${SOURCES}`)).toEqual([]);
  });
  it("titre # après la section la termine : ses renvois sont vérifiés", () => {
    const e = errs(ok, `${BODY}\n# Annexe\n\n- Autre. [2]\n`);
    expect(e).toHaveLength(1);
    expect(e[0]).toContain("[2]");
  });
  it("## sources en minuscules accepté", () => {
    expect(errs(ok, BODY.replace("## Sources", "## sources"))).toEqual([]);
  });
  it("entrée numérotée sans URL → erreur", () => {
    const e = errs(ok, `- Règle. [1]\n- Autre. [2]\n\n${SOURCES}2. Titre sans lien\n`);
    expect(e).toHaveLength(1);
    expect(e[0]).toContain("entrée 2");
    expect(e[0]).toContain("sans URL");
  });
  it("origine vault sans ## Sources → []", () => {
    expect(errs(fmOf({ origine: "vault", source: '"[[Note du vault]]"' }), "Corps.\n")).toEqual([]);
  });
  it("toutes les erreurs sont préfixées", () => {
    const e = errs(
      fmOf({ source: "https://example.org/a" }),
      "- Règle. [4]\n\n## Sources\n\n1. x https://bad.net/\n",
    );
    expect(e.length).toBeGreaterThan(2);
    for (const m of e) expect(m).toMatch(/^s\.md : /);
  });
});

describe("extractUrls", () => {
  it("parenthèses équilibrées gardées, marques finales retirées", () => {
    expect(
      extractUrls("(https://a.org/Foo_(bar)) et https://b.org/y! puis **https://c.org/z**"),
    ).toEqual(["https://a.org/Foo_(bar)", "https://b.org/y", "https://c.org/z"]);
  });
  it("liens Markdown et URL nues, ponctuation finale retirée", () => {
    expect(extractUrls("voir [t](https://a.org/x), et https://b.org/y.")).toEqual([
      "https://a.org/x",
      "https://b.org/y",
    ]);
  });
});

describe("checkSavoirNote — source communautaire", () => {
  const GMB = "https://gmb.io/x";
  const body = `- Règle. [1]\n\n## Sources\n\n1. Titre — GMB — ${GMB} — consulté le 2026-11-01\n`;
  const fm = (confiance: string) =>
    `origine: web\nsource: ${GMB}\ndate: 2026-11-01\nconfiance: ${confiance}\nconcerne: [renfo]`;
  it("confiance moyenne → erreur", () => {
    expect(checkSavoirNote("data/savoir/sport/s.md", note(fm("moyenne"), body))).toEqual([
      `data/savoir/sport/s.md : source communautaire : confiance « basse » attendue (${GMB})`,
    ]);
  });
  it("URL communautaire seulement dans ## Sources, confiance moyenne → erreur", () => {
    const b = `- R. [1] [2]\n\n## Sources\n\n1. A — ${URL_A}\n2. B — ${GMB}\n`;
    const f = `origine: web\nsource: ${URL_A}\ndate: 2026-11-01\nconfiance: moyenne\nconcerne: [renfo]`;
    expect(checkSavoirNote("data/savoir/sport/s.md", note(f, b))).toEqual([
      `data/savoir/sport/s.md : source communautaire : confiance « basse » attendue (${GMB})`,
    ]);
  });
  it("confiance basse → []", () => {
    expect(checkSavoirNote("data/savoir/sport/s.md", note(fm("basse"), body))).toEqual([]);
  });
  it("sous medical → refusée", () => {
    const e = checkSavoirNote("data/savoir/medical/s.md", note(fm("basse"), body));
    expect(e).toEqual([
      `data/savoir/medical/s.md : savoir médical : source communautaire refusée (${GMB})`,
    ]);
  });
  it("sous medical, une URL communautaire parmi d'autres → refusée", () => {
    const b = `- R. [1]\n\n## Sources\n\n1. A — ${URL_A}\n2. B — ${GMB}\n`;
    const f = `origine: web\nsource: ${URL_A}\ndate: 2026-11-01\nconfiance: moyenne\nconcerne: [renfo]`;
    const e = checkSavoirNote("data/savoir/medical/s.md", note(f, b));
    expect(e.join()).toContain("savoir médical : source communautaire refusée (https://gmb.io/x)");
  });
});

describe("checkSavoirNote — résumés PubMed", () => {
  const PM = "https://pubmed.ncbi.nlm.nih.gov/12345/";
  const NHS = "https://www.nhs.uk/conditions/x/";
  const MED = "data/savoir/medical/x.md";
  const NUT = "data/savoir/nutrition/x.md";
  const fm = (source: string, confiance: string) =>
    `origine: web\nsource: ${source}\ndate: 2026-12-01\nconfiance: ${confiance}\nconcerne: [renfo]`;
  const body = (lines: string, pm = `${PM} — résumé seulement`) =>
    `${lines}\n\n## Sources\n\n1. Page — NHS — ${NHS}\n2. Étude — ${pm}\n`;
  const errs = (path: string, f: string, b: string) => checkSavoirNote(path, note(f, b));
  const SEUL = `${MED} : savoir médical : règle appuyée sur un résumé seul (renvoi [2])`;

  it("entrée PubMed sans la mention → erreur, avec ou sans / final", () => {
    const e = [`${NUT} : ## Sources : entrée 2 PubMed sans « résumé seulement »`];
    expect(errs(NUT, fm(NHS, "haute"), body("- R. [1][2]", PM))).toEqual(e);
    expect(errs(NUT, fm(NHS, "haute"), body("- R. [1][2]", PM.slice(0, -1)))).toEqual(e);
  });
  it("mention en majuscule ou sur la ligne de suite acceptée", () => {
    expect(errs(NUT, fm(NHS, "haute"), body("- R. [1][2]", `${PM} — Résumé seulement`))).toEqual(
      [],
    );
    expect(
      errs(NUT, fm(NHS, "haute"), body("- R. [1][2]", `${PM}\n   — résumé seulement`)),
    ).toEqual([]);
  });
  it("source principale PubMed : jamais haute", () => {
    expect(errs(NUT, fm(PM, "haute"), body("- R. [2]"))).toEqual([
      `${NUT} : source PubMed : confiance « moyenne » ou « basse » attendue`,
    ]);
    expect(errs(NUT, fm(PM, "moyenne"), body("- R. [2]"))).toEqual([]);
  });
  it("medical : un résumé seul sur sa ligne → erreur, même organisme cité ailleurs", () => {
    expect(errs(MED, fm(NHS, "haute"), body("- R. [2]"))).toEqual([SEUL]);
    expect(errs(MED, fm(NHS, "haute"), body("- A. [1]\n- R. [2]"))).toEqual([SEUL]);
    expect(
      errs(MED, fm(NHS, "haute"), body("- R. [2]", `${PM.slice(0, -1)} — résumé seulement`)),
    ).toEqual([SEUL]);
  });
  it("medical : organisme sur la même ligne → []", () => {
    expect(errs(MED, fm(NHS, "haute"), body("- R. [1][2]"))).toEqual([]);
  });
  it("medical : une entrée à deux adresses (organisme et PubMed) reste un résumé", () => {
    const double = `${NHS} — ${PM} — résumé seulement`;
    expect(errs(MED, fm(NHS, "haute"), body("- R. [2]", double))).toEqual([SEUL]);
    expect(errs(MED, fm(NHS, "haute"), body("- R. [1][2]", double))).toEqual([]);
  });
  it("nutrition : un résumé seul est permis", () => {
    expect(errs(NUT, fm(NHS, "haute"), body("- R. [2]"))).toEqual([]);
  });
});
