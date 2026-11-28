import { describe, expect, it } from "vitest";
import { applyConseils } from "./apply-conseils.ts";
import type { Conseil } from "./conseil.ts";
import { ConseilProposition } from "./proposition.ts";
import type { Studio } from "./studio.ts";

const conseil = (o: Partial<Conseil> = {}): Conseil => ({
  slug: "vieux",
  text: "Ancien conseil",
  source: "coach",
  anchor: { exercice: "planche" },
  date: "2026-11-01",
  active: true,
  notes: "Raisonnement d'origine.\n",
  ...o,
});

const studio = (conseils: Conseil[] = [], status?: "paused" | "caution"): Studio =>
  ({
    exercises: [{ slug: "planche" }, { slug: "pompe" }],
    seances: [
      {
        slug: "renfo",
        title: "R",
        notes: "",
        phases: [
          {
            title: "C",
            steps: [
              { id: "a1", slug: "planche", label: "A" },
              { id: "b2", slug: "pompe", label: "B", ...(status && { status }) },
            ],
          },
        ],
      },
    ],
    programmes: [],
    conseils,
  }) as unknown as Studio;

const add = (o: Record<string, unknown> = {}) => ({
  id: "c1",
  anchor: { exercice: "planche" },
  text: "Souffler en montant",
  why: "Première semaine.",
  refs: ["data/savoir/sport/gainage.md"],
  decision: "accepted",
  ...o,
});
const deact = (o: Record<string, unknown> = {}) => ({
  id: "c2",
  action: "deactivate",
  target: "vieux",
  why: "Acquis.",
  decision: "accepted",
  ...o,
});
const prop = (items: unknown[]) =>
  ConseilProposition.parse({
    kind: "conseil",
    date: "2026-12-07",
    status: "open",
    summary: "s",
    items,
  });
const TODAY = "2026-12-09";

describe("applyConseils", () => {
  it("diskSlugs : un slug présent sur disque (note illisible) n'est pas réutilisé", () => {
    const r = applyConseils(prop([add()]), studio(), TODAY, ["planche-1"]);
    expect(r.writes.map((w) => w.slug)).toEqual(["planche-2"]);
  });

  it("add accepté → une écriture source coach, date du jour, ref, corps = why", () => {
    const r = applyConseils(prop([add()]), studio(), TODAY);
    expect(r.writes).toEqual([
      {
        slug: "planche-1",
        frontmatter: {
          text: "Souffler en montant",
          source: "coach",
          anchor: { exercice: "planche" },
          date: TODAY,
          ref: "data/savoir/sport/gainage.md",
          active: true,
        },
        notes: "Première semaine.\n",
      },
    ]);
    expect(r.proposition.status).toBe("done");
    expect(r.proposition.items[0]).toMatchObject({ outcome: "applied" });
  });

  it("add sans refs : pas de ref ; ancre séance → slug de la séance", () => {
    const r = applyConseils(
      prop([add({ refs: [], anchor: { seance: "renfo" } })]),
      studio(),
      TODAY,
    );
    expect(r.writes[0].slug).toBe("renfo-1");
    expect("ref" in r.writes[0].frontmatter).toBe(false);
  });

  it("modified → text = final", () => {
    const r = applyConseils(
      prop([add({ decision: "modified", final: "Texte revu" })]),
      studio(),
      TODAY,
    );
    expect(r.writes[0].frontmatter.text).toBe("Texte revu");
  });

  it("refused → rien écrit, pas d'outcome", () => {
    const r = applyConseils(
      prop([add({ decision: "refused" }), deact({ decision: "refused" })]),
      studio([conseil()]),
      TODAY,
    );
    expect(r.writes).toEqual([]);
    expect(r.proposition.items.every((it) => it.outcome === undefined)).toBe(true);
    expect(r.proposition.status).toBe("done");
  });

  it("slug libre : planche-1 existe → planche-2, puis planche-3 dans le même apply", () => {
    const r = applyConseils(
      prop([add(), add({ id: "c3", text: "Autre" })]),
      studio([conseil({ slug: "planche-1" })]),
      TODAY,
    );
    expect(r.writes.map((w) => w.slug)).toEqual(["planche-2", "planche-3"]);
  });

  it("deactivate accepté → même note, active: false, corps intact", () => {
    const r = applyConseils(prop([deact()]), studio([conseil()]), TODAY);
    expect(r.writes).toEqual([
      {
        slug: "vieux",
        frontmatter: {
          text: "Ancien conseil",
          source: "coach",
          anchor: { exercice: "planche" },
          date: "2026-11-01",
          active: false,
        },
        notes: "Raisonnement d'origine.\n",
      },
    ]);
    expect(r.proposition.items[0]).toMatchObject({ outcome: "applied" });
  });

  it("deactivate : cible disparue → blocked, les autres appliqués", () => {
    const r = applyConseils(prop([add(), deact()]), studio(), TODAY);
    expect(r.writes.map((w) => w.slug)).toEqual(["planche-1"]);
    expect(r.proposition.items.map((it) => [it.id, it.outcome, it.outcomeNote])).toEqual([
      ["c1", "applied", undefined],
      ["c2", "blocked", "conseil introuvable"],
    ]);
  });

  it("deactivate : déjà inactif / non coach → blocked", () => {
    const off = applyConseils(prop([deact()]), studio([conseil({ active: false })]), TODAY);
    expect(off.proposition.items[0]).toMatchObject({
      outcome: "blocked",
      outcomeNote: "déjà inactif",
    });
    const moi = applyConseils(prop([deact()]), studio([conseil({ source: "moi" })]), TODAY);
    expect(moi.proposition.items[0]).toMatchObject({
      outcome: "blocked",
      outcomeNote: "seuls les conseils du coach",
    });
    expect([...off.writes, ...moi.writes]).toEqual([]);
  });

  it("deux deactivate sur la même cible : le second est déjà inactif", () => {
    const r = applyConseils(prop([deact(), deact({ id: "c3" })]), studio([conseil()]), TODAY);
    expect(r.writes).toHaveLength(1);
    expect(r.proposition.items[1]).toMatchObject({
      outcome: "blocked",
      outcomeNote: "déjà inactif",
    });
  });

  it("add : ancre disparue ou exercice en prudence → blocked", () => {
    const gone = applyConseils(prop([add({ anchor: { exercice: "absent" } })]), studio(), TODAY);
    expect(gone.proposition.items[0]).toMatchObject({
      outcome: "blocked",
      outcomeNote: "ancre introuvable",
    });
    const caution = applyConseils(
      prop([add({ anchor: { exercice: "pompe" } })]),
      studio([], "caution"),
      TODAY,
    );
    expect(caution.proposition.items[0]).toMatchObject({
      outcome: "blocked",
      outcomeNote: "exercice en pause ou en prudence : voir avec le soignant",
    });
    expect([...gone.writes, ...caution.writes]).toEqual([]);
  });
});
