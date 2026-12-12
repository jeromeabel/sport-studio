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
  extra: { declared?: boolean; viewable?: boolean; modifiable?: boolean } = {},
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

  // Lot 14b : un seul « Modifier » (⇄) à côté du bouton plein remplace « Autre chose » et
  // « Pas aujourd'hui » ; les choix sont dans la feuille (ModifySheet).
  test("prévue : Commencer plein, « Modifier la séance » en icône, plus de « Pas aujourd'hui »", async () => {
    const w = show({ state: "planned", subject: seance });
    expect(full(w).map((b) => b.text())).toEqual(["Commencer"]);
    expect(labels(w)).toEqual(["Renfo A", "Commencer", "Modifier la séance"]);
    expect(w.find('[data-testid="card-other"]').exists()).toBe(false);
    const modify = w.find('[data-testid="card-modify"]');
    expect(modify.find("span").classes()).toContain("sr-only");
    expect(modify.find("svg").exists()).toBe(true);
    expect(modify.classes()).toContain("size-12");
    await modify.trigger("click");
    expect(w.emitted("modify")).toHaveLength(1);
  });

  test("titre au même palier avec ou sans couverture, sur toute la largeur (par-dessus l'image)", () => {
    for (const name of ["Mobilité du matin", "Renfo"]) {
      const w = show({ state: "planned", subject: { ...seance, title: name } });
      expect(w.find('[data-testid="card-title"]').classes()).toContain("text-xl");
      expect(w.html()).not.toContain("w-[56%]");
    }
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

  // Lot 14e : même plaque, même couverture, même rangée d'actions dans tous les états.
  test("tous les états d'une séance : plaque papier, même couverture au même cadrage", () => {
    const style = (c: Card) =>
      show(c).find('[data-testid="card-cover"] img').attributes("style") ?? "";
    for (const c of CARDS.filter((x) => "subject" in x && x.subject.kind === "seance")) {
      expect(show(c).classes()).toContain("plate");
      expect(style(c)).toBe(style(CARDS[1]!));
    }
    expect(style(CARDS[1]!)).toContain("height: 208px");
  });

  test("arrêtée : « Reprendre » et la note en icône sur la même rangée", async () => {
    const w = show(CARDS[5]!);
    expect(labels(w)).toEqual(["Reprendre", "Ajouter une note"]);
    const note = w.find('[data-testid="card-note"]');
    expect(note.classes()).toContain("size-12");
    expect(note.find("span").classes()).toContain("sr-only");
    expect(note.element.parentElement).toBe(full(w)[0]!.element.parentElement);
    await note.trigger("click");
    expect(w.emitted("note")).toHaveLength(1);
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

  test("faite : plaque papier, pastille « fait » inversée, note en contour, aucun bouton plein", () => {
    const w = show(CARDS[4]!);
    expect(w.classes()).toContain("plate");
    expect(w.find('[data-testid="card-done-mark"]').classes()).toEqual(
      expect.arrayContaining(["bg-foreground", "text-plate"]),
    );
    expect(w.find('[data-testid="card-summary"]').text()).toMatch(/^Faite · /);
    expect(labels(w)).toEqual(["Ajouter une note"]);
    const note = w.findAll("button").find((b) => b.text() === "Ajouter une note")!;
    expect(note.classes()).toContain("border-border-strong");
    expect(full(w)).toHaveLength(0);
  });

  // Lot 14d (revue n° 1) : libellé court, l'exercice de reprise passe dans le résumé.
  test("arrêtée avec reprise : « Reprendre » court, l'exercice dans le résumé", () => {
    const w = show(CARDS[5]!);
    expect(full(w).map((b) => b.text())).toEqual(["Reprendre"]);
    expect(w.find('[data-testid="card-summary"]').text()).toBe("Arrêtée · 5 sur 6");
  });

  // Lot 14d (revue n° 5) : une action secondaire se lit par son contour.
  test("⇄ : contour franc, pour la séance comme pour l'activité", () => {
    for (const [subject, id] of [
      [seance, "card-modify"],
      [activity, "card-other"],
    ] as const) {
      const b = show({ state: "planned", subject }).find(`[data-testid="${id}"]`);
      expect(b.classes()).toEqual(expect.arrayContaining(["border", "border-border-strong"]));
    }
  });

  // Lot 14d (revue n° 7) : 48 px sur la plaque (comme l'icône voisine), 64 px en pleine largeur.
  test("bouton plein : min-h-12 sur la plaque, primary-action ailleurs", () => {
    expect(full(show({ state: "planned", subject: seance }))[0]!.classes()).toContain("min-h-12");
    expect(full(show({ state: "planned", subject: activity }))[0]!.classes()).toContain("min-h-16");
  });

  // Lot 14d (revue n° 9) : icône en tuile, même contour avant et après, « à la place de » à part.
  test("carte d'activité : icône en tuile, contour avant et après, « à la place de » sur sa ligne", () => {
    const before = show({ state: "planned", subject: activity });
    expect(before.find('[data-testid="card-icon"]').classes()).toEqual(
      expect.arrayContaining(["size-12", "rounded-xl", "bg-surface-2"]),
    );
    const after = show({
      state: "done",
      subject: activity,
      entryId: "e",
      minutes: 30,
      declared: false,
      replaces: { slug: "a", title: "Renfo A" },
    });
    for (const w of [before, after])
      expect(w.classes()).toEqual(expect.arrayContaining(["border", "border-border"]));
    expect(after.find('[data-testid="card-summary"]').text()).toBe("Fait · 30 min");
    expect(after.find('[data-testid="card-replaces"]').text()).toBe("à la place de Renfo A");
    expect(before.find('[data-testid="card-replaces"]').exists()).toBe(false);
  });

  // Lot 14d (revue n° 8) : sur un jour vide, « Autre chose » est un bouton à contour.
  test("rien de prévu : « Autre chose » en bouton à contour, émet other", async () => {
    const b = show({ state: "empty" }).find("button");
    expect(b.classes()).toContain("border-border-strong");
    expect(b.find(".underline").exists()).toBe(false);
  });

  // Lot 14d (revue n° 18) : la vignette atténuée reste lisible en clair.
  test("retirée : vignette à opacity-60", () => {
    const img = show(CARDS[6]!).find('[data-testid="card-cover"] img');
    expect(img.classes()).toContain("opacity-60");
  });

  test("carte retirée ou décalée : titre en text-muted-foreground, pas de line-through", () => {
    for (const c of [CARDS[6]!, CARDS[7]!]) {
      const w = show(c);
      expect(w.find(".line-through").exists()).toBe(false);
      const title = w.findAll("p").find((p) => p.text() === "Renfo A")!;
      expect(title.classes()).toContain("text-muted-foreground");
    }
  });

  test("retirée ou décalée : « Modifier » nommé, aucun bouton plein", async () => {
    for (const c of [CARDS[6]!, CARDS[7]!]) {
      const w = show(c);
      expect(labels(w)).toEqual(["Modifier"]);
      expect(full(w)).toHaveLength(0);
      await w.get('[data-testid="card-modify"]').trigger("click");
      expect(w.emitted("modify")).toHaveLength(1);
    }
  });

  test("activité principale : C'est fait plein, Autre chose seul geste (R9)", () => {
    const w = show({ state: "planned", subject: activity });
    expect(full(w).map((b) => b.text())).toEqual(["C'est fait"]);
    expect(labels(w)).toEqual(["C'est fait", "Autre chose"]);
  });

  test("past planned : Je l'ai faite plein, Modifier", async () => {
    const w = show({ state: "planned", subject: seance }, "past");
    expect(full(w).map((b) => b.text())).toEqual(["Je l'ai faite"]);
    expect(labels(w)).toEqual(["Renfo A", "Je l'ai faite", "Modifier la séance"]);
    await full(w)[0]!.trigger("click");
    expect(w.emitted("declare")).toHaveLength(1);
  });

  test("future planned : aucun bouton plein, « Modifier » nommé seul", async () => {
    const w = show({ state: "planned", subject: seance }, "future");
    expect(full(w)).toHaveLength(0);
    expect(labels(w)).toEqual(["Renfo A", "Modifier"]);
    const modify = w.find('[data-testid="card-modify"]');
    expect(modify.attributes("aria-label")).toBe("Modifier la séance");
    await modify.trigger("click");
    expect(w.emitted("modify")).toHaveLength(1);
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

  test("faite avec un choix restant : Modifier nommé, la note en carré", async () => {
    const w = show({ ...done, declared: true } as Card, "past", {
      declared: true,
      viewable: true,
      modifiable: true,
    });
    expect(labels(w)).toEqual(["Modifier", "Ajouter une note"]);
    await w.get('[data-testid="card-modify"]').trigger("click");
    expect(w.emitted("modify")).toHaveLength(1);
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
    expect(full(w).map((b) => b.text())).toEqual(["Reprendre"]);
    expect(labels(w)).not.toContain("Je l'ai faite");
  });

  test("dropped : la ligne suit le mode (Pas aujourd'hui, Pas faite, Pas ce jour-là)", () => {
    const line = (m: Mode) => show(CARDS[6]!, m).find('[data-testid="card-summary"]').text();
    expect(line("today")).toBe("Pas aujourd'hui");
    expect(line("past")).toBe("Pas faite");
    expect(line("future")).toBe("Pas ce jour-là");
  });

  test("dropped en past et future : Modifier", () => {
    for (const m of ["past", "future"] as const)
      expect(labels(show(CARDS[6]!, m))).toEqual(["Modifier"]);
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

test("le chevron du titre tient au dernier mot : jamais seul sur sa ligne", () => {
  const w = show({
    state: "planned",
    subject: { ...seance, title: "Circuit démo long" } as CardSubject,
  });
  const title = w.get("[data-testid=card-title]");
  expect(title.text().replace(/\s+/g, " ").trim()).toBe("Circuit démo long");
  const last = title.get("[data-testid=card-title-last]");
  expect(last.text().trim()).toBe("long");
  expect(last.classes()).toContain("whitespace-nowrap");
  expect(last.find("svg").exists()).toBe(true);
});
