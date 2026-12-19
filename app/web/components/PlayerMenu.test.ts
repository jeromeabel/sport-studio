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
async function write(text: string) {
  const area = $<HTMLTextAreaElement>("menu-note")!;
  area.value = text;
  area.dispatchEvent(new Event("input"));
  await flushPromises();
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("PlayerMenu", () => {
  test("nom de l'exercice, sa note, puis les gestes en rangées", async () => {
    await open({ note: "Coude" });
    const menu = $("player-menu")!;
    expect(menu.querySelector("h2")!.textContent).toBe("Planche");
    expect($<HTMLTextAreaElement>("menu-note")!.value).toBe("Coude");
    expect([...menu.querySelectorAll("li")].map((l) => l.textContent!.trim())).toEqual([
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

  test("la note part à la fermeture, une seule fois, et seulement si elle a changé", async () => {
    const w = await open({ note: "Coude" });
    await write(" Coude bas ");
    $("menu-close")!.click();
    await flushPromises();
    expect(w.emitted("note")).toEqual([["Coude bas"]]);
    const same = await open({ note: "Coude" });
    $("menu-close")!.click();
    await flushPromises();
    expect(same.emitted("note")).toBeUndefined();
  });

  test("un choix : la note part avant lui", async () => {
    const order: string[] = [];
    await open({ onNote: () => order.push("note"), onStop: () => order.push("stop") });
    await write("Dur");
    $("menu-stop")!.click();
    await flushPromises();
    expect(order).toEqual(["note", "stop"]);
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
