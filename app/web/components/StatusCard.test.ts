// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import StatusCard from "./StatusCard.vue";

const kinds = ["error", "warning", "success", "info"] as const;

test.each(kinds)(
  "%s : icône, titre et texte, bord gauche de 4 px à la teinte du statut",
  (kind) => {
    const w = mount(StatusCard, { props: { kind, title: "Titre" }, slots: { default: "Détail" } });
    expect(w.attributes("data-kind")).toBe(kind);
    expect(w.find("svg").exists()).toBe(true);
    expect(w.text()).toContain("Titre");
    expect(w.text()).toContain("Détail");
    expect(w.classes()).toContain("border-l-4");
    expect(w.classes().join(" ")).toContain(`border-status-${kind}`);
  },
);

test("erreur et avertissement : role alert ; réussite et information : role status", () => {
  const role = (kind: (typeof kinds)[number]) =>
    mount(StatusCard, { props: { kind, title: "T" } }).attributes("role");
  expect(role("error")).toBe("alert");
  expect(role("warning")).toBe("alert");
  expect(role("success")).toBe("status");
  expect(role("info")).toBe("status");
});

test("sans texte : le titre seul", () => {
  const w = mount(StatusCard, { props: { kind: "info", title: "Seul" } });
  expect(w.text()).toBe("Seul");
});
