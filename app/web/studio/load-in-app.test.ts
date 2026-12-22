// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";

const m = vi.hoisted(() => ({
  compile: vi.fn(),
  getBundle: vi.fn(),
  importBundle: vi.fn(),
  current: vi.fn(),
}));
vi.mock("./api", () => ({ compile: m.compile, getBundle: m.getBundle }));
vi.mock("../db", () => ({ importBundle: m.importBundle }));
vi.mock("../stores/app", () => ({
  appDeps: { db: { bundle: { get: m.current } }, today: () => "2026-01-05" },
}));
const { loadInApp } = await import("./load-in-app");

beforeEach(() => {
  vi.resetAllMocks();
  m.compile.mockResolvedValue({ ok: true, data: { path: "b.zip", bytes: 1 } });
  m.getBundle.mockResolvedValue({
    ok: true,
    data: { arrayBuffer: () => Promise.resolve(new Uint8Array([1, 2]).buffer) },
  });
  m.importBundle.mockResolvedValue({ ok: true, summary: "ok" });
  m.current.mockResolvedValue({ importedAt: "2026-01-05" });
});

test("prépare, télécharge, importe", async () => {
  expect(await loadInApp()).toEqual({ ok: true, text: "Bundle du 05/01/2026 chargé ici" });
  expect(m.importBundle.mock.calls[0]![1]).toEqual(new Uint8Array([1, 2]));
});

test("note en erreur : rien n'est importé, les raisons remontent", async () => {
  m.compile.mockResolvedValue({ ok: false, status: 422, error: "refusé", errors: ["dose vide"] });
  expect(await loadInApp()).toEqual({ ok: false, lines: ["dose vide"] });
  expect(m.importBundle).not.toHaveBeenCalled();
});

test("bundle refusé ou panne : message, jamais d'exception", async () => {
  m.importBundle.mockResolvedValueOnce({ ok: false, errors: ["format"] });
  expect(await loadInApp()).toEqual({ ok: false, lines: ["format"] });
  m.getBundle.mockRejectedValueOnce(new Error("coupé"));
  expect(await loadInApp()).toEqual({ ok: false, lines: ["coupé"] });
});
