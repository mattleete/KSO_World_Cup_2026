import { useState, useEffect } from 'react'
import { supabase } from './lib/supabase'
import Nav from './components/Nav'
import Landing from './components/Landing'
import PicksAndPoints from './components/PicksAndPoints'
import Fixtures from './components/Fixtures'
import Results from './components/Results'
import Rules from './components/Rules'
import LoginModal from './components/Login'
import OnboardingModal from './components/OnboardingModal'
import { EditNameModal, JoinLeagueModal, CreateLeagueModal } from './components/AccountModals'
import MyLeaguesModal from './components/MyLeaguesModal'
import GroupFlow from './components/GroupFlow'
import Draft from './components/Draft'
import Admin from './components/Admin'
import { SUPERADMIN_EMAIL } from './utils/results'
import { DEMO_MODE } from './config'

// Capture auth callback params before Supabase cleans the URL.
// PKCE flow uses ?code=, implicit flow uses #access_token=
const params = new URLSearchParams(window.location.search)
const isAuthCallback =
  params.has('code') ||
  window.location.hash.includes('access_token')

// Capture invite code before Supabase strips query params
const initialInviteCode = params.get('invite')

// modal state: null | 'login' | 'onboarding' | 'editName' | 'joinLeague' | 'createLeague' | 'myLeagues'

export default function App({ initialTab = null, onActiveTabChange }) {
  // Demo mode skips login, so open straight onto the league rather than the
  // landing page (the logo still goes there).
  const [activeTab, setActiveTab] = useState(initialTab)
  const [session, setSession] = useState(undefined) // undefined = loading, null = logged out
  const [context, setContext] = useState(null)       // { group, membership } once ready
  const [inviteCode] = useState(initialInviteCode)
  const [modal, setModal] = useState(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (data.session && isAuthCallback) {
        setActiveTab('picks')
        // Show onboarding if this is a first-time login (no display name set yet)
        if (!data.session.user.user_metadata?.display_name) {
          setModal('onboarding')
        }
      }
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session)
      if (!session) { setContext(null); setActiveTab(null); setModal(null) }
      if (event === 'SIGNED_IN') {
        setActiveTab('picks')
        setModal(prev => {
          // Don't override onboarding if already set; close login if open
          if (prev === 'login') return null
          return prev
        })
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => { onActiveTabChange?.(activeTab) }, [activeTab, onActiveTabChange])

  // Auto-load context when session is available and user has memberships
  useEffect(() => {
    if (!session || context) return
    supabase
      .from('group_members')
      .select('*, groups(*)')
      .eq('user_id', session.user.id)
      .order('joined_at')
      .then(({ data }) => {
        if (data?.length === 1) {
          setContext({ group: data[0].groups, membership: data[0] })
        }
        // Multiple leagues: leave context null — user picks via My Leagues
      })
  }, [session?.user?.id])

  const displayName =
    session?.user?.user_metadata?.display_name ||
    context?.membership?.display_name ||
    session?.user?.email?.split('@')[0] ||
    ''

  function handleOnboardingDone(name, leagueContext) {
    setModal(null)
    if (leagueContext) {
      setContext(leagueContext)
      setActiveTab('draft')
    }
  }

  function handleLeagueDone(leagueContext) {
    setModal(null)
    setContext(leagueContext)
  }

  function renderTab() {
    if (activeTab === null) return <Landing onEnter={DEMO_MODE ? () => setActiveTab('picks') : undefined} />

    if (activeTab === 'picks') {
      if (session === undefined) return null
      if (!session) return (
        <p className="text-h3 text-tertiary">
          <button onClick={() => setModal('login')} className="text-primary underline bg-transparent border-none cursor-pointer">Log in</button>{' '}
          to see your picks and points.
        </p>
      )
      return (
        <PicksAndPoints
          context={context}
          onJoinLeague={() => setModal('joinLeague')}
          onCreateLeague={() => setModal('createLeague')}
        />
      )
    }

    if (activeTab === 'fixtures') return <Fixtures context={context} />

    if (activeTab === 'results') return <Results context={context} />

    if (activeTab === 'draft') {
      if (session === undefined) return null
      if (!session) return (
        <p className="text-h3 text-tertiary">
          <button onClick={() => setModal('login')} className="text-primary underline bg-transparent border-none cursor-pointer">Log in</button>{' '}
          to access the draft.
        </p>
      )
      if (!context) return <GroupFlow user={session.user} inviteCode={inviteCode} onReady={setContext} />
      return <Draft context={context} />
    }

    if (activeTab === 'rules') return <Rules />

    if (activeTab === 'admin') {
      if (session === undefined) return null
      if (!session) return (
        <p className="text-h3 text-tertiary">
          <button onClick={() => setModal('login')} className="text-primary underline bg-transparent border-none cursor-pointer">Log in</button>{' '}
          to access admin.
        </p>
      )
      if (!context) return <GroupFlow user={session.user} inviteCode={inviteCode} onReady={setContext} />
      return <Admin context={context} session={session} />
    }
  }

  const showAdmin = !!session && (
    context?.group?.commissioner_id === session.user.id ||
    session.user.email === SUPERADMIN_EMAIL
  )

  return (
    <div className="min-h-screen bg-white">
      {/* Demo enter page is just Occy, the headline and the button: no nav. */}
      {!(DEMO_MODE && activeTab === null) && <Nav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onLogoClick={() => setActiveTab(null)}
        session={session}
        displayName={displayName}
        leagueName={context?.group?.name}
        showAdmin={showAdmin}
        onSignOut={DEMO_MODE ? null : () => supabase.auth.signOut()}
        onLoginClick={() => setModal('login')}
        onEditName={() => setModal('editName')}
        onJoinLeague={() => setModal('joinLeague')}
        onCreateLeague={() => setModal('createLeague')}
        onMyLeagues={() => setModal('myLeagues')}
      />}
      <main className="px-8 lg:px-[68px] py-16 lg:py-[91px]">
        {renderTab()}
      </main>

      {modal === 'login' && (
        <LoginModal inviteCode={inviteCode} onClose={() => setModal(null)} />
      )}
      {modal === 'onboarding' && session && (
        <OnboardingModal
          user={session.user}
          inviteCode={inviteCode}
          onDone={handleOnboardingDone}
          onSkip={() => setModal(null)}
        />
      )}
      {modal === 'editName' && session && (
        <EditNameModal
          currentName={displayName}
          onDone={(newName) => {
            setModal(null)
            setContext(prev =>
              prev ? { ...prev, membership: { ...prev.membership, display_name: newName } } : prev
            )
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'joinLeague' && session && (
        <JoinLeagueModal
          user={session.user}
          displayName={displayName}
          onDone={handleLeagueDone}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'createLeague' && session && (
        <CreateLeagueModal
          user={session.user}
          displayName={displayName}
          onDone={handleLeagueDone}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'myLeagues' && session && (
        <MyLeaguesModal
          user={session.user}
          context={context}
          onSwitch={(newContext) => { setContext(newContext); setModal(null) }}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  )
}
