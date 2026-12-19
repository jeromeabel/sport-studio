import { describe, expect, it } from "vitest";
import type { Bundle } from "./bundle";
import type { JournalEntry } from "./journal";
import {
  activityFromLabel,
  flatChoices,
  lastDuration,
  otherChoices,
  type Choice,
} from "./other-choices";

const seance = (slug: string, extra: Partial<Bundle["seances"][number]> = {}) => ({
  slug,
  title: slug.toUpperCase(),
  phases: [],
  ...extra,
});

const bundle = {
  seances: [
    seance("renfo", { type: "renfo", minutes: 30 }),
    seance("renfo-court", { variantOf: "renfo", minutes: 10 }),
    seance("renfo-mini", { variantOf: "renfo" }),
    seance("mobilite", { type: "mobilite" }),
    seance("bureau", { quick: true }),
    seance("etire"),
    seance("echauffe-depart", { depart: true }),
  ],
} as unknown as Bundle;

const act = (date: string, label: string, durationMin?: number, activity?: "velo") =>
  ({
    kind: "activity",
    id: `a-${date}-${label}`,
    date,
    label,
    ...(durationMin !== undefined && { durationMin }),
    ...(activity && { activity }),
  }) as JournalEntry;

const sea = (date: string, slug: string) =>
  ({
    kind: "seance",
    id: `s-${date}-${slug}`,
    date,
    startedAt: `${date}T08:00:00`,
    seance: slug,
    durationSec: 600,
    note: "",
    steps: [],
  }) as JournalEntry;

const base = { bundle, entries: [] as JournalEntry[], favorites: [], onlyFavorites: false };
const slugs = (l: Choice[]) => l.map((c) => (c.kind === "seance" ? c.slug : c.label));

describe("otherChoices", () => {
  it("shorter : variantes de la séance prévue, ordre du bundle", () => {
    expect(slugs(otherChoices({ ...base, planned: "renfo" }).shorter)).toEqual([
      "renfo-court",
      "renfo-mini",
    ]);
    expect(otherChoices({ ...base, planned: "mobilite" }).shorter).toEqual([]);
    expect(otherChoices(base).shorter).toEqual([]);
  });

  it("shorter porte titre, type, minutes, favori", () => {
    const [c] = otherChoices({ ...base, planned: "renfo", favorites: ["renfo-court"] }).shorter;
    expect(c).toEqual({
      kind: "seance",
      slug: "renfo-court",
      title: "RENFO-COURT",
      type: undefined,
      minutes: 10,
      favorite: true,
    });
  });

  it("recent : favoris d'abord, puis journal récent, sans doublon ni quick ni prévue", () => {
    const entries = [
      sea("2026-11-01", "etire"),
      sea("2026-11-05", "bureau"),
      act("2026-11-04", "Yoga", 20),
      sea("2026-11-03", "renfo"),
      sea("2026-11-02", "etire"),
      act("2026-11-06", "Yoga"),
    ];
    const r = otherChoices({ ...base, entries, favorites: ["mobilite"], planned: "renfo" });
    expect(slugs(r.recent)).toEqual(["mobilite", "Yoga", "etire"]);
  });

  it("recent : 5 au plus", () => {
    const entries = ["a", "b", "c", "d", "e", "f", "g"].map((l, i) => act(`2026-11-0${i + 1}`, l));
    expect(otherChoices({ ...base, entries }).recent).toHaveLength(5);
  });

  it("recent : activité avec lastMinutes", () => {
    const r = otherChoices({ ...base, entries: [act("2026-11-04", "Yoga", 20)] });
    expect(r.recent).toEqual([{ kind: "activity", label: "Yoga", lastMinutes: 20 }]);
  });

  it("all : séances non quick ≠ prévue, hors versions courtes + activités + libellés libres, tri fr", () => {
    const r = otherChoices({
      ...base,
      planned: "renfo",
      entries: [act("2026-11-04", "Yoga", 20), act("2026-11-05", "Vélo", 40, "velo")],
    });
    expect(slugs(r.all)).toEqual([
      "etire",
      "Footing",
      "Karaté",
      "Marche",
      "mobilite",
      "Vélo",
      "Yoga",
    ]);
    expect(r.all.filter((c) => c.kind === "activity")).toHaveLength(5);
    const velo = r.all.find((c) => c.kind === "activity" && c.label === "Vélo");
    expect(velo).toEqual({ kind: "activity", label: "Vélo", activity: "velo", lastMinutes: 40 });
  });

  it("onlyFavorites : seules les séances favorites restent", () => {
    const r = otherChoices({
      ...base,
      planned: "renfo",
      favorites: ["renfo-court", "mobilite"],
      onlyFavorites: true,
      entries: [act("2026-11-04", "Yoga")],
    });
    expect(slugs(r.shorter)).toEqual(["renfo-court"]);
    expect(slugs(r.recent)).toEqual(["mobilite"]);
    expect(slugs(r.all)).toEqual(["mobilite"]);
  });
});

