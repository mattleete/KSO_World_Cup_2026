import { DEMO_MODE, DEMO_START } from '../config'

// The app's idea of "now". In demo mode it starts at DEMO_START and runs
// forward in real time, so the tournament looks live; otherwise it's the real
// time. Draft pick timers use real time directly and don't go through this.
const offset = DEMO_MODE ? Date.parse(DEMO_START) - Date.now() : 0

export const now = () => Date.now() + offset
export const nowDate = () => new Date(now())
