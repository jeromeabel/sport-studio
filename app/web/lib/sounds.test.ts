import { describe, expect, test } from "vitest";
import { playSound, SOUND_FAMILIES, SOUNDS, soundLength, type SoundFamily } from "./sounds";

/** Faux contexte audio : retient la hauteur et la fin de chaque oscillateur. */
function fakeCtx() {
  const made: { hz: number; stop: number }[] = [];
  const param = {
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  };
  const ctx = {
    currentTime: 0,
    destination: {},
    createGain: () => ({ gain: param, connect: (x: unknown) => x }),
    createOscillator: () => {
      const o = { hz: 0, stop: 0 };
      made.push(o);
      return {
        type: "sine",
        frequency: {
          set value(v: number) {
            o.hz = v;
          },
        },
        connect: (x: unknown) => x,
        start() {},
        stop: (t: number) => (o.stop = t),
      };
    },
  };
  return { ctx: ctx as unknown as AudioContext, made };
}

describe("sonorités", () => {
  test("même mélodie, trois timbres différents", () => {
    const heard = SOUND_FAMILIES.map(({ id }) => {
      const { ctx, made } = fakeCtx();
      playSound(ctx, "signal", id);
      return made.map((o) => Math.round(o.hz)).join();
    });
    expect(new Set(heard).size).toBe(3);
  });

  test("rien ne sonne après la durée annoncée", () => {
    for (const { id } of SOUND_FAMILIES) {
      for (const name of Object.keys(SOUNDS) as (keyof typeof SOUNDS)[]) {
        const { ctx, made } = fakeCtx();
        playSound(ctx, name, id);
        expect(Math.max(...made.map((o) => o.stop))).toBeCloseTo(soundLength(name, id));
      }
    }
  });

  test("valeur inconnue en mémoire : le bois", () => {
    expect(soundLength("finale", "flûte" as SoundFamily)).toBe(soundLength("finale", "bois"));
  });
});
