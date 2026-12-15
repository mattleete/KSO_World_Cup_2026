import { TEAMS, TIER_CONFIG } from '../data/teams'
import { getOwner } from '../data/players'

const MULTIPLIER_LABEL = { top: '×1', mid: '×2', bottom: '×3' }

export default function Teams() {
  const sorted = [...TEAMS].sort((a, b) => a.fifaRank - b.fifaRank)
  const topTeam = sorted[0]

  return (
    <div>
      {/* Hero */}
      <div className="py-16 lg:py-[91px]">
        <h1
          className="text-h1 lg:text-display font-semibold leading-none"
          style={{ letterSpacing: '-2.88px' }}
        >
          {topTeam
            ? `The current #1 ranked team is ${topTeam.name}`
            : 'Team Info'
          }
        </h1>
      </div>

      {/* Tiles grid */}
      <div className="pb-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {sorted.map(team => {
          const owner = getOwner(team.id)
          return (
            <div
              key={team.id}
              className="bg-grey-5 rounded-[4px] p-2 flex items-center justify-between h-14"
            >
              <div className="flex items-center gap-4">
                <span className="text-[36px] leading-none">{team.flag}</span>
                <p className="text-h2 font-semibold leading-[1.1] tracking-[-0.02em]">
                  {team.name}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0 ml-2">
                {owner && (
                  <p className="hidden sm:block text-body leading-[1.7] text-tertiary">
                    {owner.name}
                  </p>
                )}
                <p className="text-body leading-[1.7] text-tertiary">
                  #{team.fifaRank}
                </p>
                <p className="text-body leading-[1.7] font-semibold text-tertiary">
                  {MULTIPLIER_LABEL[team.tier]}
                </p>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
