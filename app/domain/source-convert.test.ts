import { describe, expect, it } from "vitest";
import { htmlToText, parseSceneTimes, vttToMarkdown } from "./source-convert.ts";

describe("vttToMarkdown", () => {
  const vtt = `WEBVTT
Kind: captions
Language: fr

00:00:00.000 --> 00:00:02.000 align:start position:0%
Bonjour <00:00:01.000><c>à tous</c>

00:00:02.000 --> 00:00:04.000 align:start position:0%
Bonjour à tous
on commence

00:00:04.000 --> 00:00:06.000
on commence
les fentes

00:00:31.000 --> 00:00:33.000
puis les squats
`;
  const out = vttToMarkdown(vtt);

  it("commence par [00:00] et sépare à 30 s", () => {
    expect(out.startsWith("**[00:00]**")).toBe(true);
    expect(out).toContain("**[00:31]** puis les squats");
  });
  it("retire balises et répétitions", () => {
    expect(out).not.toMatch(/<|WEBVTT|-->/);
    expect(out.match(/Bonjour/g)).toHaveLength(1);
    expect(out.match(/on commence/g)).toHaveLength(1);
  });
  it("utilise h:mm:ss au-delà d'une heure", () => {
    expect(vttToMarkdown("WEBVTT\n\n01:02:03.000 --> 01:02:05.000\nSalut\n")).toBe(
      "**[1:02:03]** Salut",
    );
  });
});

describe("htmlToText", () => {
  const html = `<html><head><title>Titre page</title><script>var a=1;</script></head>
  <body><nav>MENU</nav><article><h1>Mon &eacute;tude</h1><h2>Fentes</h2>
  <p>Texte un</p><ul><li>un</li><li>deux</li></ul>
  <img src="/a.jpg"><img data-src="b.png"><img src="/a.jpg"><img src="data:image/png;base64,AAA"><img src="/l.svg">
  </article><footer>PIED</footer></body></html>`;
  const r = htmlToText(html, "https://x.fr/p/");

  it("retire nav, script, footer ; garde l'article", () => {
    expect(r.texte).not.toMatch(/MENU|var a|PIED/);
    expect(r.texte).toContain("## Fentes");
    expect(r.texte).toContain("- un\n- deux");
    expect(r.texte).toContain("Mon é");
  });
  it("titre : premier h1 sinon title sinon hôte", () => {
    expect(r.titre).toBe("Mon étude");
    expect(htmlToText("<title>T</title><p>x</p>", "https://x.fr/").titre).toBe("T");
    expect(htmlToText("<p>x</p>", "https://x.fr/").titre).toBe("x.fr");
  });
  it("images absolues, sans doublon, svg ni data-URI", () => {
    expect(r.images).toEqual(["https://x.fr/a.jpg", "https://x.fr/p/b.png"]);
  });
  it("préfère article à body, main à body", () => {
    expect(
      htmlToText("<body><p>hors</p><main><p>dedans</p></main></body>", "https://x.fr/").texte,
    ).toBe("dedans");
  });
});

describe("parseSceneTimes", () => {
  it("lit pts_time", () => {
    expect(parseSceneTimes("…pts_time:12.5 …\n…pts_time:75 …")).toEqual([12.5, 75]);
  });
});
