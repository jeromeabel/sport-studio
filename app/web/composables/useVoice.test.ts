// @vitest-environment jsdom
import { effectScope, type EffectScope } from "vue";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useVoice } from "./useVoice";

const FR = { lang: "fr_FR", localService: true, name: "Locale" };
const synth = Object.assign(new EventTarget(), {
  voices: [] as unknown[],
  getVoices: () => synth.voices,
  speak: vi.fn(),
  cancel: vi.fn(),
});
class Utterance {
  voice: unknown = null;
  lang = "";
  onerror: ((e: { error: string }) => void) | null = null;
  constructor(public text: string) {}
}
let scope: EffectScope;
const start = () => {
  scope = effectScope();
  return scope.run(() => useVoice())!;
};
const said = () => synth.speak.mock.calls.map(([u]) => (u as Utterance).text);

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  synth.voices = [FR];
  synth.speak.mockReset();
  synth.cancel.mockReset();
  vi.stubGlobal("speechSynthesis", synth);
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
});
afterEach(() => {
  scope?.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useVoice", () => {
  test("coupée par défaut : rien n'est dit, l'essai parle quand même", () => {
    const v = start();
    expect(v.enabled.value).toBe(false);
    v.say("Squat.");
    expect(said()).toEqual([]);
    v.preview();
    expect(said()).toHaveLength(1);
  });
  test("une annonce coupe la précédente et prend la voix locale", () => {
    const v = start();
    v.enabled.value = true;
    v.say("Un.");
    v.say("Deux.");
    expect(said()).toEqual(["Un.", "Deux."]);
    expect(synth.cancel.mock.invocationCallOrder.at(-1)!).toBeLessThan(
      synth.speak.mock.invocationCallOrder.at(-1)!,
    );
    expect((synth.speak.mock.calls[0]![0] as Utterance).voice).toEqual(FR);
    expect((synth.speak.mock.calls[0]![0] as Utterance).lang).toBe("fr-FR");
  });
  test("voix arrivées après coup : la dernière phrase demandée est dite", () => {
    synth.voices = [];
    const v = start();
    v.enabled.value = true;
    expect(v.status.value).toBe("searching");
    v.say("Un.");
    v.say("Deux.");
    synth.voices = [FR];
    synth.dispatchEvent(new Event("voiceschanged"));
    expect(v.status.value).toBe("ready");
    expect(said()).toEqual(["Deux."]);
  });
  test("tue avant l'arrivée des voix : rien n'est dit ensuite", () => {
    synth.voices = [];
    const v = start();
    v.enabled.value = true;
    v.say("Un.");
    v.hush();
    synth.voices = [FR];
    synth.dispatchEvent(new Event("voiceschanged"));
    expect(said()).toEqual([]);
  });
  test("aucune voix, ou en ligne seulement : absente, jamais de repli en ligne", () => {
    synth.voices = [];
    const none = start();
    vi.advanceTimersByTime(2000);
    expect(none.status.value).toBe("absent");
    scope.stop();
    synth.voices = [{ ...FR, localService: false }];
    const v = start();
    v.enabled.value = true;
    v.say("Un.");
    expect(v.status.value).toBe("absent");
    expect(said()).toEqual([]);
  });
  test("sans synthèse, ou synthèse qui jette : aucune erreur ne sort", () => {
    synth.speak.mockImplementation(() => {
      throw new Error("refus");
    });
    const v = start();
    v.enabled.value = true;
    expect(() => v.say("Un.")).not.toThrow();
    expect(v.failed.value).toBe(true);
    scope.stop();
    vi.unstubAllGlobals();
    expect(start().status.value).toBe("absent");
  });
  test("échec annoncé seulement s'il n'est pas une coupure ; écran quitté : silence", () => {
    const v = start();
    v.preview();
    const u = synth.speak.mock.calls[0]![0] as Utterance;
    u.onerror!({ error: "interrupted" });
    expect(v.failed.value).toBe(false);
    u.onerror!({ error: "not-allowed" });
    expect(v.failed.value).toBe(true);
    synth.cancel.mockReset();
    scope.stop();
    expect(synth.cancel).toHaveBeenCalled();
  });
});
