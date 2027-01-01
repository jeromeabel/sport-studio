import { describe, expect, it } from "vitest";
import { SAVOIR_WHITELIST, isWhitelistedUrl, whitelistKindOf } from "./savoir-sources.ts";

describe("isWhitelistedUrl", () => {
  it.each([
    ["https://www.has-sante.fr/jcms/x", true],
    ["https://has-sante.fr", true],
    ["https://WWW.HAS-SANTE.FR/x", true],
    ["https://bjsm.bmj.com/content/1", true],
    ["https://www.bmj.com/x", false],
    ["https://has-sante.fr.evil.com/x", false],
    ["https://faux-has-sante.fr/x", false],
    ["http://www.has-sante.fr/x", false],
    ["pas une url", false],
    ["", false],
    ["https://example.org/a", false],
    ["https://www.mangerbouger.fr/x", true],
    ["https://www.efsa.europa.eu/en/topics/topic/caffeine", true],
    ["https://www.sante.fr/x", true],
    ["https://www.anses.fr/fr/x", true],
    ["https://europa.eu/x", false],
    ["https://ec.europa.eu/x", false],
    ["https://masante.fr/x", false],
  ])("%s → %s", (url, expected) => expect(isWhitelistedUrl(url)).toBe(expected));
});

describe("whitelistKindOf", () => {
  it.each([
    ["https://www.nsca.com/education/articles/x", "societe-savante"],
    ["https://pubmed.ncbi.nlm.nih.gov/12345/", "etude"],
    ["https://gmb.io/x", "communaute"],
    ["https://www.reddit.com/r/bodyweightfitness/wiki/x", "communaute"],
    ["https://www.reddit.com/r/autre/x", null],
    ["https://www.reddit.com/r/bodyweightfitnessfake/x", null],
    ["https://www.has-sante.fr/x", "sante-publique"],
    ["http://gmb.io/x", null],
    ["https://www.efsa.europa.eu/x", "sante-publique"],
  ])("%s → %s", (url, kind) => expect(whitelistKindOf(url)).toBe(kind));
});

describe("SAVOIR_WHITELIST", () => {
  const domains = SAVOIR_WHITELIST.map((e) => e.domain);
  it("domaines uniques, en minuscules, sans www ni schéma", () => {
    expect(new Set(domains).size).toBe(domains.length);
    for (const d of domains) {
      expect(d).toBe(d.toLowerCase());
      expect(d).not.toMatch(/^www\.|:\/\/|\//);
    }
  });
  it("ensemble exact des 21 entrées", () => {
    expect([...domains].sort()).toEqual(
      [
        "has-sante.fr",
        "inserm.fr",
        "ameli.fr",
        "santepubliquefrance.fr",
        "who.int",
        "nhs.uk",
        "acsm.org",
        "sfphysio.fr",
        "ordremk.fr",
        "cochrane.org",
        "cochranelibrary.com",
        "bjsm.bmj.com",
        "jospt.org",
        "nsca.com",
        "pubmed.ncbi.nlm.nih.gov",
        "gmb.io",
        "reddit.com",
        "mangerbouger.fr",
        "anses.fr",
        "efsa.europa.eu",
        "sante.fr",
      ].sort(),
    );
  });
});
