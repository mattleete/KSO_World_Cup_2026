import { useState } from 'react'

// A titled, collapsible section. Header shows the title, an optional count
// badge, and a chevron. Children render below when open.
export default function CollapsibleSection({ title, count, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <div className="flex flex-col gap-3">
      <button
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="flex items-center justify-between w-full text-left bg-transparent border-none cursor-pointer p-0 group"
      >
        <span className="flex items-baseline gap-2">
          <span className="text-label font-medium uppercase tracking-label text-tertiary group-hover:text-secondary transition-colors">
            {title}
          </span>
          {count != null && (
            <span className="text-label font-medium text-ink/30">{count}</span>
          )}
        </span>
        <span className="text-micro text-ink/30">{open ? '▲' : '▼'}</span>
      </button>
      {open && children}
    </div>
  )
}
