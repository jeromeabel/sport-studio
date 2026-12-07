// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { ref } from "vue";
import { describe, expect, test } from "vitest";
import { bundleFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { appDeps, useAppStore } from "../stores/app";
import { useWeekStrip } from "./useWeekStrip";

async function setup(today: string) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => today;
  await db.bundle.put({
    id: "current",
    bundle: bundleFixture,
    importedAt: "2026-11-01T08:00:00.000Z",
  });
  setActivePinia(createPinia());
  await useAppStore().load();
  await flushPromises();
}

describe("useWeekStrip", () => {
  test("sept jours, lundi d'abord, pour une date hors programme : marques none", async () => {
    await setup("2026-12-02");
    const days = useWeekStrip("2000-01-05");
    expect(days.value).toHaveLength(7);
    expect(days.value[0]).toMatchObject({ key: "lun", date: "2000-01-03", num: 3, letter: "l" });
    expect(days.value[6]).toMatchObject({ key: "dim", date: "2000-01-09" });
    expect(days.value.every((d) => d.mark === "none" && !d.isToday)).toBe(true);
  });

  test("suit la date et marque aujourd'hui", async () => {
    await setup("2026-12-02");
    const date = ref("2026-12-03");
    const days = useWeekStrip(date);
    expect(days.value.find((d) => d.isToday)?.date).toBe("2026-12-02");
    date.value = "2026-12-14";
    expect(days.value[0]!.date).toBe("2026-12-14");
    expect(days.value.some((d) => d.isToday)).toBe(false);
  });

  test("date invalide : aucune bande, pas d'erreur", async () => {
    await setup("2026-12-02");
    expect(useWeekStrip("undefined").value).toEqual([]);
  });
});
