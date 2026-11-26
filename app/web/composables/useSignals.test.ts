// @vitest-environment jsdom
import { effectScope } from "vue";
import { afterEach, expect, test, vi } from "vitest";
import { useSignals } from "./useSignals";

afterEach(() => vi.unstubAllGlobals());

test("l'AudioContext est fermé quand le lecteur se démonte", () => {
  const close = vi.fn(() => Promise.resolve());
  class FakeCtx {
    state = "running";
    close = close;
    resume = () => Promise.resolve();
  }
  vi.stubGlobal("AudioContext", FakeCtx);
  const scope = effectScope();
  const s = scope.run(() => useSignals())!;
  s.unlock();
  expect(close).not.toHaveBeenCalled();
  scope.stop();
  expect(close).toHaveBeenCalledTimes(1);
});
