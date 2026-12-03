import { describe, expect, it } from "vitest";
import {
  detectGenre,
  parseSourceMd,
  renderSourceMd,
  slugId,
  sourceKey,
  type SourceFrontmatter,
} from "./source";

describe("detectGenre", () => {
  it("reconnaît vidéo, pdf, page et image", () => {
    expect(detectGenre("https://www.youtube.com/watch?v=abcDEFghi12")).toBe("video");
    expect(detectGenre("https://youtu.be/abcDEFghi12")).toBe("video");
    expect(detectGenre("https://exemple.ch/x/document.pdf")).toBe("pdf");
    expect(detectGenre("https://x.ch/a.pdf?dl=1")).toBe("pdf");
    expect(detectGenre("/a/b.PDF")).toBe("pdf");
    expect(detectGenre("https://exemple.fr/exercices/")).toBe("page");
    expect(detectGenre("/a/b.avif")).toBe("image");
  });
  it("reconnaît les URL YouTube /embed/ et /live/, et d'autres sites vidéo", () => {
    expect(detectGenre("https://www.youtube.com/embed/abcDEFghi12")).toBe("video");
    expect(detectGenre("https://www.youtube.com/live/abcDEFghi12?si=x")).toBe("video");
    expect(detectGenre("https://vimeo.com/123456")).toBe("video");
    expect(detectGenre("https://www.dailymotion.com/video/x8abc")).toBe("video");
  });
  it("refuse un genre inconnu", () => {
    expect(() => detectGenre("/a/b.txt")).toThrow(/genre inconnu/);
  });
});

describe("sourceKey", () => {
  it("donne la même clé à une vidéo sous deux URL", () => {
    expect(sourceKey("https://youtu.be/abcDEFghi12")).toBe("youtube:abcDEFghi12");
    expect(sourceKey("https://www.youtube.com/watch?v=abcDEFghi12&t=30s")).toBe(
      "youtube:abcDEFghi12",
    );
    expect(sourceKey("https://www.youtube.com/shorts/abcDEFghi12")).toBe("youtube:abcDEFghi12");
    expect(sourceKey("https://www.youtube.com/embed/abcDEFghi12")).toBe("youtube:abcDEFghi12");
    expect(sourceKey("https://youtube.com/live/abcDEFghi12")).toBe("youtube:abcDEFghi12");
  });
  it("normalise une URL de page", () => {
    expect(sourceKey("https://Exemple.FR/a/?utm_source=x#top")).toBe("https://exemple.fr/a/");
    expect(sourceKey("https://x.fr/a?id=2&utm_medium=y")).toBe("https://x.fr/a?id=2");
  });
  it("utilise l'empreinte d'un fichier local", () => {
    expect(sourceKey("/a/b.png", "ab".repeat(32))).toBe(`sha256:${"ab".repeat(32)}`);
    expect(() => sourceKey("/a/b.png")).toThrow(/empreinte/);
  });
});

describe("slugId", () => {
  it("fait un slug ASCII", () => {
    expect(slugId("téléchargement", new Set())).toBe("telechargement");
    expect(slugId("Capture d’écran du 2026-11-30 23-50-55", new Set())).toBe(
      "capture-d-ecran-du-2026-11-30-23-50-55",
    );
    expect(slugId("!!!", new Set())).toBe("source");
    expect(slugId("Gainage du cœur", new Set())).toBe("gainage-du-coeur");
    expect(slugId("Æsthète Straße", new Set())).toBe("aesthete-strasse");
  });
  it("suffixe si pris", () => {
    expect(slugId("Étirements", new Set(["etirements"]))).toBe("etirements-2");
    expect(slugId("Étirements", new Set(["etirements", "etirements-2"]))).toBe("etirements-3");
  });
  it("coupe à 48 caractères sur un tiret", () => {
    const id = slugId("un deux trois quatre cinq six sept huit neuf dix onze douze", new Set());
    expect(id.length).toBeLessThanOrEqual(48);
    expect(id).toBe("un-deux-trois-quatre-cinq-six-sept-huit-neuf-dix");
  });
  it("garde 48 caractères avec le suffixe", () => {
    const base = "un-deux-trois-quatre-cinq-six-sept-huit-neuf-dix";
    const id = slugId("un deux trois quatre cinq six sept huit neuf dix", new Set([base]));
    expect(id.length).toBeLessThanOrEqual(48);
    expect(id).toBe("un-deux-trois-quatre-cinq-six-sept-huit-neuf-2");
  });
});

describe("source.md", () => {
  const complet: SourceFrontmatter = {
    id: "etirements",
    genre: "video",
    titre: "Étirements: le « bon » geste",
    url: "https://youtu.be/abcDEFghi12",
    cle: "youtube:abcDEFghi12",
    sous_titres: "fr",
    chaine: "Une chaîne",
    duree_s: 754,
    ajoutee: "2026-12-03",
    etat: "brute",
  };
  const minimal: SourceFrontmatter = {
    id: "b",
    genre: "image",
    titre: "b",
    origine_fichier: "b.png",
    empreinte: "ab".repeat(32),
    cle: `sha256:${"ab".repeat(32)}`,
    ajoutee: "2026-12-03",
    etat: "triee",
  };
  it("fait l'aller-retour, date en chaîne, optionnels absents", () => {
    expect(parseSourceMd(renderSourceMd(complet))).toEqual(complet);
    const back = parseSourceMd(renderSourceMd(minimal));
    expect(back).toEqual(minimal);
    expect(Object.keys(back)).not.toContain("url");
    expect(typeof back.ajoutee).toBe("string");
  });
  it("refuse une clé inconnue ou un champ invalide", () => {
    expect(() =>
      parseSourceMd(renderSourceMd(complet).replace("etat:", "bidule: 1\netat:")),
    ).toThrow();
    expect(() => parseSourceMd(renderSourceMd(complet).replace("brute", "autre"))).toThrow();
  });
  it("refuse une clé sans préfixe connu", () => {
    expect(() => parseSourceMd(renderSourceMd({ ...complet, cle: "abcDEFghi12" }))).toThrow(/cle/);
    expect(() => parseSourceMd(renderSourceMd({ ...minimal, cle: "sha256:zz" }))).toThrow(/cle/);
    expect(parseSourceMd(renderSourceMd({ ...complet, cle: "https://x.fr/a" })).cle).toBe(
      "https://x.fr/a",
    );
  });
});
