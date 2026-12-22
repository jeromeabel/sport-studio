// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, it } from "vitest";
import { useColumns } from "../columns";
import StudioColumns from "./StudioColumns.vue";

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
});
const setup = () =>
  mount(StudioColumns, {
    props: { leftLabel: "Séances", rightLabel: "Exercices" },
    slots: { left: "<p>G</p>", centre: "<p>C</p>", right: "<p>D</p>" },
  });

it("règle la largeur au clavier et au double-clic", async () => {
  const w = setup();
  const cols = useColumns();
  const handle = w.get('[data-handle="left"]');
  await handle.trigger("keydown", { key: "ArrowRight" });
  expect(cols.prefs.left).toBe(304);
  await handle.trigger("keydown", { key: "Home" });
  expect(handle.attributes("aria-valuenow")).toBe("220");
  await handle.trigger("dblclick");
  expect(cols.prefs.left).toBe(288);
  await w.get('[data-handle="right"]').trigger("keydown", { key: "ArrowLeft" });
  expect(cols.prefs.right).toBe(388);
});

it("masque une colonne et garde le bouton pour la rouvrir", async () => {
  const w = setup();
  await w.get('[data-toggle="right"]').trigger("click");
  expect(useColumns().fitted.right).toBe(40);
  expect(w.find('[data-handle="right"]').exists()).toBe(false);
  expect(w.get('[data-toggle="right"]').attributes("aria-expanded")).toBe("false");
  await w.get('[data-toggle="right"]').trigger("click");
  expect(useColumns().fitted.right).toBe(372);
});
