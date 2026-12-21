// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { createMemoryHistory } from "vue-router";
import { expect, test } from "vitest";
import { makeRouter } from "../router";
import DayHead from "./DayHead.vue";

async function mountHead(date: string, today: string) {
  const router = makeRouter(createMemoryHistory());
  await router.push("/parametres");
  await router.isReady();
  return mount(DayHead, { props: { date, today }, global: { plugins: [router] } });
}

test("lien rond « Calendrier » vers le mois du jour affiché", async () => {
  const w = await mountHead("2026-12-02", "2026-12-02");
  const link = w.get("[data-testid=to-calendar]");
  expect(link.attributes("href")).toBe("/calendrier?mois=2026-12");
  expect(link.attributes("aria-label")).toBe("Calendrier");
  expect(link.classes()).toEqual(expect.arrayContaining(["size-12", "rounded-full"]));
  expect(link.find("svg").exists()).toBe(true);
});

test("un autre jour : le mois de ce jour, jamais de ‹", async () => {
  const w = await mountHead("2027-01-03", "2026-12-30");
  expect(w.get("[data-testid=to-calendar]").attributes("href")).toBe("/calendrier?mois=2027-01");
  expect(w.find("[data-testid=back]").exists()).toBe(false);
});
