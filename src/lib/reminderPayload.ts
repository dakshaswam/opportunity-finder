/** Reminder text and links, no React Native imports (so tests can run it). See reminders.ts. */
// Must match the installed shortcut's name, which Shortcuts takes from the file name.
export const SHORTCUT_NAME = 'UT-Opps-Add';
export const SHORTCUT_FILE = '/UT-Opps-Add.shortcut';

type Listing = { name: string; host: string; deadline: string | null; applyUrl?: string | null; sourceUrl: string };
export type ReminderPayload = { title: string; due: string; notes: string; dueDate: Date };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "January 29, 2027 at 9:00 AM": the format Shortcuts reliably reads as a date. */
function spoken(d: Date): string {
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} at 9:00 AM`;
}

export function reminderFor(l: Listing, now = new Date()): ReminderPayload {
  const link = l.applyUrl || l.sourceUrl;
  if (l.deadline) {
    const [y, m, d] = l.deadline.split('-').map(Number);
    const due = new Date(y, m - 1, d, 9, 0, 0); // 9am on the deadline day, local time
    return { title: `Fill out ${l.name}`, due: spoken(due), dueDate: due, notes: `${l.host}\n${link}\nAdded from UT Opps` };
  }
  // No deadline yet: don't invent one. Remind to check back in a week instead.
  const check = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, 9, 0, 0);
  return {
    title: `Check deadline: ${l.name}`,
    due: spoken(check),
    dueDate: check,
    notes: `${l.host}\nDeadline not announced yet when you added this.\n${link}\nAdded from UT Opps`,
  };
}

export function shortcutUrl(p: ReminderPayload): string {
  const text = JSON.stringify({ title: p.title, due: p.due, notes: p.notes });
  return `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}&input=text&text=${encodeURIComponent(text)}`;
}

const gcalDate = (d: Date) =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

export function googleCalendarUrl(p: ReminderPayload): string {
  const next = new Date(p.dueDate.getFullYear(), p.dueDate.getMonth(), p.dueDate.getDate() + 1);
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: p.title,
    dates: `${gcalDate(p.dueDate)}/${gcalDate(next)}`, // all-day on the due date
    details: p.notes,
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

