import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { UNDO_MS, useUndoStore } from "./undo";

beforeEach(() => {
  setActivePinia(createPinia());
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

test("le bandeau tient 6 s, une nouvelle déclaration remet le délai à zéro", () => {
  const undo = useUndoStore();
  undo.show("a", "Fait");
  vi.advanceTimersByTime(UNDO_MS - 1);
  undo.show("b", "Fait");
  vi.advanceTimersByTime(UNDO_MS - 1);
  expect(undo.current).toEqual({ id: "b", text: "Fait" });
  vi.advanceTimersByTime(1);
  expect(undo.current).toBeNull();
});

test("clear efface tout de suite", () => {
  const undo = useUndoStore();
  undo.show("a", "Fait");
  undo.clear();
  expect(undo.current).toBeNull();
});
