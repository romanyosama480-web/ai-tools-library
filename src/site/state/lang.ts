import { useEffect, useReducer } from 'react';

/* The language the account layer settled on (the owner's default for a new visitor, or the
   visitor's own choice), shared with the library layer. Without this, the two halves of the
   app could disagree: an English gate with an Arabic navigation. */

type Lang = 'ar' | 'en';
let current: Lang | null = null;
const subs = new Set<() => void>();

export const setAppLang = (l: Lang) => {
  if (l === current) return;
  current = l;
  subs.forEach((f) => f());
};

export const getAppLang = (): Lang | null => current;

export function useAppLang(): Lang | null {
  const [, force] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    subs.add(force);
    return () => {
      subs.delete(force);
    };
  }, []);
  return current;
}
