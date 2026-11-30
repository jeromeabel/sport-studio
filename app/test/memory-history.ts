import { createMemoryHistory, type RouterHistory } from "vue-router";

/**
 * `createMemoryHistory` ne tient pas `state.back` (toujours `{}`) : on le recalcule ici,
 * comme `createWebHistory`, pour tester le retour selon l'historique.
 */
export function createTrackedHistory(): RouterHistory {
  const base = createMemoryHistory();
  const stack: string[] = [base.location];
  let pos = 0;
  base.listen((to, _from, info) => {
    if (info.type === "pop") pos = Math.max(0, Math.min(pos + info.delta, stack.length - 1));
    void to;
  });
  return {
    get location() {
      return base.location;
    },
    get state() {
      return { back: pos > 0 ? (stack[pos - 1] ?? null) : null };
    },
    base: base.base,
    createHref: base.createHref,
    push(to, data) {
      stack.splice(pos + 1);
      stack.push(to);
      pos++;
      base.push(to, data);
    },
    replace(to, data) {
      stack[pos] = to;
      base.replace(to, data);
    },
    go: base.go,
    listen: base.listen,
    destroy: base.destroy,
  };
}
