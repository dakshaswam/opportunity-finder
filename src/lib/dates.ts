/** Accepts YYYY-MM-DD (treated as local end-of-day) or a full ISO timestamp. */
function toDate(iso: string, endOfDay = false): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return new Date(`${iso}T${endOfDay ? '23:59:59' : '12:00:00'}`);
  return new Date(iso);
}

export function daysUntil(isoDate: string): number {
  return Math.ceil((toDate(isoDate, true).getTime() - Date.now()) / 86_400_000);
}

export function isOpen(deadline: string | null): boolean {
  return deadline === null || daysUntil(deadline) >= 0;
}

export function formatDate(isoDate: string | null): string {
  if (!isoDate) return 'Not announced';
  return toDate(isoDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function shortDate(isoDate: string): string {
  return toDate(isoDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Always a countdown: "54 days left", "Closed", "Not announced". */
export function daysLeftLabel(isoDate: string | null): string {
  if (!isoDate) return 'Not announced';
  const d = daysUntil(isoDate);
  if (d < 0) return 'Closed';
  if (d === 0) return 'Due today';
  return d === 1 ? '1 day left' : `${d} days left`;
}

export function deadlineLabel(isoDate: string | null): string {
  if (!isoDate) return 'Deadline TBA';
  const d = daysUntil(isoDate);
  if (d < 0) return 'Closed';
  if (d === 0) return 'Due today';
  if (d === 1) return '1 day left';
  if (d <= 30) return `${d} days left`;
  return `Due ${shortDate(isoDate)}`;
}

/** "3h ago", "2d ago": for "last verified" and "updated" labels. */
export function timeAgo(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - toDate(iso).getTime()) / 60_000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export type DeadlineBucket = 'week' | 'month' | 'later' | 'tba';

export function deadlineBucket(deadline: string | null): DeadlineBucket {
  if (!deadline) return 'tba';
  const d = daysUntil(deadline);
  if (d <= 7) return 'week';
  if (d <= 31) return 'month';
  return 'later';
}
