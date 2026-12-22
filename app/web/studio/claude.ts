import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { askClaude, type ClaudeLine } from "./api";

export type Message = {
  id: number;
  who: "moi" | "claude";
  text: string;
  /** Ce que Claude fait en ce moment (« Lit une séance »). */
  step?: string;
  error?: string;
  stopped?: boolean;
};

/**
 * Discussion avec Claude : gardée d'un écran à l'autre, jamais écrite dans le navigateur ni dans
 * une note. Recharger la page la vide.
 */
export const useClaude = defineStore("studio-claude", () => {
  const messages = ref<Message[]>([]);
  const question = ref("");
  /** « Avec mon profil et ma santé » : coché par l'utilisateur, jamais retenu. */
  const profil = ref(false);
  /** Le profil a été lu dans cette conversation : on ne peut plus le retirer. */
  const shared = ref(false);
  const session = ref<string | undefined>();
  const stopper = ref<AbortController | null>(null);
  const busy = computed(() => stopper.value !== null);
  let next = 1;

  async function ask(text: string, screen: string): Promise<void> {
    const asked = text.trim();
    if (!asked || busy.value) return;
    const control = new AbortController();
    stopper.value = control;
    question.value = "";
    messages.value.push({ id: next++, who: "moi", text: asked });
    messages.value.push({ id: next++, who: "claude", text: "" });
    const answer = messages.value.at(-1)!;
    const withProfil = profil.value || shared.value;
    if (withProfil) shared.value = true;
    const say = (line: ClaudeLine): void => {
      // Arrêtée ou effacée : ce qui arrive encore ne compte plus.
      if (stopper.value !== control) return;
      if ("text" in line) {
        answer.text += line.text;
        if (line.text.trim()) answer.step = undefined;
      } else if ("step" in line) answer.step = line.step;
      else if ("error" in line) answer.error = line.error;
      else session.value = line.session;
    };
    await askClaude(
      {
        question: asked,
        screen,
        profil: withProfil,
        ...(session.value ? { session: session.value } : {}),
      },
      say,
      control.signal,
    );
    if (stopper.value !== control) return;
    answer.step = undefined;
    if (!answer.text.trim() && !answer.error) answer.error = "Claude n'a rien répondu.";
    // Question refusée : elle revient dans le champ, sauf si on écrit déjà autre chose.
    if (answer.error && !answer.text && !question.value) question.value = asked;
    stopper.value = null;
  }

  function stop(): void {
    if (!stopper.value) return;
    const answer = messages.value.at(-1);
    if (answer) {
      answer.stopped = true;
      answer.step = undefined;
    }
    const control = stopper.value;
    stopper.value = null;
    control.abort();
  }

  function clear(): void {
    stop();
    messages.value = [];
    session.value = undefined;
    profil.value = false;
    shared.value = false;
  }

  return { messages, question, profil, shared, busy, session, ask, stop, clear };
});
