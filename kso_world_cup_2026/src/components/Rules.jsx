import { TEAMS, TIER_CONFIG, getTeamByName, getMultiplier } from '../data/teams'
import { calcMatchPoints } from '../utils/scoring'

// Every number on this page comes from TIER_CONFIG, TEAMS and calcMatchPoints,
// so the rules can't drift from how points are actually scored.

const TIERS = ['top', 'upper', 'lower', 'bottom'].map(key => ({
  key,
  ...TIER_CONFIG[key],
  flags: TEAMS.filter(t => t.tier === key).slice(0, 3).map(t => t.flag),
}))
const MAX_MULTIPLIER = Math.max(...TIERS.map(t => t.multiplier))

const RESULTS = [
  { label: 'Win', points: 3 },
  { label: 'Draw', points: 1 },
  { label: 'Loss', points: 0 },
]

// Two wins by the same margin, scored very differently.
const EXAMPLES = [
  { winner: 'Australia', loser: 'Brazil', score: [2, 0] },
  { winner: 'Argentina', loser: 'Australia', score: [2, 0] },
].map(e => {
  const team = getTeamByName(e.winner)
  const margin = e.score[0] - e.score[1]
  return {
    ...e,
    winnerTeam: team,
    loserTeam: getTeamByName(e.loser),
    base: 3,
    bonus: margin >= 2 ? 1 : 0,
    multiplier: getMultiplier(team.tier),
    total: calcMatchPoints(e.winner, { team1: e.winner, score1: e.score[0], team2: e.loser, score2: e.score[1] }),
  }
})

const STEPS = [
  { title: 'Draft', body: 'Everyone drafts two national teams in a live snake draft.' },
  { title: 'Score', body: 'Your teams earn points every time they play, right through to the final.' },
  { title: 'Win', body: 'Most points when the final whistle blows takes the title.' },
]

function Section({ label, title, children }) {
  return (
    <section className="flex flex-col gap-6 py-12 border-t border-default">
      <div className="flex flex-col gap-2 max-w-xl">
        <p className="text-label font-medium uppercase tracking-label text-tertiary">{label}</p>
        <h2 className="text-h2 font-semibold leading-[1.1] tracking-[-0.02em]">{title}</h2>
      </div>
      {children}
    </section>
  )
}

function SnakeRow({ round, players, reverse }) {
  const order = reverse ? [...players].reverse() : players
  return (
    <div className="flex items-center gap-3">
      <span className="w-16 shrink-0 text-small text-tertiary">Round {round}</span>
      <div className="flex flex-1 items-center gap-1.5 min-w-0">
        {order.map((p, i) => (
          <div key={p} className="flex items-center gap-1.5 flex-1 min-w-0">
            <span className={`flex-1 rounded-full py-1.5 text-center text-small font-medium ${p === 'You' ? 'bg-ink text-white' : 'bg-subtle text-secondary'}`}>
              {p}
            </span>
            {i < order.length - 1 && <span className="text-disabled text-small" aria-hidden="true">→</span>}
          </div>
        ))}
      </div>
    </div>
  )
}

function Term({ value, label, strong }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <span className={`text-h2 sm:text-h1 font-semibold leading-none tracking-[-0.03em] ${strong ? 'text-primary' : 'text-secondary'}`}>{value}</span>
      <span className="text-micro uppercase tracking-micro text-tertiary">{label}</span>
    </div>
  )
}

const Op = ({ children }) => <span className="text-h3 sm:text-h2 text-disabled leading-none pb-5" aria-hidden="true">{children}</span>

