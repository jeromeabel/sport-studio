// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { describe, expect, test } from "vitest";
import type { CardSubject, DayCard as Card } from "../../domain/day-card";
import DayCard from "./DayCard.vue";

const seance: CardSubject = {
  kind: "seance",
  slug: "a",
  title: "Renfo A",
  type: "renfo",
  minutes: 30,
  exercises: 6,
  kit: "",
};
const activity: CardSubject = { kind: "activity", activity: "velo", label: "Vélo" };

const show = (card: Card, interactive = true) => mount(DayCard, { props: { card, interactive } });
const labels = (w: ReturnType<typeof show>) =>
  w.findAll("button").map((b) => b.text().replace(/\s+/g, " ").trim());
const full = (w: ReturnType<typeof show>) => w.findAll('[data-variant="default"]');

const CARDS: Card[] = [
  { state: "empty" },
  { state: "planned", subject: seance },
  { state: "planned", subject: activity },
  { state: "running", subject: seance, at: 2, of: 6 },
  { state: "unsaved", subject: seance },
  { state: "done", subject: seance, entryId: "e", minutes: 30, done: 6, of: 6, declared: false },
  { state: "stopped", subject: seance, entryId: "e", minutes: 10, done: 3, of: 6, resumeAt: 5 },
  { state: "dropped", subject: seance, imprevuId: "i" },
  { state: "moved", subject: seance, imprevuId: "i", to: "2026-12-02" },
];

describe("DayCard", () => {
  test("au plus un bouton plein par état", () => {
    for (const c of CARDS) {
      expect(full(show(c)).length).toBeLessThanOrEqual(1);
      expect(full(show(c, false)).length).toBe(0);
    }
  });

  test("prévue : Commencer plein et trois gestes", () => {
    const w = show({ state: "planned", subject: seance });
    expect(full(w).map((b) => b.text())).toEqual(["Commencer"]);
    const l = labels(w);
    expect(l).toContain("Pas aujourd'hui");
    expect(l).toContain("Voir");
    expect(l).toContain("Autre chose");
  });

  test("prévue sans exercice : pas de Commencer", () => {
    const w = show({ state: "planned", subject: { ...seance, exercises: 0 } });
    expect(labels(w)).not.toContain("Commencer");
  });

  test("rien de prévu : Autre chose seul", () => {
    const w = show({ state: "empty" });
    expect(w.text()).toContain("Rien de prévu");
    expect(labels(w)).toEqual(["Autre chose"]);
  });

  test("faite : inversée, note, aucun bouton plein", () => {
    const w = show(CARDS[5]!);
    expect(w.classes()).toContain("bg-foreground");
    expect(w.classes()).toContain("text-background");
    expect(labels(w)).toEqual(["Ajouter une note"]);
    expect(full(w)).toHaveLength(0);
  });

  test("arrêtée avec reprise", () => {
    const w = show(CARDS[6]!);
    expect(full(w).map((b) => b.text())).toEqual(["Reprendre à l'exercice 5"]);
  });

  test("laissée tomber : titre barré et retour", () => {
    const w = show(CARDS[7]!);
    expect(w.find(".line-through").text()).toBe("Renfo A");
    expect(labels(w)).toEqual(["Finalement, je la fais"]);
    expect(full(w)).toHaveLength(0);
  });

  test("activité principale : C'est fait plein, Autre chose seul geste (R9)", () => {
    const w = show({ state: "planned", subject: activity });
    expect(full(w).map((b) => b.text())).toEqual(["C'est fait"]);
    expect(labels(w)).toEqual(["C'est fait", "Autre chose"]);
  });

  test("activité, autre jour : pas de Voir (R9)", () => {
    expect(labels(show({ state: "planned", subject: activity }, false))).toEqual([]);
    const done: Card = { state: "done", subject: activity, entryId: "e", declared: false };
    expect(labels(show(done, false))).toEqual([]);
  });

  test("autre jour : seulement Voir", () => {
    expect(labels(show({ state: "planned", subject: seance }, false))).toEqual(["Voir"]);
  });

  test("émet start", async () => {
    const w = show({ state: "planned", subject: seance });
    await w.find('[data-variant="default"]').trigger("click");
    expect(w.emitted("start")).toHaveLength(1);
  });
});
