import { useSyncExternalStore } from 'react';

/** Store mínimo e tipado compatível com React 18/19 (useSyncExternalStore). */
export function createStore<S>(initial: S) {
  let state = initial;
  const listeners = new Set<() => void>();

  const get = () => state;
  const set = (next: S | ((prev: S) => S)) => {
    const value = typeof next === 'function' ? (next as (p: S) => S)(state) : next;
    if (Object.is(value, state)) return;
    state = value;
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };

  function useStore(): S;
  function useStore<T>(selector: (s: S) => T): T;
  function useStore<T>(selector?: (s: S) => T) {
    const sel = selector ?? ((s: S) => s as unknown as T);
    return useSyncExternalStore(subscribe, () => sel(state), () => sel(state));
  }

  return { get, set, subscribe, useStore };
}
