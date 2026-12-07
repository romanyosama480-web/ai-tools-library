import { useEffect, useReducer } from 'react';

/* The undo toast belongs to the library, where a change is something the visitor made to their
   own copy. While the sign-in gate is up there is nothing of theirs to undo, so the gate tells
   the store to keep the toast away, in either language. */

let up = false;
const subs = new Set<() => void>();

export const setGateUp = (v: boolean) => {
  if (v === up) return;
  up = v;
  subs.forEach((f) => f());
};

export function useGateUp(): boolean {
  const [, force] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    subs.add(force);
    return () => {
      subs.delete(force);
    };
  }, []);
  return up;
}
