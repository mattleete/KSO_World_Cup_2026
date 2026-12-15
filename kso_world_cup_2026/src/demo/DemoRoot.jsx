import { useCallback, useRef, useState } from 'react'
import App from '../App.jsx'
import { supabase } from '../lib/supabase'
import DemoBar from './DemoBar'

// Demo mode wraps the app with the View as / Reset bar. Switching role or
// resetting remounts the app (key) so it reloads as the other person, while
// keeping the tab you were on.
export default function DemoRoot() {
  const [role, setRole] = useState(() => supabase.demo.getRole())
  const [mount, setMount] = useState({ version: 0, tab: 'picks' })
  const tabRef = useRef('picks')
  const handleTab = useCallback(tab => { tabRef.current = tab }, [])

  function remount(nextRole) {
    const tab = nextRole === 'player' && tabRef.current === 'admin' ? 'picks' : tabRef.current
    setMount(m => ({ version: m.version + 1, tab }))
  }

  return (
    <>
      <DemoBar
        role={role}
        onRoleChange={next => {
          if (next === role) return
          supabase.demo.setRole(next)
          setRole(next)
          remount(next)
        }}
        onReset={() => { supabase.demo.reset(); remount(role) }}
      />
      <App key={mount.version} initialTab={mount.tab} onActiveTabChange={handleTab} />
    </>
  )
}
