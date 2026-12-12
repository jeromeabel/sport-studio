// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import { Coffee } from "@lucide/vue";
import { createMemoryHistory, createRouter } from "vue-router";
import PauseLine from "./PauseLine.vue";

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: "/s", name: "s", component: { template: "<i/>" } }],
});
const mountLine = (interactive: boolean) =>
  mount(PauseLine, {
    props: {
      title: "Bureau",
      icon: Coffee,
      label: "1 aujourd'hui",
      interactive,
      to: { name: "s" },
    },
    global: { plugins: [router] },
  });

test("titre-lien, compte en texte, « Fait » émet done", async () => {
  const w = mountLine(true);
  // Lot 14a : le lien porte le titre et la ligne de détail (rangée à contour).
  expect(w.get("a span").text()).toBe("Bureau");
  expect(w.get("[data-testid=row-sub]").text()).toBe("1 aujourd'hui");
  expect(w.text()).toContain("1 aujourd'hui");
  await w.get("button").trigger("click");
  expect(w.emitted("done")).toHaveLength(1);
});

test("non interactive : aucun bouton", () => {
  expect(mountLine(false).find("button").exists()).toBe(false);
});

test("le titre-lien a une zone de toucher de 48 px de haut", () => {
  expect(mountLine(false).get("a").classes()).toContain("min-h-12");
});
