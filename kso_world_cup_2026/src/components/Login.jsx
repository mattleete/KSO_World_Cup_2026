import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'

export default function LoginModal({ inviteCode, onClose }) {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    function handleKey(e) {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onClose])

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const redirectTo = `${window.location.origin}${window.location.pathname}${inviteCode ? `?invite=${inviteCode}` : ''}`

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo },
    })

    if (error) {
      setError(error.message)
      setLoading(false)
    } else {
      setSent(true)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl p-8 w-full max-w-md mx-4 relative"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-5 text-ink/30 hover:text-primary bg-transparent border-none cursor-pointer text-h2 leading-none transition-colors"
          aria-label="Close"
        >
          ×
        </button>

        {sent ? (
          <div className="flex flex-col gap-3">
            <p className="text-h2 font-semibold leading-[1.1] tracking-[-0.02em]">
              Check your email
            </p>
            <p className="text-tertiary text-h3 leading-relaxed">
              We sent a magic link to{' '}
              <span className="text-primary">{email}</span>.
              Click it to log in — no password needed.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <p className="text-h2 font-semibold leading-[1.1] tracking-[-0.02em]">
                Log in
              </p>
              <p className="text-tertiary text-h3">
                Enter your email and we'll send you a magic link — no password needed.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <input
                type="email"
                placeholder="your@email.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                autoFocus
                className="bg-grey-5 rounded-lg px-4 py-3 text-h3 text-primary placeholder:text-tertiary outline-none focus:ring-2 focus:ring-ink/20"
              />
              {error && <p className="text-danger text-body">{error}</p>}
              <button
                type="submit"
                disabled={loading}
                className="bg-ink text-white rounded-lg px-4 py-3 text-body font-medium uppercase tracking-label cursor-pointer disabled:opacity-40"
              >
                {loading ? 'Sending…' : 'Send magic link'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
