import { useCallback, useRef, useState } from 'react'
import App from '../App.jsx'
import { supabase } from '../lib/supabase'
import DemoBar from './DemoBar'

// Demo mode wraps the app with the View as / Reset bar. Switching role or
// resetting remounts the app (key) so it reloads as the other person, while
// keeping the tab you were on. The bar is hidden on the landing page.
export default function DemoRoot() {
  const [role, setRole] = useState(() => supabase.demo.getRole())
  // Starts on the octopus landing page (tab null); its button enters the app.
  const [mount, setMount] = useState({ version: 0, tab: null })
  const [onLanding, setOnLanding] = useState(true)
  const tabRef = useRef(null)
  const handleTab = useCallback(tab => { tabRef.current = tab; setOnLanding(tab === null) }, [])

  function remount(nextRole) {
    const tab = nextRole === 'player' && tabRef.current === 'admin' ? 'picks' : tabRef.current
    setMount(m => ({ version: m.version + 1, tab }))
  }

  return (
    <>
      {!onLanding && <DemoBar
        role={role}
        onRoleChange={next => {
          if (next === role) return
          supabase.demo.setRole(next)
          setRole(next)
          remount(next)
        }}
        onReset={() => { supabase.demo.reset(); remount(role) }}
      />}
      <App key={mount.version} initialTab={mount.tab} onActiveTabChange={handleTab} />
    </>
  )
}
