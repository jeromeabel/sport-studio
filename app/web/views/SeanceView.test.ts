// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { describe, expect, test } from "vitest";
import { createMemoryHistory } from "vue-router";
import { bundleFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import SeanceView from "./SeanceView.vue";

const conseil = (id: string, source: "moi" | "soignant" | "coach", date: string) => ({
  id,
  source,
  date,
  anchor: { seance: "renfo" },
  text: `texte ${id}`,
});

async function mountSeance(url: string, conseils: (typeof bundleFixture)["conseils"] = []) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => "2026-11-23"; // lundi
  await db.bundle.put({
    id: "current",
    bundle: { ...bundleFixture, conseils },
    importedAt: "2026-11-01T08:00:00.000Z",
  });
  setActivePinia(createPinia());
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push(url);
  await router.isReady();
  const w = mount(SeanceView, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

const startButtons = (w: Awaited<ReturnType<typeof mountSeance>>) =>
  w.findAll("button").filter((b) => b.text() === "Commencer");

describe("SeanceView", () => {
  test("lien « Accueil » en tête", async () => {
    const w = await mountSeance("/seance/renfo");
    const back = w.findAll("a")[0]!;
    expect(back.text()).toContain("Accueil");
    expect(back.attributes("href")).toBe("/");
    expect(back.classes()).toContain("min-h-12");
  });

  test("jour affiché = aujourd'hui : Commencer", async () => {
    expect(startButtons(await mountSeance("/seance/renfo?day=lun"))).toHaveLength(1);
    expect(startButtons(await mountSeance("/seance/renfo"))).toHaveLength(1);
  });

  test("autre jour : pas de Commencer (le journal serait daté d'aujourd'hui)", async () => {
    const w = await mountSeance("/seance/renfo?day=mar");
    expect(startButtons(w)).toHaveLength(0);
    expect(w.findAll("[data-size=primary-action]")).toHaveLength(0);
    expect(w.findAll("[data-testid=step]").length).toBeGreaterThan(0);
  });

  test("conseils de séance : trois au plus, avant Commencer", async () => {
    const w = await mountSeance("/seance/renfo?day=lun", [
      conseil("a", "soignant", "2026-11-20"),
      conseil("b", "moi", "2026-11-10"),
      conseil("c", "coach", "2026-11-12"),
      conseil("d", "coach", "2026-11-01"),
      { ...conseil("e", "moi", "2026-11-01"), anchor: { exercice: "pompe" } },
    ]);
    const lines = w.findAll("[data-testid=conseil]");
    expect(lines.map((l) => l.text())).toEqual([
      "Soignant · 20/11 texte a",
      "Moi texte b",
      "Coach texte c",
    ]);
    const html = w.html();
    expect(html.indexOf('data-testid="conseil"')).toBeLessThan(html.indexOf("Commencer"));
  });

  test("réglage « Conseils » coupé : aucune ligne", async () => {
    localStorage.setItem(
      "conseils",
      JSON.stringify({ all: false, moi: true, soignant: true, coach: true }),
    );
    const w = await mountSeance("/seance/renfo?day=lun", [conseil("a", "moi", "2026-11-10")]);
    expect(w.find("[data-testid=conseil]").exists()).toBe(false);
    localStorage.clear();
  });
});
