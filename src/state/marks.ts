import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Your own notes on a listing, kept on this device:
 *   dismissed: "doesn't fit me" (card grayed out, text struck through)
 *   entered:   added to Apple Reminders as "Fill out X" (card turns blue); see reminderFlow.ts
 * After the sign-in step these move to a Supabase table keyed by user, so they follow you
 * across devices; the shape stays the same.
 */
export type Mark = 'dismissed' | 'entered';
export type Marks = Record<string, Mark>;

const KEY = 'ut-opps:marks:v1';

export function useMarks() {
  const [marks, setMarks] = useState<Marks>({});
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) setMarks((m) => ({ ...JSON.parse(raw), ...m }));
      })
      .catch(() => {})
      .finally(() => {
        loaded.current = true;
      });
  }, []);

  useEffect(() => {
    if (!loaded.current) return; // don't overwrite saved marks with the empty initial state
    AsyncStorage.setItem(KEY, JSON.stringify(marks)).catch(() => {});
  }, [marks]);

  /** Same action again undoes it; the other action switches. */
  const toggleMark = useCallback((id: string, mark: Mark) => {
    setMarks((m) => {
      const next = { ...m };
      if (next[id] === mark) delete next[id];
      else next[id] = mark;
      return next;
    });
  }, []);

  return { marks, toggleMark };
}