describe("otherChoices, cas de bord", () => {
  it("recent : un favori aussi au journal n'apparaît qu'une fois, en tête", () => {
    const entries = [sea("2026-11-04", "mobilite"), sea("2026-11-03", "etire")];
    const r = otherChoices({ ...base, entries, favorites: ["mobilite"] });
    expect(slugs(r.recent)).toEqual(["mobilite", "etire"]);
  });

  it("recent : favori quick ou prévu écarté", () => {
    const r = otherChoices({ ...base, favorites: ["bureau", "renfo", "etire"], planned: "renfo" });
    expect(slugs(r.recent)).toEqual(["etire"]);
  });

  it("recent : imprévus ignorés, activités dédoublonnées par libellé (la plus récente)", () => {
    const imprevu = {
      kind: "imprevu",
      id: "i",
      date: "2026-11-09",
      seance: "etire",
      choice: "dropped",
    } as JournalEntry;
    const entries = [act("2026-11-01", "Yoga", 10), imprevu, act("2026-11-05", "Yoga", 30)];
    const r = otherChoices({ ...base, entries });
    expect(r.recent).toEqual([{ kind: "activity", label: "Yoga", lastMinutes: 30 }]);
  });

  it("recent : activité de la liste tapée en libellé libre garde son icône", () => {
    const r = otherChoices({ ...base, entries: [act("2026-11-04", "Vélo", 25)] });
    expect(r.recent).toEqual([
      { kind: "activity", label: "Vélo", activity: "velo", lastMinutes: 25 },
    ]);
  });

  it("all : ni séance quick ni séance prévue ; sans prévue, toutes les autres", () => {
    expect(slugs(otherChoices({ ...base, planned: "renfo" }).all)).not.toContain("renfo");
    const all = slugs(otherChoices(base).all);
    expect(all).toContain("renfo");
    expect(all).not.toContain("bureau");
  });

  it("onlyFavorites sans favori : tout vide", () => {
    const r = otherChoices({ ...base, planned: "renfo", onlyFavorites: true });
    expect(r).toEqual({ shorter: [], recent: [], all: [] });
  });
});

describe("activityFromLabel", () => {
  it("libellé connu → activité, sinon undefined", () => {
    expect(activityFromLabel("Vélo")).toBe("velo");
    expect(activityFromLabel("Yoga")).toBeUndefined();
  });
});

describe("lastDuration", () => {
  it("durée de la dernière activité de ce libellé", () => {
    const entries = [
      act("2026-11-05", "Yoga", 30),
      act("2026-11-01", "Yoga", 10),
      sea("2026-11-09", "renfo"),
    ];
    expect(lastDuration(entries, "Yoga")).toBe(30);
  });
  it("aucune → undefined", () => {
    expect(lastDuration([act("2026-11-05", "Yoga")], "Yoga")).toBeUndefined();
    expect(lastDuration([], "Yoga")).toBeUndefined();
  });

  it("sans favori ni activité récente : recent vide, all complet", () => {
    const r = otherChoices(base);
    expect(r.recent).toEqual([]);
    expect(slugs(r.all)).toContain("mobilite");
  });

  it("favori absent du bundle : ignoré", () => {
    const r = otherChoices({ ...base, favorites: ["disparue"] });
    expect(slugs(r.recent)).toEqual([]);
  });

  it("séance récente absente du bundle : ignorée", () => {
    const r = otherChoices({ ...base, entries: [sea("2026-11-04", "disparue")] });
    expect(r.recent).toEqual([]);
  });
});

describe("flatChoices", () => {
  it("une seule liste, sans doublon : la première place l'emporte", () => {
    const a = (label: string): Choice => ({ kind: "activity", label });
    const s = (slug: string): Choice => ({ kind: "seance", slug, title: slug, favorite: false });
    expect(
      flatChoices({
        shorter: [s("court")],
        recent: [a("Vélo"), s("etire")],
        all: [s("autre"), s("court"), s("etire"), a("Marche"), a("Vélo")],
      }),
    ).toEqual([s("court"), a("Vélo"), s("etire"), s("autre"), a("Marche")]);
  });
});