export default function Rules() {
  const players = ['Ana', 'Ben', 'You', 'Dev']

  return (
    <div className="max-w-5xl">
      <header className="py-16 lg:py-[91px] flex flex-col gap-6">
        <h1 className="text-h1 lg:text-display font-semibold leading-none tracking-[-0.04em]">Rules</h1>
        <p className="text-h3 text-secondary max-w-xl leading-[1.5]">
          Draft two teams, then cheer them on all tournament. Underdogs score more, so a brave pick can win it.
        </p>
      </header>

      {/* At a glance */}
      <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-12 list-none p-0 m-0">
        {STEPS.map((s, i) => (
          <li key={s.title} className="bg-subtle rounded-lg p-6 flex flex-col gap-6">
            <span className="text-small text-tertiary">Step {i + 1}</span>
            <div className="flex flex-col gap-2">
              <p className="text-h2 font-semibold leading-none tracking-[-0.02em]">{s.title}</p>
              <p className="text-body text-secondary leading-[1.6]">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <Section label="The draft" title="A snake draft, two rounds">
        <p className="text-body text-secondary max-w-xl leading-[1.7]">
          24 players share the 48 teams, two each. The pick order is drawn at random when the draft starts, then
          runs backwards in round 2, so whoever picks last in round 1 picks first in round 2.
        </p>
        <div className="flex flex-col gap-2 max-w-2xl">
          <SnakeRow round={1} players={players} />
          <SnakeRow round={2} players={players} reverse />
        </div>
      </Section>

      <Section label="Points per match" title="Every game counts">
        <div className="grid grid-cols-3 gap-3 max-w-2xl">
          {RESULTS.map(r => (
            <div key={r.label} className="bg-subtle rounded-lg p-5 flex flex-col gap-3">
              <span className="text-label font-medium uppercase tracking-label text-tertiary">{r.label}</span>
              <span className="text-h1 lg:text-display font-semibold leading-none tracking-[-0.04em]">{r.points}</span>
            </div>
          ))}
        </div>
        <p className="text-body text-secondary max-w-2xl leading-[1.7]">
          <span className="font-semibold text-primary">+1 bonus</span> when your team wins by two goals or more.
        </p>
      </Section>

      <Section label="Multipliers" title="The lower the ranking, the bigger the reward">
        <p className="text-body text-secondary max-w-xl leading-[1.7]">
          Teams are split into four tiers by FIFA ranking at the time of the draft. Every point a team earns is
          multiplied by its tier.
        </p>
        <div className="grid grid-cols-4 gap-3 items-end">
          {TIERS.map(t => (
            <div key={t.key} className="flex flex-col gap-3">
              <div className="h-48 flex items-end">
                <div
                  className={`w-full rounded-lg flex items-start p-4 ${t.multiplier === MAX_MULTIPLIER ? 'bg-ink text-white' : 'bg-grey-5 text-primary'}`}
                  style={{ height: `${30 + 70 * (t.multiplier / MAX_MULTIPLIER)}%` }}
                >
                  <span className="text-h2 lg:text-h1 font-semibold leading-none tracking-[-0.03em]">×{t.multiplier}</span>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <p className="text-body font-semibold">{t.badge}</p>
                <p className="text-small text-tertiary">{t.description.replace('FIFA rank', 'Rank')}</p>
                <p className="text-h3 leading-none tracking-[0.1em] pt-1" aria-label={`e.g. ${t.flags.length} teams`}>
                  {t.flags.join('')}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section label="How a score is worked out" title="Same result, very different points">
        <div className="flex items-end gap-2 sm:gap-5">
          <Term value="Result" label="3, 1 or 0" />
          <Op>+</Op>
          <Term value="Bonus" label="0 or 1" />
          <Op>×</Op>
          <Term value="Tier" label="×1 to ×4" />
          <Op>=</Op>
          <Term value="Points" label="per match" strong />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-4">
          {EXAMPLES.map(e => (
            <div key={e.winner + e.loser} className="bg-subtle rounded-lg p-6 flex flex-col gap-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-h2 leading-none">{e.winnerTeam.flag}</span>
                  <span className="text-h3 font-semibold truncate">{e.winnerTeam.displayName ?? e.winner}</span>
                </div>
                <span className="text-h2 font-semibold tracking-[-0.02em] shrink-0">{e.score[0]}–{e.score[1]}</span>
                <div className="flex items-center gap-2 min-w-0 justify-end">
                  <span className="text-h3 text-tertiary truncate">{e.loserTeam.displayName ?? e.loser}</span>
                  <span className="text-h2 leading-none">{e.loserTeam.flag}</span>
                </div>
              </div>
              <p className="text-small text-tertiary -mt-3">
                {e.winnerTeam.displayName ?? e.winner} is FIFA rank {e.winnerTeam.fifaRank}, so ×{e.multiplier}
              </p>
              <div className="flex items-baseline gap-2 flex-wrap border-t border-default pt-5">
                <span className="text-h2 text-secondary">({e.base} + {e.bonus}) × {e.multiplier} =</span>
                <span className="text-display font-semibold leading-none tracking-[-0.04em]">{e.total}</span>
                <span className="text-body text-tertiary">pts</span>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section label="Winner" title="Most points after the final wins">
        <p className="text-body text-secondary max-w-xl leading-[1.7]">
          Points from every match your two teams play, group stage to final, add up on the leaderboard.
          The player on top when the World Cup final is played wins.
        </p>
      </Section>
    </div>
  )
}
