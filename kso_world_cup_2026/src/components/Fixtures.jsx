import { now, nowDate } from '../utils/clock'
import { useFixtureData } from '../hooks/useFixtureData'
import CollapsibleSection from './CollapsibleSection'
import { MatchGrid, MatchDateGroups } from './MatchCard'
import { useTeamFilter } from './TeamFilter'
import { getDisplayName } from '../data/teams'
import { WC_END, WC_CHAMPION } from '../data/tournament'
import {
  aestDateKey, todayKey, tomorrowKey, shortDayLabel,
  isLive, isPlayed, isGroupStage, isKnockout, bothTeamsKnown,
} from '../utils/fixtures'

const DAY_MS = 24 * 60 * 60 * 1000
const byDateAsc = (a, b) => (a.date ? new Date(a.date) : Infinity) - (b.date ? new Date(b.date) : Infinity)
const byDateDesc = (a, b) => (b.date ? new Date(b.date) : -Infinity) - (a.date ? new Date(a.date) : -Infinity)

function EmptyNote({ children }) {
  return <p className="text-body text-tertiary">{children}</p>
}

export default function Fixtures({ context }) {
  const { fixtures, ownerByTeamName, myTeamNames, loading, error } = useFixtureData(context)

  const { FilterBar, apply } = useTeamFilter(myTeamNames)
  const today = todayKey()
  const tomorrow = tomorrowKey()

  // Top section shows today's still-to-come / in-progress games. Once they're
  // all done (or there are none today), it rolls over to tomorrow's matches.
  const todayUpcoming = fixtures.filter(m => aestDateKey(m.date) === today && !isPlayed(m))
  const showTomorrow  = todayUpcoming.length === 0
  const topDayKey     = showTomorrow ? tomorrow : today
  const topTitle      = showTomorrow ? "Tomorrow's matches" : "Today's matches"
  const topDateLabel  = shortDayLabel(new Date(now() + (showTomorrow ? DAY_MS : 0)))
  const topMatches = apply(
    fixtures
      .filter(m => aestDateKey(m.date) === topDayKey && (showTomorrow || !isPlayed(m)))
      .sort(byDateAsc)
  )

  // Exclude the featured day's games — they're already shown in the top section.
  const upcomingGroup = apply(fixtures.filter(m => isGroupStage(m.stage) && !isPlayed(m) && aestDateKey(m.date) !== topDayKey).sort(byDateAsc))
  const upcomingKnockout = apply(fixtures
    .filter(m => isKnockout(m.stage) && !isPlayed(m) && bothTeamsKnown(m))
    .sort(byDateAsc))

  const teamsLabel = m => `${m.team1 ? getDisplayName(m.team1) : 'TBC'} vs ${m.team2 ? getDisplayName(m.team2) : 'TBC'}`

  const current = nowDate()
  const liveMatch = fixtures.find(isLive)
  const nextMatch = fixtures.find(m => m.score1 == null && m.date && new Date(m.date) > current)
  const isOver = current >= WC_END
  const finalMatch = fixtures.find(m => m.stage === 'Final')
  const heroText = isOver
    ? 'The world cup is finished'
    : liveMatch
    ? `LIVE: ${teamsLabel(liveMatch)}`
    : nextMatch
      ? `Next up: ${teamsLabel(nextMatch)}`
      : 'Fixtures'

  const grid = matches => (
    <MatchGrid matches={matches} ownerByTeamName={ownerByTeamName} myTeamNames={myTeamNames} />
  )
  const datedGrid = matches => (
    <MatchDateGroups matches={matches} ownerByTeamName={ownerByTeamName} myTeamNames={myTeamNames} />
  )

  return (
    <div>
      <div className="py-16 lg:py-[91px]">
        <h1 className="text-h1 lg:text-display font-semibold leading-none" style={{ letterSpacing: '-2.88px' }}>
          {loading ? 'Fixtures' : heroText}
        </h1>
      </div>

      {loading && <p className="text-body text-tertiary">Loading fixtures…</p>}
      {error && <p className="text-body text-danger">Could not load fixtures — {error}</p>}

      {!loading && !error && (
        <div className="pb-16 flex flex-col gap-10">
          {isOver ? (
            <CollapsibleSection title="The final" defaultOpen>
              <p className="text-body text-secondary mb-4">
                {WC_CHAMPION} are world champions. Every match is in Results.
              </p>
              {finalMatch && grid([finalMatch])}
            </CollapsibleSection>
          ) : (<>
          {FilterBar}

          <CollapsibleSection title={`${topTitle} · ${topDateLabel}`} count={topMatches.length} defaultOpen>
            {topMatches.length ? grid(topMatches) : <EmptyNote>No matches {showTomorrow ? 'tomorrow' : 'today'}.</EmptyNote>}
          </CollapsibleSection>

          <CollapsibleSection title="Upcoming group stage" count={upcomingGroup.length} defaultOpen={false}>
            {upcomingGroup.length ? datedGrid(upcomingGroup) : <EmptyNote>Group stage complete.</EmptyNote>}
          </CollapsibleSection>

          <CollapsibleSection title="Upcoming knockout stage" count={upcomingKnockout.length} defaultOpen={false}>
            {upcomingKnockout.length ? datedGrid(upcomingKnockout) : <EmptyNote>Knockout matchups are set once the group stage finishes.</EmptyNote>}
          </CollapsibleSection>
          </>)}
        </div>
      )}
    </div>
  )
}
