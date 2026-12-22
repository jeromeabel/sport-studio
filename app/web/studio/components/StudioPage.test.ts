// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import { createMemoryHistory, createRouter } from "vue-router";
import StudioPage from "./StudioPage.vue";

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: "/:p(.*)*", component: { template: "<div />" } }],
});

describe("StudioPage", () => {
  test("fil, titre, résumé, contenu, aside et barre", () => {
    const w = mount(StudioPage, {
      props: {
        crumbs: [{ label: "Séances", to: "/studio/seances" }, { label: "Gainage" }],
        title: "Gainage",
        summary: "6 exercices",
      },
      slots: { default: "<p>contenu</p>", aside: "<p>aperçu</p>", bar: "<p>barre</p>" },
      global: { plugins: [router] },
    });
    expect(w.find("h1").text()).toBe("Gainage");
    expect(w.find('nav[aria-label="Fil d\'Ariane"] a[href="/studio/seances"]').text()).toBe(
      "Séances",
    );
    expect(w.find('nav[aria-label="Fil d\'Ariane"] [aria-current="page"]').text()).toBe("Gainage");
    expect(w.text()).toContain("6 exercices");
    expect(w.find("main").text()).toContain("contenu");
    expect(w.find("main").text()).toContain("barre");
    expect(w.find("aside").text()).toContain("aperçu");
  });

  test("sans aside ni fil : pas de colonne ni de nav", () => {
    const w = mount(StudioPage, { props: { title: "Exercices" }, global: { plugins: [router] } });
    expect(w.find("aside").exists()).toBe(false);
    expect(w.find("nav").exists()).toBe(false);
  });

  test("le défilement vers un champ réserve la hauteur de la barre : sur l'aside, pas sur main", () => {
    const w = mount(StudioPage, {
      props: { title: "Gainage" },
      slots: { default: "<p>contenu</p>", aside: "<p>aperçu</p>" },
      global: { plugins: [router] },
    });
    expect(w.find("aside").classes()).toContain("scroll-pb-24");
    expect(w.find("main").classes()).not.toContain("scroll-pb-24");
  });

  test("au centre du bureau : pas d'aperçu à côté, et la page défile elle-même", () => {
    const w = mount(StudioPage, {
      props: { title: "Planche" },
      slots: { default: "<p>contenu</p>", aside: "<p>aperçu</p>" },
      global: { plugins: [router], provide: { studioInDesk: true } },
    });
    expect(w.find("aside").exists()).toBe(false);
    expect(w.find("main").exists()).toBe(false);
    expect(w.classes()).toContain("overflow-y-auto");
    expect(w.text()).toContain("contenu");
  });
});
