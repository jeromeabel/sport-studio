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

type Mode = "today" | "past" | "future";
const show = (
  card: Card,
  mode: Mode = "today",
  extra: { declared?: boolean; viewable?: boolean } = {},
) => mount(DayCard, { props: { card, mode, ...extra } });
const labels = (w: ReturnType<typeof show>) =>
  w.findAll("button").map((b) => b.text().replace(/\s+/g, " ").trim());
const full = (w: ReturnType<typeof show>) => w.findAll('[data-variant="default"]');

const CARDS: Card[] = [
  { state: "empty" },
  { state: "planned", subject: seance },
  { state: "planned", subject: activity },
  { state: "running", subject: seance, at: 2, of: 6 },
  { state: "done", subject: seance, entryId: "e", minutes: 30, done: 6, of: 6, declared: false },
  { state: "stopped", subject: seance, entryId: "e", minutes: 10, done: 3, of: 6, resumeAt: 5 },
  { state: "dropped", subject: seance, imprevuId: "i" },
  { state: "moved", subject: seance, imprevuId: "i", to: "2026-12-02" },
];

describe("DayCard", () => {
  test("au plus un bouton plein par état", () => {
    for (const c of CARDS) {
      expect(full(show(c)).length).toBeLessThanOrEqual(1);
      expect(full(show(c, "past")).length).toBeLessThanOrEqual(1);
      expect(full(show(c, "future")).length).toBe(0);
    }
  });

  // Lot 14a : « Autre chose » devient le bouton d'icône ⇄ à côté du bouton plein (libellé gardé
  // pour les lecteurs d'écran), « Pas aujourd'hui » passe dessous.
  test("prévue : Commencer plein, « Autre chose » en icône, « Pas aujourd'hui » à bord", async () => {
    const w = show({ state: "planned", subject: seance });
    expect(full(w).map((b) => b.text())).toEqual(["Commencer"]);
    expect(labels(w)).toEqual(["Renfo A", "Commencer", "Autre chose", "Pas aujourd'hui"]);
    const drop = w.findAll("button").find((b) => b.text() === "Pas aujourd'hui")!;
    expect(drop.classes()).toContain("border-border-strong");
    expect(drop.find("svg").exists()).toBe(false);
    const other = w.find('[data-testid="card-other"]');
    expect(other.find("span").classes()).toContain("sr-only");
    expect(other.find("svg").exists()).toBe(true);
    expect(other.classes()).toContain("size-12");
    await other.trigger("click");
    expect(w.emitted("other")).toHaveLength(1);
  });

  test("couverture : la séance typée est sur la plaque papier, image décorative", () => {
    const w = show({ state: "planned", subject: seance });
    expect(w.find('[data-testid="day-card"]').classes()).toContain("plate");
    const img = w.find('[data-testid="card-cover"] img');
    expect(img.attributes("src")).toMatch(/renfo\.webp$/);
    expect(img.attributes("alt")).toBe("");
    expect(w.find('[data-testid="card-cover"]').attributes("aria-hidden")).toBe("true");
    expect(w.find('[data-testid="card-overline"]').text()).toBe("Séance du jour");
  });

  test("sans couverture (séance sans type, activité) : carte en texte, avec son icône", () => {
    const plain: CardSubject = { kind: "seance", slug: "a", title: "A", exercises: 6, kit: "" };
    for (const subject of [plain, activity]) {
      const w = show({ state: "planned", subject });
      expect(w.find('[data-testid="card-cover"]').exists()).toBe(false);
      expect(w.find('[data-testid="day-card"]').classes()).toContain("bg-surface");
      expect(w.find("svg").exists()).toBe(true);
    }
    expect(
      show({ state: "planned", subject: activity }).find('[data-testid="card-overline"]').text(),
    ).toBe("Activité du jour");
  });

  test("faite : la couverture garde sa plaque papier sur la carte inversée", () => {
    const w = show(CARDS[4]!);
    expect(w.find('[data-testid="day-card"]').classes()).not.toContain("plate");
    expect(w.find('[data-testid="card-cover"]').classes()).toContain("bg-plate");
  });

  test("prévue : le titre émet view, aucun bouton Voir", async () => {
    for (const m of ["today", "past", "future"] as const) {
      const w = show({ state: "planned", subject: seance }, m);
      expect(labels(w)).not.toContain("Voir");
      const t = w.find('[data-testid="card-title"]');
      expect(t.text()).toBe("Renfo A");
      expect(t.find("svg").exists()).toBe(true);
      await t.trigger("click");
      expect(w.emitted("view")).toHaveLength(1);
    }
  });

  test("faite au lecteur, jour passé : le titre émet view", async () => {
    const w = show(done, "past", { viewable: true });
    await w.find('[data-testid="card-title"]').trigger("click");
    expect(w.emitted("view")).toHaveLength(1);
    expect(show(done, "past").find('[data-testid="card-title"]').exists()).toBe(false);
  });

  test("déclarée : titre non tapable", () => {
    const w = show({ ...done, declared: true } as Card, "past", { declared: true });
    expect(w.find('[data-testid="card-title"]').exists()).toBe(false);
  });

  test("activité : titre non tapable", () => {
    const w = show({ state: "planned", subject: activity });
    expect(w.find('[data-testid="card-title"]').exists()).toBe(false);
  });

  test("prévue sans exercice : pas de Commencer", () => {
    const w = show({ state: "planned", subject: { ...seance, exercises: 0 } });
    expect(labels(w)).not.toContain("Commencer");
  });

  test("rien de prévu : Autre chose seul", () => {
    const w = show({ state: "empty" });
    expect(w.text()).toContain("Rien de prévu");
    expect(labels(w)).toEqual(["Autre chose"]);
    expect(full(w)).toHaveLength(0);
  });

  test("faite : inversée, note, aucun bouton plein", () => {
    const w = show(CARDS[4]!);
    expect(w.classes()).toContain("bg-foreground");
    expect(w.classes()).toContain("text-background");
    expect(labels(w)).toEqual(["Ajouter une note"]);
    expect(full(w)).toHaveLength(0);
  });

  test("arrêtée avec reprise", () => {
    const w = show(CARDS[5]!);
    expect(full(w).map((b) => b.text())).toEqual(["Reprendre à l'exercice 5"]);
  });

  test("carte retirée ou décalée : titre en text-muted-foreground, pas de line-through", () => {
    for (const c of [CARDS[6]!, CARDS[7]!]) {
      const w = show(c);
      expect(w.find(".line-through").exists()).toBe(false);
      const title = w.findAll("p").find((p) => p.text() === "Renfo A")!;
      expect(title.classes()).toContain("text-muted-foreground");
    }
  });

  test("laissée tomber : retour", () => {
    const w = show(CARDS[6]!);
    expect(labels(w)).toEqual(["Finalement, je la fais"]);
    expect(full(w)).toHaveLength(0);
  });

  test("activité principale : C'est fait plein, Autre chose seul geste (R9)", () => {
    const w = show({ state: "planned", subject: activity });
    expect(full(w).map((b) => b.text())).toEqual(["C'est fait"]);
    expect(labels(w)).toEqual(["C'est fait", "Autre chose"]);
  });

  test("past planned : Je l'ai faite plein, Pas faite, Autre chose", async () => {
    const w = show({ state: "planned", subject: seance }, "past");
    expect(full(w).map((b) => b.text())).toEqual(["Je l'ai faite"]);
    expect(labels(w)).toEqual(["Renfo A", "Je l'ai faite", "Autre chose", "Pas faite"]);
    await full(w)[0]!.trigger("click");
    expect(w.emitted("declare")).toHaveLength(1);
  });

  test("future planned : aucun bouton plein, Pas ce jour-là, Autre chose, aide", async () => {
    const w = show({ state: "planned", subject: seance }, "future");
    expect(full(w)).toHaveLength(0);
    expect(labels(w)).toEqual(["Renfo A", "Pas ce jour-là", "Autre chose"]);
    expect(w.text()).toContain("Ne change que ce jour.");
    await w.findAll("button")[1]!.trigger("click");
    expect(w.emitted("drop")).toHaveLength(1);
  });

  test("future activité prévue : Autre chose seulement", () => {
    expect(labels(show({ state: "planned", subject: activity }, "future"))).toEqual([
      "Autre chose",
    ]);
  });

  test("past activité prévue : C'est fait et Autre chose", () => {
    const w = show({ state: "planned", subject: activity }, "past");
    expect(full(w).map((b) => b.text())).toEqual(["C'est fait"]);
    expect(labels(w)).toEqual(["C'est fait", "Autre chose"]);
  });

  const done: Card = {
    state: "done",
    subject: seance,
    entryId: "e",
    minutes: 30,
    done: 6,
    of: 6,
    declared: false,
  };

  test("past done déclarée : Pas faite finalement émet undeclare", async () => {
    const w = show({ ...done, declared: true } as Card, "past", { declared: true, viewable: true });
    expect(labels(w)).toEqual(["Pas faite finalement", "Ajouter une note"]);
    await w.findAll("button")[0]!.trigger("click");
    expect(w.emitted("undeclare")).toHaveLength(1);
  });

  test("past done viewable : titre à chevron, pas de Voir", () => {
    const w = show(done, "past", { viewable: true });
    expect(labels(w)).toEqual(["Renfo A", "Ajouter une note"]);
    expect(labels(show(done, "past"))).toEqual(["Ajouter une note"]);
  });

  test("past stopped viewable : Je l'ai faite plein, le titre émet view", async () => {
    const stopped: Card = {
      state: "stopped",
      subject: seance,
      entryId: "e",
      minutes: 10,
      done: 3,
      of: 6,
    };
    const w = show(stopped, "past", { viewable: true });
    expect(labels(w)).toEqual(["Renfo A", "Je l'ai faite", "Ajouter une note"]);
    await w.find('[data-testid="card-title"]').trigger("click");
    expect(w.emitted("view")).toHaveLength(1);
    expect(labels(show(stopped, "past"))).toEqual(["Je l'ai faite", "Ajouter une note"]);
  });

  test("stopped sans reprise (passé ou aujourd'hui) : Je l'ai faite plein, émet declare", async () => {
    const stopped: Card = {
      state: "stopped",
      subject: seance,
      entryId: "e",
      minutes: 10,
      done: 3,
      of: 6,
    };
    for (const m of ["past", "today"] as const) {
      const w = show(stopped, m);
      expect(full(w).map((b) => b.text())).toEqual(["Je l'ai faite"]);
      await full(w)[0]!.trigger("click");
      expect(w.emitted("declare")).toHaveLength(1);
    }
    // Une autre séance tourne : son « Reprendre » garde le seul bouton plein.
    const other = mount(DayCard, { props: { card: stopped, mode: "today", secondary: true } });
    expect(other.findAll('[data-variant="default"]')).toHaveLength(0);
    expect(labels(other)).toContain("Je l'ai faite");
  });

  test("stopped avec reprise : Reprendre seul plein, pas de Je l'ai faite", () => {
    const w = show(CARDS[5]!, "today");
    expect(full(w).map((b) => b.text())).toEqual(["Reprendre à l'exercice 5"]);
    expect(labels(w)).not.toContain("Je l'ai faite");
  });

  test("dropped : la ligne suit le mode (Pas aujourd'hui, Pas faite, Pas ce jour-là)", () => {
    const line = (m: Mode) => show(CARDS[6]!, m).findAll("p")[2]!.text(); // après le surtitre et le titre
    expect(line("today")).toBe("Pas aujourd'hui");
    expect(line("past")).toBe("Pas faite");
    expect(line("future")).toBe("Pas ce jour-là");
  });

  test("dropped en past et future : Finalement, je la fais", () => {
    for (const m of ["past", "future"] as const)
      expect(labels(show(CARDS[6]!, m))).toEqual(["Finalement, je la fais"]);
  });

  test("empty : Autre chose en past, rien en future", () => {
    expect(labels(show({ state: "empty" }, "past"))).toEqual(["Autre chose"]);
    expect(labels(show({ state: "empty" }, "future"))).toEqual([]);
  });

  test("émet start", async () => {
    const w = show({ state: "planned", subject: seance });
    await w.find('[data-variant="default"]').trigger("click");
    expect(w.emitted("start")).toHaveLength(1);
  });
});
