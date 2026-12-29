// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import PlayerMenu from "./PlayerMenu.vue";

const $ = <T extends HTMLElement>(id: string) => document.querySelector<T>(`[data-testid=${id}]`);
async function open(props: Record<string, unknown> = {}) {
  const w = mount(PlayerMenu, {
    props: {
      open: true,
      label: "Planche",
      note: "",
      redoable: true,
      "onUpdate:open": (o: boolean) => w.setProps({ open: o }),
      ...props,
    },
    attachTo: document.body,
  });
  await flushPromises();
  return w;
}
afterEach(() => {
  document.body.innerHTML = "";
});

describe("PlayerMenu", () => {
  test("nom de l'exercice, puis les gestes en rangées", async () => {
    await open({ note: "Coude" });
    const menu = $("player-menu")!;
    expect(menu.querySelector("h2")!.textContent).toBe("Planche");
    expect([...menu.querySelectorAll("li")].map((l) => l.textContent!.trim())).toEqual([
      "Modifier la note",
      "Refaire l'exercice",
      "Toute la séance",
      "Arrêter la séance",
    ]);
    expect($("menu-close")!.textContent).toContain("Fermer");
  });

  test("dans une phase en tours : « Ajouter un tour »", async () => {
    const w = await open({ rounds: true });
    expect($("menu-round")!.textContent!.trim()).toBe("Ajouter un tour");
    $("menu-round")!.click();
    await flushPromises();
    expect(w.emitted("round")).toHaveLength(1);
    expect(w.props("open")).toBe(false);
  });

  test("la note s'écrit ailleurs : le menu se ferme et le demande", async () => {
    const w = await open();
    expect($("menu-note")!.textContent!.trim()).toBe("Écrire une note");
    $("menu-note")!.click();
    await flushPromises();
    expect(w.emitted("note")).toHaveLength(1);
    expect(w.props("open")).toBe(false);
  });

  test("poignée tirée vers le bas : la feuille se ferme ; un simple tap, non", async () => {
    const w = await open();
    const pull = (type: string, clientY: number) =>
      $("sheet-handle")!.dispatchEvent(new MouseEvent(type, { clientY, bubbles: true }));
    pull("pointerdown", 100);
    pull("pointerup", 110);
    await flushPromises();
    expect(w.props("open")).toBe(true);
    pull("pointerdown", 100);
    pull("pointerup", 180);
    await flushPromises();
    expect(w.props("open")).toBe(false);
  });
});
