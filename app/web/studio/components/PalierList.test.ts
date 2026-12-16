// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import type { Exercise } from "../../../domain/schema";
import PalierList from "./PalierList.vue";

const exo = {
  slug: "pompe",
  name: "Pompe",
  private: false,
  postures: [{ image: "pompe.png", label: "bas" }],
} as unknown as Exercise;

const make = () =>
  mount(PalierList, {
    props: {
      exercises: [exo],
      numeric: false,
      locked: 0,
      paliers: ["a", "b"],
      images: [null, null],
      "onUpdate:paliers": () => {},
      "onUpdate:images": () => {},
    },
  });

describe("PalierList", () => {
  test("choisir une image du catalogue, puis « Texte seul »", async () => {
    const w = make();
    await w.find("[data-image-pick='0']").trigger("click");
    await w.find("[data-image='pompe.png']").trigger("click");
    expect(w.emitted("update:images")?.at(-1)).toEqual([["pompe.png", null]]);
    await w.setProps({ images: ["pompe.png", null] });
    expect(w.find("img[alt='Image du palier 1']").attributes("src")).toBe(
      "/api/studio/image/public/pompe.png",
    );
    await w.find("[data-image-clear='0']").trigger("click");
    expect(w.emitted("update:images")?.at(-1)).toEqual([[null, null]]);
  });

  test("retirer garde textes et images alignés", async () => {
    const w = make();
    await w.setProps({ images: ["pompe.png", null] });
    await w.find("[aria-label='Retirer 1']").trigger("click");
    expect(w.emitted("update:paliers")?.at(-1)).toEqual([["b"]]);
    expect(w.emitted("update:images")?.at(-1)).toEqual([[null]]);
  });
});
