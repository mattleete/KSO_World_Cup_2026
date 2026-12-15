import { useFixtureData } from '../hooks/useFixtureData'
import CollapsibleSection from './CollapsibleSection'
import { MatchGrid, MatchDateGroups } from './MatchCard'
import GroupStandings from './GroupStandings'
import { useTeamFilter } from './TeamFilter'
import { aestDateKey, todayKey, isPlayed } from '../utils/fixtures'
import { nowDate } from '../utils/clock'
import { WC_END, WC_CHAMPION } from '../data/tournament'

const GROUPS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L']
const byDateDesc = (a, b) => (b.date ? new Date(b.date) : -Infinity) - (a.date ? new Date(a.date) : -Infinity)

function EmptyNote({ children }) {
  return <p className="text-body text-tertiary">{children}</p>
}

export default function Results({ context }) {
  const { fixtures, ownerByTeamName, myTeamNames, loading, error } = useFixtureData(context)

  const { FilterBar, apply } = useTeamFilter(myTeamNames)
  const today = todayKey()

  const todayMatches = apply(fixtures.filter(m => aestDateKey(m.date) === today).sort(byDateDesc))
  const isOver       = nowDate() >= WC_END
  const finalMatch   = fixtures.find(m => m.stage === 'Final')
  const completed    = apply(fixtures.filter(isPlayed).sort(byDateDesc))

  const grid = matches => (
    <MatchGrid matches={matches} ownerByTeamName={ownerByTeamName} myTeamNames={myTeamNames} />
  )

  return (
    <div>
      <div className="py-16 lg:py-[91px]">
        <h1 className="text-h1 lg:text-display font-semibold leading-none" style={{ letterSpacing: '-2.88px' }}>
          {isOver ? `${WC_CHAMPION} won the world cup` : 'Results'}
        </h1>
      </div>

      {loading && <p className="text-body text-tertiary">Loading results…</p>}
      {error && <p className="text-body text-danger">Could not load results — {error}</p>}

      {!loading && !error && (
        <div className="pb-16 flex flex-col gap-10">
          {FilterBar}

          {isOver ? (
            <CollapsibleSection title="The final" defaultOpen>
              {finalMatch ? grid([finalMatch]) : <EmptyNote>No final result yet.</EmptyNote>}
            </CollapsibleSection>
          ) : (
            <CollapsibleSection title="Today's matches" count={todayMatches.length} defaultOpen>
              {todayMatches.length ? grid(todayMatches) : <EmptyNote>No matches today.</EmptyNote>}
            </CollapsibleSection>
          )}

          <CollapsibleSection title="Group standings" defaultOpen={false}>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {GROUPS.map(g => (
                <GroupStandings key={g} group={g} fixtures={fixtures} myTeamNames={myTeamNames} />
              ))}
            </div>
          </CollapsibleSection>

          <CollapsibleSection title="All completed matches" count={completed.length} defaultOpen={false}>
            {completed.length
              ? <MatchDateGroups matches={completed} ownerByTeamName={ownerByTeamName} myTeamNames={myTeamNames} />
              : <EmptyNote>No completed matches yet.</EmptyNote>}
          </CollapsibleSection>
        </div>
      )}
    </div>
  )
}
