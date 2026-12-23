# UT Opps

Find every competition (stock pitches, case comps, investing challenges), see only the ones
you can actually enter, and get matched with UT students who want to enter the same one.

## Build plan (one step at a time)

| Step | Status |
|---|---|
| 1. Browse real opportunities: scraper + Claude extraction + Supabase + redesigned feed | **Built**: needs API keys to go live (see below) |
| 2. Sign-in page: Supabase magic link, `@utexas.edu` only, real profiles | Next |
| 3. Interest + teams in the database (replace in-memory state) | Later |
| 4. Invites + notifications | Later |
| 5. Pilot with McCombs finance orgs | Later |

### Going live with step 1

1. **Model API key**: add a free `GEMINI_API_KEY` (aistudio.google.com/apikey) or an `ANTHROPIC_API_KEY`
   to `scraper/.env`, then `cd scraper && npm run scrape`.
   The feed switches from "Sample data" to "Local scrape" right away.
2. **Supabase**: create a project and run `supabase/migrations/0001_competitions.sql` in its SQL editor.
   - Put `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` in `scraper/.env` (scraper writes)
   - Put `EXPO_PUBLIC_SUPABASE_URL` + `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env` (app reads)
3. **Daily schedule**: push to GitHub, then add the three scraper secrets to the repo
   (see `scraper/README.md`).

Run the app: `npx expo start --web` (or `npx expo start` and scan with Expo Go).
Tests: `npm test` (eligibility rules) and `cd scraper && npm test` (validator).

## What's in the draft

| Screen | What it does |
|---|---|
| Onboarding | Name, utexas.edu email, status (international / PR / citizen), year, major, skills, "here to win" vs "here for the experience", hours per week |
| Opportunities feed | Competitions sorted by deadline. Filters: category, "only what I'm eligible for", "include unclear listings", search |
| Competition detail | Eligibility tag + note + "last verified" date + link to source. "I'm interested" button. After tapping it: teams that need people, ranked suggested teammates (with reasons), "start a team" |
| My Teams | Teams you're on + competitions you're interested in but haven't teamed up for |
| Profile | Change status / commitment (feed updates live), sign out |

Eligibility uses three tags: **Open to internationals**, **U.S. citizens/residents only**, and
**Unclear: check the rules**.

## Files

```
App.tsx                         navigation (onboarding gate → tabs + detail screen)
src/types.ts                    data model
src/labels.ts                   display text for enums
src/theme.ts                    colors (burnt orange accent)
src/data/repository.ts          loads listings: Supabase → scraped.json → samples
src/data/competitions.ts        SAMPLE listings (only shown when there's no real data)
src/data/students.ts            fake UT students + 2 seed teams
src/lib/eligibility.ts          eligibility rules (school, level, year, citizenship) + reasons
src/lib/supabase.ts             Supabase client (app side, anon key)
scraper/                        the scraper (see scraper/README.md)
supabase/migrations/            database schema + row-level security
src/lib/matching.ts             teammate + team scoring
src/lib/dates.ts                deadline helpers
src/state/AppContext.tsx        app state (profile, interest, teams)
src/components/*                Chip, EligibilityBadge, CompetitionCard
src/screens/*                   the 5 screens
```

## How the matching works (v0)

`pairScore(me, other)` gives 0–100 from:
- **Skill coverage** (up to 40): they have roles you don't (modeling, research, presenting, slides)
- **Same goal** (25): both "here to win" or both "here for the experience"
- **Similar time** (up to 15): close hours per week
- **Different major** (10) and **same year** (5)

Teams with open spots are ranked by whether they need one of your skills (40) plus 60% of
your average fit with their current members. Every match shows its reasons ("Covers
Presenting · Also wants to win") so people trust it.

Later, once you track outcomes (did the team submit? place?), adjust these weights based on
which kinds of matches actually worked.

## Notes for later steps

1. **Real data**: replace `src/data/competitions.ts` with 30–50 hand-checked stock pitch /
   investing competitions, each with an eligibility tag and source link.
2. **Backend + login**: Supabase (Postgres + auth). Sign-in by magic link, restricted to
   `@utexas.edu`. Tables:
   - `profiles` (id, name, email, status, year, major, skills[], commitment, hours_per_week)
   - `competitions` (id, name, host, category, deadline, team_min, team_max, prize,
     eligibility, eligibility_note, years_allowed[], source_url, last_verified)
   - `interests` (user_id, competition_id, created_at)
   - `teams` (id, competition_id, looking_for[]) and `team_members` (team_id, user_id)
   - `invites` (from_user, to_user, competition_id, status)
   - `outcomes` (team_id, submitted, placed), which feeds the matching weights later
3. **Invites + notifications**: the "Invite" button is a stub right now.
4. **Pilot**: share with a few McCombs finance orgs and see if people tap "interested" and form teams.
5. **Scraper (phase 2)**: fetch public competition pages (check robots.txt and terms first),
   have an AI model pull out name / deadline / team size / prize / eligibility into the
   `competitions` table, mark anything ambiguous as `unclear`, re-check each listing on a
   schedule and update `last_verified`. Let hosts submit listings directly too.
