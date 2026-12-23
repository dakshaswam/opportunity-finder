import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isAppleDevice, reminderFor, sendReminder, type ReminderPayload } from '../lib/reminders';
import type { Mark, Marks } from './marks';

type Listing = Parameters<typeof reminderFor>[0] & { id: string };
const SETUP_KEY = 'ut-opps:shortcut-installed:v1';

/**
 * Right-click / long-press / "Add to Reminders":
 *   not in Reminders yet → create the reminder, mark the card blue
 *   already marked       → just unmark (the reminder itself stays in Reminders)
 * On an Apple device the first time, ask to install the shortcut before sending.
 */
export function useReminderFlow(marks: Marks, toggleMark: (id: string, m: Mark) => void) {
  const [setupDone, setSetupDone] = useState(false);
  const [pending, setPending] = useState<Listing | null>(null);
  /** The reminder just handed to Shortcuts, shown in a short confirmation bar (with "try again"). */
  const [lastSent, setLastSent] = useState<ReminderPayload | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showSent = useCallback((p: ReminderPayload | null) => {
    if (timer.current) clearTimeout(timer.current);
    setLastSent(p);
    if (p) timer.current = setTimeout(() => setLastSent(null), 12000);
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(SETUP_KEY)
      .then((v) => setSetupDone(v === 'yes'))
      .catch(() => {});
  }, []);

  const send = useCallback(
    (l: Listing) => {
      toggleMark(l.id, 'entered');
      const p = reminderFor(l);
      sendReminder(p).catch(() => {});
      if (isAppleDevice()) showSent(p);
    },
    [toggleMark, showSent],
  );

  const addToReminders = useCallback(
    (l: Listing) => {
      if (marks[l.id] === 'entered') return toggleMark(l.id, 'entered');
      if (isAppleDevice() && !setupDone) return setPending(l);
      send(l);
    },
    [marks, setupDone, send, toggleMark],
  );

  /** From the setup card: "It's installed" → remember, then send the waiting reminder. */
  const confirmSetup = useCallback(() => {
    setSetupDone(true);
    AsyncStorage.setItem(SETUP_KEY, 'yes').catch(() => {});
    if (pending) send(pending);
    setPending(null);
  }, [pending, send]);

  return {
    addToReminders,
    pendingSetup: pending,
    confirmSetup,
    cancelSetup: () => setPending(null),
    lastSent,
    resend: (p: ReminderPayload) => {
      sendReminder(p).catch(() => {});
      showSent(p);
    },
    dismissSent: () => showSent(null),
  };
}
