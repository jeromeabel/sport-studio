// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { effectScope } from "vue";
import { studioClock } from "./programme";
import { useStudioToday } from "./useStudioToday";

beforeEach(() => vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] }));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("la date suit minuit après un tic de 60 s", () => {
  const spy = vi.spyOn(studioClock, "today").mockReturnValue("2026-12-06");
  const scope = effectScope();
  const today = scope.run(() => useStudioToday())!;
  expect(today.value).toBe("2026-12-06");
  spy.mockReturnValue("2026-12-07");
  vi.advanceTimersByTime(60_000);
  expect(today.value).toBe("2026-12-07");
  scope.stop();
});
