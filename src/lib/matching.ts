import { Competition, Profile, Team } from '../types';
import { ROLE_LABELS } from '../labels';
import { maxTeamSize } from './competition';

/**
 * v0 matching: hand-tuned weights, each match explains itself.
 * Later: learn these weights from outcomes (did the team submit? did it place?).
 */

export type TeammateMatch = { student: Profile; score: number; reasons: string[] };
export type TeamMatch = {
  team: Team;
  members: Profile[];
  openSpots: number;
  score: number;
  reasons: string[];
};

export function pairScore(me: Profile, other: Profile): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  // 1. Do they cover skills I don't have? (up to 40)
  const fills = other.skills.filter((s) => !me.skills.includes(s));
  score += Math.min(fills.length, 2) * 20;
  if (fills.length) reasons.push(`Covers ${fills.map((r) => ROLE_LABELS[r]).join(', ')}`);

  // 2. Same goal? A "win" person paired with an "experience" person tends to go badly. (25)
  if (other.commitment === me.commitment) {
    score += 25;
    reasons.push(me.commitment === 'win' ? 'Also wants to win' : 'Also here for the experience');
  }

  // 3. Similar time available (up to 15)
  const gap = Math.abs(me.hoursPerWeek - other.hoursPerWeek);
  score += Math.max(0, 15 - gap * 1.5);
  if (gap <= 3) reasons.push(`Similar time (~${other.hoursPerWeek} hrs/wk)`);

  // 4. Different major, a different angle on the pitch (10)
  if (other.major.toLowerCase() !== me.major.toLowerCase()) {
    score += 10;
    reasons.push(other.major);
  }

  // 5. Same year: schedules and recruiting timelines line up (5)
  if (other.year === me.year) score += 5;

  return { score: Math.round(Math.min(score, 100)), reasons };
}

/** Rank solo students who are interested in the same competition. */
export function rankTeammates(me: Profile, pool: Profile[]): TeammateMatch[] {
  return pool
    .filter((p) => p.id !== me.id)
    .map((p) => ({ student: p, ...pairScore(me, p) }))
    .sort((a, b) => b.score - a.score);
}

/** Rank existing teams with open spots ("we have 2, need 2 more"). */
export function rankTeams(
  me: Profile,
  teams: Team[],
  comp: Competition,
  getPerson: (id: string) => Profile | undefined,
): TeamMatch[] {
  return teams
    .filter((t) => t.competitionId === comp.id && !t.memberIds.includes(me.id))
    .map((team) => {
      const members = team.memberIds
        .map((id) => getPerson(id))
        .filter((p): p is Profile => !!p);
      const openSpots = maxTeamSize(comp) - members.length;
      const fills = team.lookingFor.filter((r) => me.skills.includes(r));
      const avgFit = members.length
        ? members.reduce((sum, m) => sum + pairScore(me, m).score, 0) / members.length
        : 0;

      const reasons: string[] = [];
      if (fills.length) reasons.push(`They need ${fills.map((r) => ROLE_LABELS[r]).join(', ')}`);
      if (members.length && members.every((m) => m.commitment === me.commitment)) {
        reasons.push(me.commitment === 'win' ? 'Team wants to win' : 'Low-pressure team');
      }

      const score = Math.round(Math.min(100, (fills.length ? 40 : 0) + avgFit * 0.6));
      return { team, members, openSpots, score, reasons };
    })
    .filter((m) => m.openSpots > 0)
    .sort((a, b) => b.score - a.score);
}
