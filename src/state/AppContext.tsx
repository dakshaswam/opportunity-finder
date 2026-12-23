import React, { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { Competition, Opportunity, Profile, Role, Team } from '../types';
import { Platform } from 'react-native';
import { DataSource, loadCompetitions, loadLastCheck, loadOpportunities } from '../data/repository';
import { SEED_TEAMS, STUDENTS } from '../data/students';
import { Mark, Marks, useMarks } from './marks';
import { useReminderFlow } from './reminderFlow';

/**
 * In-memory state for the draft. In the real app each of these becomes a
 * Supabase table (profiles, interests, teams, team_members), see README.
 */
type AppState = {
  profile: Profile | null;
  setProfile: (p: Profile | null) => void;
  competitions: Competition[];
  listings: { loading: boolean; error: string | null; source: DataSource | null; loadedAt: string | null };
  refreshListings: (quiet?: boolean) => Promise<void>;
  /** When the scraper last ran (heartbeat), even if it found nothing new. */
  lastCheck: string | null;
  programs: Opportunity[];
  programListings: AppState['listings'];
  refreshPrograms: (quiet?: boolean) => Promise<void>;
  /** Your "doesn't fit me" / "entered" marks, saved on this device. */
  marks: Marks;
  toggleMark: (id: string, mark: Mark) => void;
  /** Right-click / long-press / button: send "Fill out X" to Reminders and mark the card. */
  addToReminders: ReturnType<typeof useReminderFlow>['addToReminders'];
  pendingSetup: ReturnType<typeof useReminderFlow>['pendingSetup'];
  confirmSetup: () => void;
  cancelSetup: () => void;
  lastSent: ReturnType<typeof useReminderFlow>['lastSent'];
  resend: ReturnType<typeof useReminderFlow>['resend'];
  dismissSent: () => void;
  students: Profile[];
  interest: Record<string, string[]>; // competitionId -> userIds
  teams: Team[];
  getPerson: (id: string) => Profile | undefined;
  isInterested: (competitionId: string) => boolean;
  toggleInterest: (competitionId: string) => void;
  createTeam: (competitionId: string, lookingFor: Role[]) => void;
  joinTeam: (teamId: string) => void;
  leaveTeam: (teamId: string) => void;
};

const AppContext = createContext<AppState | null>(null);
const REFRESH_EVERY_MS = 3 * 60_000;

function seedInterest(): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const s of STUDENTS) {
    for (const cid of s.interestedIn) {
      (map[cid] ??= []).push(s.id);
    }
  }
  return map;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [interest, setInterest] = useState<Record<string, string[]>>(seedInterest);
  const [teams, setTeams] = useState<Team[]>(SEED_TEAMS);
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [listings, setListings] = useState<AppState['listings']>({
    loading: true,
    error: null,
    source: null,
    loadedAt: null,
  });

  const refreshListings = useCallback(async (quiet = false) => {
    if (!quiet) setListings((l) => ({ ...l, loading: true, error: null }));
    try {
      const res = await loadCompetitions();
      setCompetitions(res.competitions);
      setListings({ loading: false, error: null, source: res.source, loadedAt: res.loadedAt });
    } catch (e) {
      // Keep whatever we showed before; just surface the error.
      setListings((l) => ({ ...l, loading: false, error: e instanceof Error ? e.message : String(e) }));
    }
  }, []);

  const { marks, toggleMark } = useMarks();
  const { addToReminders, pendingSetup, confirmSetup, cancelSetup, lastSent, resend, dismissSent } = useReminderFlow(
    marks,
    toggleMark,
  );
  const [programs, setPrograms] = useState<Opportunity[]>([]);
  const [programListings, setProgramListings] = useState<AppState['listings']>({
    loading: true,
    error: null,
    source: null,
    loadedAt: null,
  });

  const refreshPrograms = useCallback(async (quiet = false) => {
    if (!quiet) setProgramListings((l) => ({ ...l, loading: true, error: null }));
    try {
      const res = await loadOpportunities();
      setPrograms(res.programs);
      setProgramListings({ loading: false, error: null, source: res.source, loadedAt: res.loadedAt });
    } catch (e) {
      setProgramListings((l) => ({ ...l, loading: false, error: e instanceof Error ? e.message : String(e) }));
    }
  }, []);

  const [lastCheck, setLastCheck] = useState<string | null>(null);
  const refreshLastCheck = useCallback(() => loadLastCheck().then(setLastCheck).catch(() => {}), []);

  useEffect(() => {
    refreshListings();
    refreshPrograms();
    refreshLastCheck();
    // Keep an open tab current: the scraper runs every 10 min, so re-read quietly (no spinner)
    // every few minutes and whenever the tab comes back into view.
    const quiet = () => {
      refreshListings(true);
      refreshPrograms(true);
      refreshLastCheck();
    };
    const timer = setInterval(quiet, REFRESH_EVERY_MS);
    const onVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') quiet();
    };
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      if (Platform.OS === 'web' && typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refreshListings, refreshPrograms, refreshLastCheck]);

  const getPerson = (id: string) =>
    profile && profile.id === id ? profile : STUDENTS.find((s) => s.id === id);

  const isInterested = (cid: string) => !!profile && (interest[cid] ?? []).includes(profile.id);

  const setInterested = (cid: string, on: boolean) => {
    if (!profile) return;
    setInterest((prev) => {
      const ids = (prev[cid] ?? []).filter((id) => id !== profile.id);
      return { ...prev, [cid]: on ? [...ids, profile.id] : ids };
    });
  };

  const toggleInterest = (cid: string) => setInterested(cid, !isInterested(cid));

  const createTeam = (cid: string, lookingFor: Role[]) => {
    if (!profile) return;
    setTeams((prev) => [
      ...prev,
      { id: `team-${Date.now()}`, competitionId: cid, memberIds: [profile.id], lookingFor },
    ]);
    setInterested(cid, true);
  };

  const joinTeam = (teamId: string) => {
    if (!profile) return;
    // TODO real version: send a join request the team accepts, not an instant join.
    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId && !t.memberIds.includes(profile.id)
          ? { ...t, memberIds: [...t.memberIds, profile.id] }
          : t,
      ),
    );
  };

  const leaveTeam = (teamId: string) => {
    if (!profile) return;
    setTeams((prev) =>
      prev
        .map((t) =>
          t.id === teamId ? { ...t, memberIds: t.memberIds.filter((id) => id !== profile.id) } : t,
        )
        .filter((t) => t.memberIds.length > 0),
    );
  };

  const value: AppState = {
    profile,
    setProfile,
    competitions,
    listings,
    refreshListings,
    programs,
    programListings,
    refreshPrograms,
    lastCheck,
    marks,
    toggleMark,
    addToReminders,
    pendingSetup,
    confirmSetup,
    cancelSetup,
    lastSent,
    resend,
    dismissSent,
    students: STUDENTS,
    interest,
    teams,
    getPerson,
    isInterested,
    toggleInterest,
    createTeam,
    joinTeam,
    leaveTeam,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}
