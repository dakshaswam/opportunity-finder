import { Linking, Platform } from 'react-native';

/**
 * "Add to Reminders": a website can't write to Apple Reminders directly, so we hand the
 * reminder to Apple Shortcuts with its documented URL scheme:
 *   shortcuts://run-shortcut?name=UT-Opps-Add&input=text&text=<json>
 * The shortcut (public/UT-Opps-Add.shortcut, installed once) turns that JSON into a
 * reminder: title, alert at the due time (which is the date Reminders shows), notes.
 * Reminders syncs through iCloud, so it shows up on the iPhone too.
 * Not on an Apple device: fall back to a prefilled Google Calendar event.
 * When this runs as the native iPhone app, swap this for expo-calendar's Reminders API.
 */
import { googleCalendarUrl, shortcutUrl, type ReminderPayload } from './reminderPayload';
export { reminderFor, SHORTCUT_FILE, SHORTCUT_NAME, type ReminderPayload } from './reminderPayload';

export function isAppleDevice(): boolean {
  if (Platform.OS === 'ios' || Platform.OS === 'macos') return true;
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  return /Macintosh|Mac OS X|iPhone|iPad|iPod/.test(navigator.userAgent);
}

/** Open the right app. Custom schemes must replace the page URL on web, not open a tab. */
export async function sendReminder(p: ReminderPayload): Promise<void> {
  if (isAppleDevice()) {
    const url = shortcutUrl(p);
    if (Platform.OS === 'web') window.location.href = url;
    else await Linking.openURL(url);
    return;
  }
  await Linking.openURL(googleCalendarUrl(p));
}
