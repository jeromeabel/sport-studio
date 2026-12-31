import { describe, expect, it } from "vitest";

// Un signe, un sens : › = nouvelle page, ˅/˄ = dépliage, rien = feuille (DESIGN.md, « Règles de navigation »).
const files = import.meta.glob<string>(["./**/*.vue", "!./studio/**", "!./print/**"], {
  query: "?raw",
  import: "default",
  eager: true,
});

/** Défilement (suivant, mois suivant) : une flèche de défilement, pas une page. */
const PAGERS = ["PlayerNav.vue", "ChronoMeasure.vue", "MonthGrid.vue", "ExerciseGuide.vue"];

type Open = { tag: string; attrs: string };
type Hit = { sign: string; line: number; parent: Open | undefined };
const INTERACTIVE = new Set([
  "RouterLink",
  "router-link",
  "a",
  "button",
  "Button",
  "summary",
  "component",
]);
/** Élément interactif le plus proche qui englobe le signe. */
const nearest = (stack: Open[]) =>
  [...stack].reverse().find((o) => INTERACTIVE.has(o.tag) || /aria-expanded/.test(o.attrs));

const SIGNS = ["ChevronRight", "ChevronDown", "ChevronUp", "ArrowRight"];
const VOID = new Set(["br", "img", "input", "hr", "meta", "link"]);

function scan(src: string): Hit[] {
  const start = src.indexOf("<template");
  const body = start < 0 ? "" : src.slice(start);
  const offset = start < 0 ? 0 : src.slice(0, start).split("\n").length - 1;
  const hits: Hit[] = [];
  const stack: Open[] = [];
  const re = /<(\/?)([A-Za-z][\w.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    const [full, close, tag, attrs] = m;
    if (close) {
      const i = stack.map((s) => s.tag).lastIndexOf(tag);
      if (i >= 0) stack.length = i;
      continue;
    }
    const selfClosing = attrs.trimEnd().endsWith("/");
    if (SIGNS.includes(tag)) {
      const line = offset + body.slice(0, m.index).split("\n").length;
      hits.push({ sign: tag, line, parent: nearest(stack) });
    }
    if (!selfClosing && !VOID.has(tag)) stack.push({ tag, attrs });
    void full;
  }
  return hits;
}

const isLink = (p: Open | undefined) =>
  !!p &&
  (p.tag === "RouterLink" || p.tag === "router-link" || /RouterLink|(^|\s):?to=/.test(p.attrs));
const isFold = (p: Open | undefined) =>
  !!p && (p.tag === "summary" || /aria-expanded/.test(p.attrs));

describe("signes de navigation", () => {
  const problems: string[] = [];
  for (const [path, src] of Object.entries(files)) {
    const name = path.split("/").pop()!;
    // ArrowRight peut aussi être passé en donnée (script) : interdit dans tout le fichier.
    if (/\bArrowRight\b/.test(src))
      problems.push(`${path.replace("./", "app/web/")} : flèche → interdite (utiliser ›)`);
    for (const h of scan(src)) {
      const where = `${path.replace("./", "app/web/")}:${h.line}`;
      if (h.sign === "ChevronRight" && !isLink(h.parent) && !PAGERS.includes(name))
        problems.push(`${where} : › hors d'un lien de page`);
      else if ((h.sign === "ChevronDown" || h.sign === "ChevronUp") && !isFold(h.parent))
        problems.push(`${where} : ˅ hors d'un dépliage`);
    }
  }
  it("chaque signe garde son sens", () => {
    expect(problems).toEqual([]);
  });
});
