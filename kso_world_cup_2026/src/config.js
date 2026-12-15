// ── Demo mode ────────────────────────────────────────────────────────────────
// true  = live prototype for the portfolio. No login: visitors land in a
//         finished league with the real 2026 results, can switch between a
//         player's and the admin's view, and can change anything. Changes stay
//         in the browser (src/demo/demoClient.js) and never reach Supabase.
// false = the real app for a real tournament: magic-link login, Supabase data.
//         Needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.
//
// To switch, change the default below, or override per build with
// VITE_DEMO_MODE=true|false (e.g. `VITE_DEMO_MODE=false npm run deploy`).
const DEFAULT_DEMO_MODE = true

const envValue = import.meta.env.VITE_DEMO_MODE
export const DEMO_MODE = envValue ? envValue === 'true' : DEFAULT_DEMO_MODE

// The moment the demo pretends it is when a visitor arrives (then the clock
// runs normally). The evening after the final (20 July 2026, AEST), so the
// tournament is finished: every result is in and the league has a winner.
// For a mid-tournament demo use e.g. '2026-06-29T21:25:00Z' (a live round of
// 32 match, Germany v Paraguay).
export const DEMO_START = '2026-07-20T08:00:00Z'
