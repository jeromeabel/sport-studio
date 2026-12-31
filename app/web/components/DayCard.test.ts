// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { describe, expect, test } from "vitest";
import { freeTitle, type CardSubject, type DayCard as Card } from "../../domain/day-card";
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
/** Activité hors famille connue : pas de couverture. */
const free: CardSubject = { kind: "activity", label: "Jardin" };

type Mode = "today" | "past" | "future";
const show = (
  card: Card,
  mode: Mode = "today",
  extra: { modifiable?: boolean; note?: string } = {},
) => mount(DayCard, { props: { card, date: "2026-12-01", mode, ...extra } });
const labels = (w: ReturnType<typeof show>) =>
  w.findAll("button").map((b) => b.text().replace(/\s+/g, " ").trim());
/** Bouton d'état (rien à faire) : libellé visible et ton. */
const status = (w: ReturnType<typeof show>) => {
  const s = w.get('[data-testid="card-state"]');
  return [s.text().split(",")[0], s.attributes("data-tone")];
};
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

  // « Commencer » est sur la fiche ; la carte a une pilule « › Ouvrir », puis le crayon et la note, ronds.
  test("prévue : pilule « › Ouvrir » pleine, crayon puis note en ronds à contour", async () => {
    const w = show({ state: "planned", subject: seance });
    expect(full(w).map((b) => b.attributes("data-testid"))).toEqual(["card-open"]);
    expect(labels(w)).toEqual(["Renfo A", "Ouvrir la séance", "Modifier", "Ajouter une note"]);
    const open = w.get('[data-testid="card-open"]');
    expect(open.get("span").text()).toBe("Ouvrir");
    expect(open.get("span.sr-only").text()).toBe("la séance");
    expect(open.find("svg.lucide-chevron-right").exists()).toBe(true);
    expect(open.classes()).toEqual(expect.arrayContaining(["h-10", "rounded-full"]));
    const actions = w.get('[data-testid="card-actions"]');
    expect(actions.findAll("button").map((b) => b.attributes("data-testid"))).toEqual([
      "card-open",
      "card-modify",
      "card-note",
    ]);
    const modify = w.find('[data-testid="card-modify"]');
    expect(modify.find("span").classes()).toContain("sr-only");
    expect(modify.find("svg").exists()).toBe(true);
    expect(modify.classes()).toContain("size-10");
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
    expect(
      show({ state: "planned", subject: activity }).get('[data-testid="card-overline"]').text(),
    ).toBe("Activité du jour");
  });

  test("sans couverture (séance sans type, activité libre) : carte en texte, avec son icône", () => {
    const plain: CardSubject = { kind: "seance", slug: "a", title: "A", exercises: 6, kit: "" };
    for (const subject of [plain, free]) {
      const w = show({ state: "planned", subject });
      expect(w.find('[data-testid="card-cover"]').exists()).toBe(false);
      expect(w.classes()).toContain("bg-surface");
      expect(w.find('[data-testid="card-icon"]').exists()).toBe(true);
    }
  });

  test("lot 15 : activité connue et jour libre ont leur couverture ; le footing prend celle du cardio", () => {
    const src = (c: Card) => show(c).get('[data-testid="card-cover"] img').attributes("src");
    expect(src({ state: "planned", subject: activity })).toMatch(/velo\.webp$/);
    expect(
      src({
        state: "planned",
        subject: { kind: "activity", activity: "footing", label: "Footing" },
      }),
    ).toMatch(/cardio\.webp$/);
    expect(src({ state: "empty" })).toMatch(/libre\.webp$/);
  });

  test("lot 15 : jour passé resté au programme → papier éteint, sans mot de reproche", () => {
    const w = show({ state: "planned", subject: seance }, "past");
    expect(w.classes()).toContain("plate-off");
    expect(w.classes()).not.toContain("border-dashed");
    expect(w.attributes("data-undone")).toBe("true");
    // Les boutons gardent le papier plein sur la plaque éteinte.
    expect(w.get('[data-testid="card-modify"]').classes()).toContain("bg-plate-paper");
    expect(w.get('[data-testid="card-minutes"]').text()).toBe("30 min");
    expect(w.get('[data-testid="card-main"]').text()).toBe("Fait");
    expect(show(done, "past").classes()).not.toContain("plate-off");
  });

  test("lot 20 : séance arrêtée → même papier et même bord que les autres", () => {
    const w = show(CARDS[5]!);
    expect(w.classes()).toEqual(expect.arrayContaining(["plate", "border-border"]));
    expect(w.classes()).not.toContain("plate-off");
    expect(w.classes()).not.toContain("border-dashed");
    expect(w.find(".plate-outline").exists()).toBe(true);
    expect(w.find(".plate-halo").exists()).toBe(true);
  });

  test("note déjà écrite : une puce sur l'icône, le texte reste dans la feuille", () => {
    const w = show(done, "today", { note: "bonnes jambes" });
    expect(w.text()).not.toContain("bonnes jambes");
    expect(w.find('[data-testid="card-note-dot"]').exists()).toBe(true);
    expect(labels(w)).toEqual(["Renfo A", "Faite, voir la séance", "Modifier la note"]);
    expect(show(done).find('[data-testid="card-note-dot"]').exists()).toBe(false);
  });

  // La note garde sa place quand la carte change d'état : seulement absente à venir.
  test("note : dans tous les états ; à venir, seulement si elle existe", () => {
    const has = (c: Card, m: Mode, note?: string) =>
      show(c, m, { note }).find('[data-testid="card-note"]').exists();
    // Jour libre : il se raconte aussi (lot 20).
    expect(CARDS.map((c) => has(c, "today"))).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      true,
    ]);
    expect(has(CARDS[1]!, "past")).toBe(true);
    expect(has(CARDS[2]!, "past")).toBe(true);
    expect(has(CARDS[6]!, "future")).toBe(false);
    expect(has(CARDS[6]!, "future", "voyage")).toBe(true);
  });

  test("même hauteur de carte dans tous les états et tous les jours", () => {
    for (const c of CARDS)
      for (const m of ["today", "past", "future"] as const)
        expect(show(c, m).classes()).toContain("min-h-54");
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

  test("arrêtée : « Reprendre », crayon et note dans la rangée du bas", async () => {
    const w = show(CARDS[5]!);
    expect(labels(w)).toEqual(["Renfo A", "Reprendre", "Modifier", "Ajouter une note"]);
    const note = w.find('[data-testid="card-note"]');
    expect(note.classes()).toContain("size-10");
    expect(note.find("span").classes()).toContain("sr-only");
    expect(note.element.parentElement).toBe(w.get('[data-testid="card-actions"]').element);
    await w.get('[data-testid="card-modify"]').trigger("click");
    expect(w.emitted("modify")).toHaveLength(1);
    await note.trigger("click");
    expect(w.emitted("note")).toHaveLength(1);
  });

  test("prévue : le titre émet view, aucun bouton Voir", async () => {
    for (const m of ["today", "past", "future"] as const) {
      const w = show({ state: "planned", subject: seance }, m);
      expect(labels(w)).not.toContain("Voir");
      const t = w.find('[data-testid="card-title"]');
      expect(t.text()).toBe("Renfo A");
      expect(t.find("svg").exists()).toBe(false);
      await t.trigger("click");
      expect(w.emitted("view")).toHaveLength(1);
    }
  });

  test("faite au lecteur, jour passé : le titre émet view", async () => {
    const w = show(done, "past");
    await w.find('[data-testid="card-title"]').trigger("click");
    expect(w.emitted("view")).toHaveLength(1);
  });

  test("déclarée : le titre ouvre aussi la séance", async () => {
    const w = show({ ...done, declared: true } as Card, "past");
    await w.get('[data-testid="card-title"]').trigger("click");
    expect(w.emitted("view")).toHaveLength(1);
  });

  test("activité : titre non tapable", () => {
    const w = show({ state: "planned", subject: activity });
    expect(w.find('[data-testid="card-title"]').exists()).toBe(false);
  });

  test("prévue sans exercice : pas de flèche", () => {
    const w = show({ state: "planned", subject: { ...seance, exercises: 0 } });
    expect(w.find('[data-testid="card-open"]').exists()).toBe(false);
  });

  test("rien de prévu : titre du jour libre, note et « + »", () => {
    const w = show({ state: "empty" });
    expect(w.text()).toContain(freeTitle("2026-12-01", "today"));
    expect(labels(w)).toEqual(["Ajouter une séance ou une activité", "Ajouter une note"]);
    expect(full(w)).toHaveLength(0);
  });

  test("faite : plaque papier, bouton « ✓ Faite » à l'encre sur vert tendre, confettis, note en bas", () => {
    const w = show(CARDS[4]!);
    expect(w.classes()).toContain("plate");
    expect(status(w)).toEqual(["Faite", "done"]);
    const pill = w.get('[data-testid="card-state"]');
    expect(pill.classes()).toEqual(
      expect.arrayContaining(["border", "bg-plate-done", "text-plate-foreground"]),
    );
    expect(pill.classes()).not.toContain("bg-plate-paper");
    expect(pill.find("svg.lucide-check").exists()).toBe(true);
    expect(w.get('[data-testid="card-overline"]').text()).toBe("Séance du jour");
    expect(w.get('[data-testid="card-confetti"]').attributes("aria-hidden")).toBe("true");
    for (const c of CARDS.filter((x) => x.state !== "done"))
      expect(show(c).find('[data-testid="card-confetti"]').exists()).toBe(false);
    expect(w.find('[data-testid="card-minutes"]').text()).toBe("30 min");
    expect(labels(w)).toEqual(["Renfo A", "Faite, voir la séance", "Ajouter une note"]);
    expect(w.get('[data-testid="card-note"]').classes()).not.toContain("absolute");
    expect(full(w)).toHaveLength(0);
  });

  // Lot 14d (revue n° 1) : libellé court, l'exercice de reprise passe dans le résumé.
  test("arrêtée avec reprise : « Reprendre » court, l'exercice dans le résumé", () => {
    const w = show(CARDS[5]!);
    expect(full(w).map((b) => b.text())).toEqual(["Reprendre"]);
    expect(w.find('[data-testid="card-summary"]').text()).toBe("Exercice 5 sur 6");
    // Reste à faire : le bouton dit l'action, pas l'état.
    expect(w.find('[data-testid="card-state"]').exists()).toBe(false);
    // Même squelette que les autres états : surtitre gardé.
    expect(w.get('[data-testid="card-overline"]').text()).toBe("Séance du jour");
  });

  test("arrêtée : un trait par exercice, celui de la reprise à moitié", () => {
    const fills = (w: ReturnType<typeof show>) =>
      w.findAll('[data-testid="card-dashes"] [data-fill]').map((d) => d.attributes("data-fill"));
    expect(fills(show(CARDS[5]!))).toEqual(["full", "full", "full", "full", "half", "empty"]);
    // Jour passé : plus de reprise, seulement ce qui a été fait.
    expect(fills(show(CARDS[5]!, "past"))).toEqual([
      "full",
      "full",
      "full",
      "empty",
      "empty",
      "empty",
    ]);
    expect(fills(show(CARDS[4]!))).toEqual([]);
    // En cours : l'exercice où l'on est.
    expect(fills(show(CARDS[3]!))).toEqual(["full", "half", "empty", "empty", "empty", "empty"]);
  });

  // Lot 14d (revue n° 5) : une action secondaire se lit par son contour.
  test("« Modifier » : contour franc, pour la séance comme pour l'activité", () => {
    for (const subject of [seance, activity]) {
      const b = show({ state: "planned", subject }).find('[data-testid="card-modify"]');
      expect(b.classes()).toEqual(expect.arrayContaining(["border", "border-border-strong"]));
    }
  });

  // Carte du jour (2026-12-21) : une pilule compacte à mot, avec ou sans couverture.
  test("bouton principal : pilule de 40 px, avec ou sans couverture", () => {
    for (const subject of [activity, free])
      expect(full(show({ state: "planned", subject }))[0]!.classes()).toEqual(
        expect.arrayContaining(["h-10", "rounded-full"]),
      );
  });

  test("bouton principal : l'action tant qu'il reste à faire, l'état ensuite", () => {
    const main = (c: Card) => {
      const b = show(c).get(
        "[data-testid=card-open],[data-testid=card-main],[data-testid=card-state]",
      );
      return b.attributes("data-testid");
    };
    expect(CARDS.slice(1).map(main)).toEqual([
      "card-open",
      "card-main",
      "card-main",
      "card-state",
      "card-main",
      "card-state",
      "card-state",
    ]);
  });

  // Lot 14d (revue n° 9) : icône en tuile, même contour avant et après, « Remplace » à part.
  test("carte d'activité libre : icône en tuile, contour avant et après, « Remplace » sur sa ligne, titre barré", () => {
    const before = show({ state: "planned", subject: free });
    expect(before.find('[data-testid="card-icon"]').classes()).toEqual(
      expect.arrayContaining(["size-12", "rounded-xl", "bg-surface-2"]),
    );
    const after = show({
      state: "done",
      subject: free,
      entryId: "e",
      minutes: 30,
      declared: false,
      replaces: { slug: "a", title: "Renfo A" },
    });
    for (const w of [before, after])
      expect(w.classes()).toEqual(expect.arrayContaining(["border", "border-border"]));
    // Activité : la durée faite prend la ligne d'info, la carte garde ses lignes.
    expect(after.find('[data-testid="card-minutes"]').exists()).toBe(false);
    expect(after.find('[data-testid="card-summary"]').text()).toBe("30 min");
    expect(status(after)).toEqual(["Fait", "done"]);
    expect(after.find('[data-testid="card-replaces"]').text()).toBe("Remplace Renfo A");
    expect(after.find('[data-testid="card-replaces"] s').text()).toBe("Renfo A");
    expect(before.find('[data-testid="card-replaces"]').exists()).toBe(false);
  });

  test("rien de prévu : « + » rond à contour, émet other", async () => {
    const w = show({ state: "empty" });
    const b = w.get('[data-testid="card-add"]');
    expect(b.classes()).toEqual(
      expect.arrayContaining(["size-10", "rounded-full", "border-border-strong"]),
    );
    await b.trigger("click");
    expect(w.emitted("other")).toHaveLength(1);
  });

  // Carte du jour (2026-12-21) : seul le papier s'éteint, la couverture reste nette.
  test("retirée : papier éteint, couverture sans opacité ni gris", () => {
    const img = show(CARDS[6]!).find('[data-testid="card-cover"] img');
    expect(img.classes()).not.toContain("opacity-35");
    expect(img.classes()).not.toContain("grayscale");
    expect(show(CARDS[6]!).classes()).toContain("plate-off");
  });

  test("carte retirée ou décalée : titre en text-muted-foreground, pas de line-through", () => {
    for (const c of [CARDS[6]!, CARDS[7]!]) {
      const w = show(c);
      expect(w.find(".line-through").exists()).toBe(false);
      const title = w.get('[data-testid="card-title"]');
      expect(title.classes()).toContain("text-muted-foreground");
    }
  });

  test("retirée ou décalée : l'état en contour à la place de « Ouvrir », ouvre « Modifier »", async () => {
    for (const c of [CARDS[6]!, CARDS[7]!]) {
      const w = show(c);
      const state = c.state === "moved" ? "À mercredi" : "Pas aujourd'hui";
      expect(labels(w)).toEqual(["Renfo A", `${state}, modifier`, "Modifier", "Ajouter une note"]);
      expect(full(w)).toHaveLength(0);
      expect(w.get('[data-testid="card-state"]').classes()).toContain("border-border-strong");
      await w.get('[data-testid="card-state"]').trigger("click");
      expect(w.emitted("modify")).toHaveLength(1);
      await w.get('[data-testid="card-modify"]').trigger("click");
      expect(w.emitted("modify")).toHaveLength(2);
    }
  });

  test("activité retirée : l'état à la place de « Fait », même ligne de matériel", async () => {
    const planned = show({ state: "planned", subject: activity });
    const w = show({ state: "dropped", subject: activity, imprevuId: "i1" });
    expect(labels(w)).toEqual(["Pas aujourd'hui, modifier", "Modifier", "Ajouter une note"]);
    expect(full(w)).toHaveLength(0);
    expect(w.find('[data-testid="card-summary"]').exists()).toBe(
      planned.find('[data-testid="card-summary"]').exists(),
    );
    await w.get('[data-testid="card-state"]').trigger("click");
    expect(w.emitted("modify")).toHaveLength(1);
  });

  test("activité principale : Fait plein, « Modifier » comme une séance", () => {
    const w = show({ state: "planned", subject: activity });
    expect(full(w).map((b) => b.text())).toEqual(["Fait"]);
    expect(labels(w)).toEqual(["Fait", "Modifier", "Ajouter une note"]);
  });

  test("past planned : Fait plein, la note à part, Modifier à côté", async () => {
    const w = show({ state: "planned", subject: seance }, "past");
    expect(full(w).map((b) => b.text())).toEqual(["Fait"]);
    expect(labels(w)).toEqual(["Renfo A", "Fait", "Modifier", "Ajouter une note"]);
    await full(w)[0]!.trigger("click");
    expect(w.emitted("declare")).toHaveLength(1);
  });

  test("future planned : aucun bouton plein, « Modifier » nommé seul", async () => {
    const w = show({ state: "planned", subject: seance }, "future");
    expect(full(w)).toHaveLength(0);
    expect(labels(w)).toEqual(["Renfo A", "Modifier"]);
    const modify = w.find('[data-testid="card-modify"]');
    await modify.trigger("click");
    expect(w.emitted("modify")).toHaveLength(1);
  });

  test("future activité prévue : Modifier seulement", () => {
    expect(labels(show({ state: "planned", subject: activity }, "future"))).toEqual(["Modifier"]);
  });

  test("past activité prévue : Fait et Modifier", () => {
    const w = show({ state: "planned", subject: activity }, "past");
    expect(full(w).map((b) => b.text())).toEqual(["Fait"]);
    expect(labels(w)).toEqual(["Fait", "Modifier", "Ajouter une note"]);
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

  test("faite avec un choix restant : « Modifier » en bas, note en haut à droite", async () => {
    const w = show({ ...done, declared: true } as Card, "past", { modifiable: true });
    expect(labels(w)).toEqual(["Renfo A", "Faite, modifier", "Modifier", "Ajouter une note"]);
    await w.get('[data-testid="card-modify"]').trigger("click");
    expect(w.emitted("modify")).toHaveLength(1);
  });

  test("past done sans choix restant : l'état ouvre la fiche", async () => {
    const w = show(done, "past");
    expect(labels(w)).toEqual(["Renfo A", "Faite, voir la séance", "Ajouter une note"]);
    await w.get('[data-testid="card-state"]').trigger("click");
    expect(w.emitted("view")).toHaveLength(1);
  });

  test("past stopped : Fait plein, le titre émet view", async () => {
    const stopped: Card = {
      state: "stopped",
      subject: seance,
      entryId: "e",
      minutes: 10,
      done: 3,
      of: 6,
    };
    const w = show(stopped, "past");
    expect(labels(w)).toEqual(["Renfo A", "Fait", "Modifier", "Ajouter une note"]);
    await w.find('[data-testid="card-title"]').trigger("click");
    expect(w.emitted("view")).toHaveLength(1);
  });

  test("stopped sans reprise (passé ou aujourd'hui) : Fait plein, émet declare", async () => {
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
      expect(full(w).map((b) => b.text())).toEqual(["Fait"]);
      await full(w)[0]!.trigger("click");
      expect(w.emitted("declare")).toHaveLength(1);
    }
    // Une autre séance tourne : son « Reprendre » garde le seul bouton plein.
    const other = mount(DayCard, {
      props: { card: stopped, date: "2026-12-01", mode: "today", secondary: true },
    });
    expect(other.findAll('[data-variant="default"]')).toHaveLength(0);
    expect(labels(other)).toContain("Fait");
  });

  test("stopped avec reprise : Reprendre seul plein, pas de Fait", () => {
    const w = show(CARDS[5]!, "today");
    expect(full(w).map((b) => b.text())).toEqual(["Reprendre"]);
    expect(labels(w)).not.toContain("Fait");
  });

  test("dropped : la pastille suit le mode (Pas aujourd'hui, Pas faite, Pas ce jour-là)", () => {
    const line = (m: Mode) => status(show(CARDS[6]!, m))[0];
    expect(line("today")).toBe("Pas aujourd'hui");
    expect(line("past")).toBe("Pas faite");
    expect(line("future")).toBe("Pas ce jour-là");
  });

  test("dropped : état, Modifier et note en past ; état et Modifier en future", () => {
    expect(labels(show(CARDS[6]!, "past"))).toEqual([
      "Renfo A",
      "Pas faite, modifier",
      "Modifier",
      "Ajouter une note",
    ]);
    expect(labels(show(CARDS[6]!, "future"))).toEqual([
      "Renfo A",
      "Pas ce jour-là, modifier",
      "Modifier",
    ]);
  });

  test("empty : note et « + » en past, rien en future", () => {
    expect(labels(show({ state: "empty" }, "past"))).toEqual([
      "Ajouter une séance ou une activité",
      "Ajouter une note",
    ]);
    expect(labels(show({ state: "empty" }, "future"))).toEqual([]);
  });

  test("émet start", async () => {
    const w = show({ state: "planned", subject: seance });
    await w.get('[data-testid="card-open"]').trigger("click");
    expect(w.emitted("start")).toHaveLength(1);
  });
});
