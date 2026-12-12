// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import { Dumbbell } from "@lucide/vue";
import { createMemoryHistory, createRouter } from "vue-router";
import DayRow from "./DayRow.vue";

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: "/s", name: "s", component: { template: "<i/>" } }],
});
const mountRow = (props: Record<string, unknown>) =>
  mount(DayRow, {
    props: {
      title: "Un titre assez long pour passer sur deux lignes",
      icon: Dumbbell,
      done: false,
      canToggle: true,
      ...props,
    },
    global: { plugins: [router] },
  });

test("le titre n'est jamais coupé (pas de truncate)", () => {
  const w = mountRow({ to: { name: "s" } });
  expect(w.html()).not.toContain("truncate");
  // La coupe à deux lignes est sur le texte, pas sur le lien en flex.
  expect(w.get("a").classes()).not.toContain("line-clamp-2");
  expect(w.get("a span").classes()).toContain("line-clamp-2");
});

test("lien seulement avec `to`", () => {
  expect(
    mountRow({ to: { name: "s" } })
      .find("a")
      .exists(),
  ).toBe(true);
  expect(mountRow({}).find("a").exists()).toBe(false);
});

test("bascule absente sans canToggle, émet toggle sinon", async () => {
  expect(mountRow({ canToggle: false }).find("button").exists()).toBe(false);
  const w = mountRow({});
  await w.get("button").trigger("click");
  expect(w.emitted("toggle")).toHaveLength(1);
});

test("ligne de détail (`sub`) sous le titre, seulement si elle est donnée", () => {
  expect(mountRow({}).find("[data-testid=row-sub]").exists()).toBe(false);
  const w = mountRow({ sub: "15 min" });
  expect(w.get("[data-testid=row-sub]").text()).toBe("15 min");
  expect(w.html()).not.toContain("truncate");
});
