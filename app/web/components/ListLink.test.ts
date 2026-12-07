// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { Dumbbell } from "@lucide/vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { expect, test } from "vitest";
import ListLink from "./ListLink.vue";

async function mountLink(props: InstanceType<typeof ListLink>["$props"]) {
  const stub = { template: "<i />" };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: stub },
      { path: "/donnees", name: "donnees", component: stub },
    ],
  });
  await router.push("/");
  const w = mount(ListLink, { props, global: { plugins: [router] } });
  await flushPromises();
  return w;
}

test("rend un lien vers to, le titre entier, le sous-titre, un chevron décoratif", async () => {
  const w = await mountLink({
    to: { name: "donnees" },
    title: "Un titre de séance assez long pour ne pas être coupé",
    sub: "Sous-titre",
    icon: Dumbbell,
  });
  const a = w.get("a");
  expect(a.attributes("href")).toBe("/donnees");
  expect(a.text()).toContain("Un titre de séance assez long pour ne pas être coupé");
  expect(a.text()).toContain("Sous-titre");
  const svgs = a.findAll("svg");
  expect(svgs.length).toBe(2);
  expect(svgs.every((s) => s.attributes("aria-hidden") === "true")).toBe(true);
  expect(svgs[svgs.length - 1]!.classes()).toContain("size-5");
  expect(a.classes()).toEqual(expect.arrayContaining(["bg-surface", "rounded-2xl", "min-h-12"]));
});

test("le titre n'a pas la classe truncate", async () => {
  const w = await mountLink({ to: "/donnees", title: "Titre" });
  expect(w.find(".truncate").exists()).toBe(false);
  expect(w.findAll("svg").length).toBe(1);
});
