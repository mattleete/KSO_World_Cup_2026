// Starting data for demo mode (see src/config.js). Every visit starts from this
// snapshot; edits live in memory only and never reach Supabase.
//
// Match results are the real 2026 World Cup results (all 104 matches) from
// openfootball/worldcup.json (public domain), converted to the WC2026 API shape
// that the GitHub Action caches in `match_feed`. Scores include extra time;
// penalty shoot-outs count as draws, as they did for the live app.
// The feed is cut at DEMO_START (src/config.js): later matches have no score
// yet, a match in progress shows the goals scored so far, and knockout rounds
// after the round of 32 show TBC teams.
// The league, its players and their picks are made up.

import MATCHES from './wc2026-matches.json'
import { SUPERADMIN_EMAIL } from '../utils/results'
import { DEMO_START } from '../config'

export const DEMO_GROUP_ID = 'demo-league'
export const DEMO_SESSION_ID = 'demo-draft'

const PLAYER_NAMES = [
  'Matt', 'Tom', 'Sam', 'Jack', 'Will', 'Liam', 'Hugo', 'Ollie', 'Ben', 'Ed', 'Harry', 'Finn',
  'Max', 'Oscar', 'Leo', 'Rory', 'Josh', 'Dan', 'Chris', 'Alex', 'Pete', 'Nick', 'James', 'Luke',
]

// The two people a visitor can view the app as. The admin is the league's
// commissioner and the score superadmin, so every admin control is unlocked.
export const DEMO_USERS = {
  admin: { id: 'demo-user-admin', email: SUPERADMIN_EMAIL, memberIndex: 0 },  // Matt
  player: { id: 'demo-user-player', email: 'sam@example.com', memberIndex: 2 }, // Sam
}

const memberId = i => `demo-member-${i + 1}`

function userIdFor(i) {
  const match = Object.values(DEMO_USERS).find(u => u.memberIndex === i)
  return match ? match.id : `demo-bot-${i + 1}`
}

const MATCH_LENGTH_MIN = 115 // kick-off to full time, half-time included
const LATER_ROUNDS = ['round_of_16', 'quarter_final', 'semi_final', 'third_place', 'final']

// The cached feed as it would have looked at DEMO_START.
function feedAt(atIso) {
  const at = Date.parse(atIso)
  return MATCHES.map(({ home_goal_minutes, away_goal_minutes, penalties, ...m }) => {
    const kickoff = Date.parse(m.kickoff_utc)
    const elapsed = (at - kickoff) / 60000
    const teams = LATER_ROUNDS.includes(m.round) && elapsed < 0
      ? { home_team: null, away_team: null }
      : {}
    if (elapsed < 0) return { ...m, ...teams, home_score: null, away_score: null, status: 'scheduled' }
    if (elapsed < MATCH_LENGTH_MIN) {
      const minute = elapsed <= 45 ? elapsed : Math.max(45, elapsed - 15) // 15 min half-time
      const upTo = list => list.filter(g => g <= minute).length
      return { ...m, home_score: upTo(home_goal_minutes), away_score: upTo(away_goal_minutes), status: 'live' }
    }
    return { ...m, ...(penalties ? { penalties } : {}) }
  })
}

export function createSeed() {
  const start = Date.parse('2026-05-01T09:00:00Z')
  const at = minutes => new Date(start + minutes * 60000).toISOString()

  const groups = [{
    id: DEMO_GROUP_ID,
    name: 'KSO World Cup',
    invite_code: 'WOLF-42',
    commissioner_id: DEMO_USERS.admin.id,
    created_at: at(0),
  }]

  const group_members = PLAYER_NAMES.map((display_name, i) => ({
    id: memberId(i),
    group_id: DEMO_GROUP_ID,
    user_id: userIdFor(i),
    display_name,
    joined_at: at(i + 1),
  }))

  // Completed two-round snake draft: round 1 runs players 1→24 taking teams
  // 1→24 (the top two tiers), round 2 runs back 24→1 taking teams 25→48.
  const n = group_members.length
  const draft_order = []
  const draft_picks = []
  for (let p = 0; p < n * 2; p++) {
    const round = Math.floor(p / n)
    const pos = p % n
    const member = group_members[round === 0 ? pos : n - 1 - pos]
    draft_order.push({ id: `demo-order-${p + 1}`, draft_session_id: DEMO_SESSION_ID, pick_number: p + 1, group_member_id: member.id })
    draft_picks.push({ id: `demo-pick-${p + 1}`, draft_session_id: DEMO_SESSION_ID, pick_number: p + 1, group_member_id: member.id, team_id: p + 1, picked_at: at(60 + p) })
  }

  const draft_session = [{
    id: DEMO_SESSION_ID,
    group_id: DEMO_GROUP_ID,
    status: 'complete',
    current_pick_number: n * 2,
    pick_timeout_seconds: 90,
    pick_deadline: null,
    created_at: at(60),
  }]

  return {
    groups,
    group_members,
    draft_session,
    draft_order,
    draft_picks,
    draft_preferences: [],
    match_results: [],
    match_feed: [{ id: 'wc2026', matches: feedAt(DEMO_START), fetched_at: DEMO_START }],
  }
}
