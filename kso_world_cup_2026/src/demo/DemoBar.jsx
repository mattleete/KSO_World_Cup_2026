const ROLES = [
  { id: 'player', label: 'Player' },
  { id: 'admin', label: 'Admin' },
]

// Strip above the nav in demo mode: says what this is, switches who you're
// viewing as, and resets the data.
export default function DemoBar({ role, onRoleChange, onReset }) {
  return (
    <div className="bg-ink text-white">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-8 lg:px-[68px] py-2">
        <p className="text-small text-white/70">
          <span className="text-white font-medium">Live prototype.</span>{' '}
          Real 2026 results, a made-up league. Change anything: it stays in your browser.
        </p>
        <div className="flex items-center gap-3">
          <span className="text-label uppercase tracking-label text-white/50">View as</span>
          <div className="flex rounded-full border border-white/20 p-0.5" role="tablist" aria-label="View as">
            {ROLES.map(r => (
              <button
                key={r.id}
                role="tab"
                aria-selected={role === r.id}
                onClick={() => onRoleChange(r.id)}
                title={r.id === 'admin' ? 'Matt: commissioner, can run the draft and edit scores' : 'Sam: a regular player'}
                className={`rounded-full px-3 py-1 text-small font-medium border-none cursor-pointer transition-colors ${
                  role === r.id ? 'bg-white text-primary' : 'bg-transparent text-white/70 hover:text-white'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <button
            onClick={onReset}
            className="text-small text-white/50 hover:text-white bg-transparent border-none cursor-pointer underline underline-offset-2 transition-colors"
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  )
}

