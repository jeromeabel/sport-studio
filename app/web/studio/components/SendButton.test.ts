// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { StudioState } from "../api";
import { useProgrammeDrafts } from "../programme-drafts";
import { useStudioStore } from "../store";
import SendButton from "./SendButton.vue";

const api = vi.hoisted(() => ({ getState: vi.fn(), sendToPhone: vi.fn(), saveNote: vi.fn() }));
vi.mock("../api", async (original) => ({ ...(await original<object>()), ...api }));

const PATH = "data/programmes/plan-a.md";
const state = (unsent: number | null) =>
  ({
    unsent,
    studio: {
      exercises: [],
      seances: [],
      conseils: [],
      reperes: [],
      programmes: [
        {
          slug: "plan-a",
          name: "Plan A",
          start: "2026-11-30",
          weeks: 3,
          goal: "But",
          rules: [],
          blocks: [{ weeks: 3, days: {}, changes: [] }],
          notes: "",
        },
      ],
    },
    versions: { [PATH]: "v1" },
    comments: {},
    invalid: [],
    errors: [],
    propositions: [],
  }) as unknown as StudioState;

const open = (unsent: number | null) => {
  useStudioStore().apply(state(unsent));
  const w = mount(SendButton, { global: { stubs: { RouterLink: true } } });
  return w.get("[data-testid=send]");
};

beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
  api.getState.mockResolvedValue({ ok: true, data: state(0) });
  api.sendToPhone.mockResolvedValue({ ok: true, data: { code: "sent", published: true } });
});

describe("texte du bouton", () => {
  test.each([
    [null, "Envoyer au téléphone"],
    [0, "Téléphone à jour"],
    [1, "Envoyer au téléphone · 1 changement"],
    [3, "Envoyer au téléphone · 3 changements"],
  ])("%s", (n, text) => {
    expect(open(n).text()).toBe(text);
  });

  test("« Téléphone à jour » se touche encore pour renvoyer", async () => {
    await open(0).trigger("click");
    expect(api.sendToPhone).toHaveBeenCalledOnce();
  });

  test("après l'envoi, le compte est relu", async () => {
    const b = open(2);
    api.getState.mockResolvedValue({ ok: true, data: state(0) });
    await b.trigger("click");
    await flushPromises();
    expect(b.text()).toBe("Téléphone à jour");
  });

  test("plein sur la page Plan seulement", async () => {
    const b = open(2);
    expect(b.attributes("data-variant")).toBe("outline");
    useProgrammeDrafts().live = true;
    await flushPromises();
    expect(b.attributes("data-variant")).toBe("default");
  });
});

describe("page Plan", () => {
  test("le clic attend l'écriture en attente, sans question", async () => {
    const b = open(1);
    const drafts = useProgrammeDrafts();
    drafts.live = true;
    drafts.open("plan-a");
    drafts.edit((d) => ({ ...d, name: "Plan B" }));
    let done!: (v: unknown) => void;
    api.saveNote.mockReturnValue(new Promise((r) => (done = r)));
    await b.trigger("click");
    await flushPromises();
    expect(api.saveNote).toHaveBeenCalledOnce();
    expect(api.sendToPhone).not.toHaveBeenCalled();
    const next = state(2);
    next.studio.programmes[0]!.name = "Plan B";
    done({ ok: true, data: next });
    await flushPromises();
    expect(api.sendToPhone).toHaveBeenCalledOnce();
  });
});
