// @vitest-environment jsdom
import { nextTick } from "vue";
import { beforeEach, describe, expect, test } from "vitest";
import { useFavorites } from "./useFavorites";

describe("useFavorites", () => {
  beforeEach(() => localStorage.clear());

  test("bascule et persiste dans localStorage[favoris]", async () => {
    const f = useFavorites();
    expect(f.isFavorite("renfo")).toBe(false);
    f.toggle("renfo");
    expect(f.isFavorite("renfo")).toBe(true);
    await nextTick();
    expect(JSON.parse(localStorage.getItem("favoris")!)).toEqual(["renfo"]);
    f.toggle("renfo");
    expect(f.favorites.value).toEqual([]);
    await nextTick();
    expect(JSON.parse(localStorage.getItem("favoris")!)).toEqual([]);
  });

  test("relit la liste enregistrée", () => {
    localStorage.setItem("favoris", JSON.stringify(["mixte"]));
    expect(useFavorites().isFavorite("mixte")).toBe(true);
  });
});
