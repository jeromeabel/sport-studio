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

async function mountSeance(url: string) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => "2026-11-23"; // lundi
  await db.bundle.put({
    id: "current",
    bundle: bundleFixture,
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
});
