import { Competition } from '../types';

/** Used for "spots open" maths when the page doesn't state a team size. */
export const DEFAULT_MAX_TEAM = 4;

export function maxTeamSize(c: Competition): number {
  return c.teamSize?.max ?? DEFAULT_MAX_TEAM;
}

export function teamSizeLabel(c: Competition): string {
  if (!c.teamSize) return 'Not stated';
  const { min, max } = c.teamSize;
  if (max === 1) return 'Solo';
  return min === max ? `Team of ${max}` : `${min}–${max} people`;
}

export function prizeLabel(c: Competition): string {
  return c.prize?.trim() || 'Not stated';
}
