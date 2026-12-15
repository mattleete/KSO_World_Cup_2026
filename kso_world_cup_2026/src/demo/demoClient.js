// In-memory stand-in for the Supabase client, used when DEMO_MODE is on.
//
// It implements just the parts of supabase-js the app uses: table queries
// (select / insert / update / delete with eq, neq, order, single, maybeSingle,
// the `groups(*)` embed and exact counts), the RPCs in supabase/functions.sql,
// realtime channels, and auth. Nothing leaves the browser: every change lives in
// memory and is gone on reload.
//
// To keep the draft feeling live, the other players are bots: whenever it's a
// bot's turn in an active draft, it picks after a short pause.

import { createSeed, DEMO_USERS } from './seed'
import { TEAMS } from '../data/teams'

const BOT_PICK_DELAY_MS = 1500
const NETWORK_DELAY_MS = 40

// Unique constraints from the real schema, so the app's error handling
// (e.g. "that name is taken") behaves the same in the demo.
const UNIQUE = {
  groups: [['invite_code']],
  group_members: [['group_id', 'user_id'], ['group_id', 'display_name']],
  draft_session: [['group_id']],
  draft_order: [['draft_session_id', 'pick_number']],
  draft_picks: [['draft_session_id', 'pick_number'], ['draft_session_id', 'team_id']],
  draft_preferences: [['group_member_id', 'team_id'], ['group_member_id', 'rank']],
}

const TIMESTAMP_DEFAULTS = {
  groups: 'created_at',
  group_members: 'joined_at',
  draft_session: 'created_at',
  draft_picks: 'picked_at',
}

const clone = v => (v === undefined ? v : structuredClone(v))
const now = () => new Date().toISOString()
const wait = (ms = NETWORK_DELAY_MS) => new Promise(r => setTimeout(r, ms))
const pgError = (message, code = 'P0001') => ({ message, code, details: null, hint: null })

export function createDemoClient() {
  let db = createSeed()
  let role = 'player'
  const channels = new Set()
  const authListeners = new Set()
  const userMeta = {}
  let botTimer = null

  // ── Auth ──────────────────────────────────────────────────────────────────
  function currentUser() {
    const u = DEMO_USERS[role]
    const member = db.group_members.find(m => m.user_id === u.id)
    return {
      id: u.id,
      email: u.email,
      user_metadata: { display_name: userMeta[u.id] ?? member?.display_name ?? '' },
    }
  }
  const currentSession = () => ({ user: currentUser(), access_token: 'demo' })
  const uid = () => DEMO_USERS[role].id

  // ── Realtime ──────────────────────────────────────────────────────────────
  function emit(table, eventType, newRow, oldRow) {
    const row = newRow ?? oldRow
    for (const ch of channels) {
      for (const l of ch.listeners) {
        if (l.type !== 'postgres_changes') continue
        const f = l.filter
        if (f.table !== table) continue
        if (f.event !== '*' && f.event !== eventType) continue
        if (f.filter) {
          const [col, rest] = f.filter.split('=')
          const val = rest.replace(/^eq\./, '')
          if (String(row?.[col]) !== val) continue
        }
        const payload = { eventType, table, schema: 'public', new: clone(newRow) ?? {}, old: clone(oldRow) ?? {} }
        setTimeout(() => l.callback(payload), 0)
      }
    }
    if (table === 'draft_session' || table === 'draft_order') scheduleBot()
  }

  // ── Low-level table writes (all emit realtime events) ─────────────────────
  function checkUnique(table, row, ignoreId) {
    for (const cols of UNIQUE[table] || []) {
      const clash = db[table].find(r => r.id !== ignoreId && cols.every(c => r[c] === row[c]))
      if (clash) {
        return pgError(`duplicate key value violates unique constraint "${table}_${cols.join('_')}_key"`, '23505')
      }
    }
    return null
  }

  function insertRows(table, rows) {
    const created = []
    for (const input of rows) {
      const row = { id: crypto.randomUUID(), ...clone(input) }
      const ts = TIMESTAMP_DEFAULTS[table]
      if (ts && !row[ts]) row[ts] = now()
      const err = checkUnique(table, row)
      if (err) return { error: err }
      db[table].push(row)
      created.push(row)
    }
    created.forEach(r => emit(table, 'INSERT', r, null))
    return { data: created }
  }

  function updateRows(table, match, values) {
    const targets = db[table].filter(match)
    for (const r of targets) {
      const err = checkUnique(table, { ...r, ...values }, r.id)
      if (err) return { error: err }
    }
    const changed = targets.map(r => {
      const old = clone(r)
      Object.assign(r, clone(values))
      return [r, old]
    })
    changed.forEach(([r, old]) => emit(table, 'UPDATE', r, old))
    return { data: changed.map(([r]) => r) }
  }

  function deleteRows(table, match) {
    const removed = db[table].filter(match)
    db[table] = db[table].filter(r => !match(r))
    removed.forEach(r => emit(table, 'DELETE', null, r))
    return { data: removed }
  }

  // ── Query builder ─────────────────────────────────────────────────────────
  class Query {
    constructor(table) {
      this.table = table
      this.op = 'select'
      this.filters = []
      this.orders = []
      this.returning = false
      this.cardinality = null
      this.countMode = null
      this.embedGroups = false
      this.rowLimit = null
    }
    select(columns = '*', opts = {}) {
      if (this.op === 'select') this.countMode = opts.count ?? null
      else this.returning = true
      if (/groups\(\*\)/.test(columns)) this.embedGroups = true
      return this
    }
    insert(rows) { this.op = 'insert'; this.payload = Array.isArray(rows) ? rows : [rows]; return this }
    update(values) { this.op = 'update'; this.payload = values; return this }
    delete() { this.op = 'delete'; return this }
    eq(col, val) { this.filters.push(r => r[col] === val); return this }
    neq(col, val) { this.filters.push(r => r[col] !== val); return this }
    in(col, vals) { this.filters.push(r => vals.includes(r[col])); return this }
    order(col, { ascending = true } = {}) { this.orders.push([col, ascending]); return this }
    limit(n) { this.rowLimit = n; return this }
    single() { this.cardinality = 'single'; return this }
    maybeSingle() { this.cardinality = 'maybe'; return this }
    then(resolve, reject) { return this.run().then(resolve, reject) }
    catch(reject) { return this.run().catch(reject) }

    async run() {
      await wait()
      if (!db[this.table]) return { data: null, error: pgError(`relation "${this.table}" does not exist`, '42P01') }
      const match = r => this.filters.every(f => f(r))
      let rows
      if (this.op === 'insert') {
        const res = insertRows(this.table, this.payload)
        if (res.error) return { data: null, error: res.error }
        rows = res.data
      } else if (this.op === 'update') {
        const res = updateRows(this.table, match, this.payload)
        if (res.error) return { data: null, error: res.error }
        rows = res.data
      } else if (this.op === 'delete') {
        rows = deleteRows(this.table, match).data
      } else {
        rows = db[this.table].filter(match)
      }
      if (this.op !== 'select' && !this.returning) return { data: null, error: null }

      rows = clone(rows)
      for (const [col, asc] of [...this.orders].reverse()) {
        rows.sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (asc ? 1 : -1))
      }
      if (this.rowLimit != null) rows = rows.slice(0, this.rowLimit)
      if (this.embedGroups) {
        rows.forEach(r => { r.groups = clone(db.groups.find(g => g.id === r.group_id) ?? null) })
      }
      const count = this.countMode ? rows.length : null

      if (this.cardinality) {
        if (rows.length > 1 || (rows.length === 0 && this.cardinality === 'single')) {
          return { data: null, count, error: pgError('JSON object requested, multiple (or no) rows returned', 'PGRST116') }
        }
        return { data: rows[0] ?? null, count, error: null }
      }
      return { data: rows, count, error: null }
    }
  }

  // ── Draft helpers (ports of supabase/functions.sql) ───────────────────────
  const isCommissioner = groupId => db.groups.some(g => g.id === groupId && g.commissioner_id === uid())
  const sessionById = id => db.draft_session.find(s => s.id === id)
  const sessionForGroup = groupId => db.draft_session.find(s => s.group_id === groupId)
  const groupOfSession = s => db.groups.find(g => g.id === s?.group_id)

  function recordPick(session, memberId, teamId) {
    if (db.draft_picks.some(p => p.draft_session_id === session.id && p.team_id === teamId)) {
      throw new Error('Team already picked')
    }
    insertRows('draft_picks', [{ draft_session_id: session.id, pick_number: session.current_pick_number, group_member_id: memberId, team_id: teamId }])
    const total = db.draft_order.filter(o => o.draft_session_id === session.id).length
    const values = session.current_pick_number >= total
      ? { status: 'complete', pick_deadline: null }
      : {
          current_pick_number: session.current_pick_number + 1,
          pick_deadline: session.pick_timeout_seconds > 0
            ? new Date(Date.now() + session.pick_timeout_seconds * 1000).toISOString()
            : null,
        }
    updateRows('draft_session', r => r.id === session.id, values)
  }

  const currentOrderEntry = s =>
    db.draft_order.find(o => o.draft_session_id === s.id && o.pick_number === s.current_pick_number)

  function autoDraftForSession(sessionId) {
    const s = sessionById(sessionId)
    if (!s || s.status !== 'active') return
    const entry = currentOrderEntry(s)
    if (!entry) return
    const taken = new Set(db.draft_picks.filter(p => p.draft_session_id === s.id).map(p => p.team_id))
    const pref = db.draft_preferences
      .filter(p => p.group_member_id === entry.group_member_id && !taken.has(p.team_id))
      .sort((a, b) => a.rank - b.rank)[0]
    const teamId = pref?.team_id ?? TEAMS.map(t => t.id).sort((a, b) => a - b).find(id => !taken.has(id))
    if (teamId == null) return
    recordPick(s, entry.group_member_id, teamId)
  }

  // Bots pick for every player who isn't the person viewing the demo.
  function scheduleBot() {
    clearTimeout(botTimer)
    botTimer = setTimeout(() => {
      for (const s of db.draft_session) {
        if (s.status !== 'active') continue
        const entry = currentOrderEntry(s)
        if (!entry) continue
        const member = db.group_members.find(m => m.id === entry.group_member_id)
        if (member && member.user_id !== uid()) {
          autoDraftForSession(s.id)
          return
        }
      }
    }, BOT_PICK_DELAY_MS)
  }

  function snakeFill(sessionId, memberIds, total) {
    const n = memberIds.length
    const rows = []
    for (let i = 0; i < total; i++) {
      const round = Math.floor(i / n)
      const pos = i % n
      rows.push({ draft_session_id: sessionId, pick_number: i + 1, group_member_id: memberIds[round % 2 === 0 ? pos : n - 1 - pos] })
    }
    return rows
  }

  const RPC = {
    auto_draft_for_session: ({ p_draft_session_id }) => autoDraftForSession(p_draft_session_id),

    auto_draft({ p_draft_session_id }) {
      if (!isCommissioner(sessionById(p_draft_session_id)?.group_id)) throw new Error('Not authorized')
      autoDraftForSession(p_draft_session_id)
    },

    make_pick({ p_draft_session_id, p_team_id }) {
      const s = sessionById(p_draft_session_id)
      if (!s) throw new Error('Draft session not found')
      if (s.status !== 'active') throw new Error('Draft is not active')
      const entry = currentOrderEntry(s)
      if (!entry) throw new Error('No pick order entry found')
      const member = db.group_members.find(m => m.id === entry.group_member_id && m.user_id === uid())
      if (!member) throw new Error('It is not your turn')
      recordPick(s, entry.group_member_id, p_team_id)
    },

    commissioner_pick({ p_draft_session_id, p_team_id }) {
      const s = sessionById(p_draft_session_id)
      if (!s || groupOfSession(s)?.commissioner_id !== uid()) throw new Error('Not authorized')
      if (s.status !== 'active') throw new Error('Draft is not active')
      const entry = currentOrderEntry(s)
      if (!entry) throw new Error('No pick order entry found')
      recordPick(s, entry.group_member_id, p_team_id)
    },

    undo_pick({ p_draft_session_id }) {
      const s = sessionById(p_draft_session_id)
      if (!s || groupOfSession(s)?.commissioner_id !== uid()) throw new Error('Not authorized')
      const last = db.draft_picks
        .filter(p => p.draft_session_id === s.id)
        .sort((a, b) => b.pick_number - a.pick_number)[0]
      if (!last) throw new Error('No picks to undo')
      deleteRows('draft_picks', r => r.id === last.id)
      updateRows('draft_session', r => r.id === s.id, { current_pick_number: last.pick_number, status: 'active' })
    },

    reset_draft({ p_group_id }) {
      if (!isCommissioner(p_group_id)) throw new Error('Only the commissioner can reset the draft')
      const s = sessionForGroup(p_group_id)
      if (!s) return
      deleteRows('draft_picks', r => r.draft_session_id === s.id)
      deleteRows('draft_order', r => r.draft_session_id === s.id)
      deleteRows('draft_session', r => r.id === s.id)
    },

    scramble_draft_order({ p_group_id }) {
      if (!isCommissioner(p_group_id)) throw new Error('Only the commissioner can scramble the draft order')
      const s = sessionForGroup(p_group_id)
      if (!s) throw new Error("The draft hasn't started yet")
      if (db.draft_picks.some(p => p.draft_session_id === s.id)) {
        throw new Error("Can't scramble after picks have been made — reset the draft first")
      }
      const ids = db.group_members.filter(m => m.group_id === p_group_id).map(m => m.id)
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[ids[i], ids[j]] = [ids[j], ids[i]]
      }
      if (!ids.length) throw new Error('No players to order')
      const total = db.draft_order.filter(o => o.draft_session_id === s.id).length
      if (!total) throw new Error('No draft order to scramble')
      deleteRows('draft_order', r => r.draft_session_id === s.id)
      insertRows('draft_order', snakeFill(s.id, ids, total))
      updateRows('draft_session', r => r.id === s.id, { current_pick_number: 1 })
    },

    leave_league({ p_group_id }) {
      if (sessionForGroup(p_group_id)) throw new Error("Can't leave after the draft has started — ask the commissioner to reset it first")
      if (isCommissioner(p_group_id)) throw new Error('Transfer the commissioner role or delete the league before leaving')
      deleteRows('group_members', r => r.group_id === p_group_id && r.user_id === uid())
    },

    remove_member({ p_group_id, p_member_id }) {
      if (!isCommissioner(p_group_id)) throw new Error('Only the commissioner can remove members')
      if (sessionForGroup(p_group_id)) throw new Error("Can't remove members after the draft has started — reset the draft first")
      deleteRows('group_members', r => r.id === p_member_id && r.group_id === p_group_id)
    },

    delete_league({ p_group_id }) {
      if (!isCommissioner(p_group_id)) throw new Error('Only the commissioner can delete the league')
      RPC.reset_draft({ p_group_id })
      const memberIds = new Set(db.group_members.filter(m => m.group_id === p_group_id).map(m => m.id))
      deleteRows('draft_preferences', r => memberIds.has(r.group_member_id))
      deleteRows('group_members', r => r.group_id === p_group_id)
      deleteRows('groups', r => r.id === p_group_id)
    },

    admin_remove_member({ p_group_id, p_member_id }) {
      if (!isCommissioner(p_group_id)) throw new Error('Only the commissioner can remove members')
      if (!db.group_members.some(m => m.id === p_member_id && m.group_id === p_group_id)) throw new Error('Member not found in this league')
      const s = sessionForGroup(p_group_id)
      if (s) {
        deleteRows('draft_picks', r => r.draft_session_id === s.id && r.group_member_id === p_member_id)
        deleteRows('draft_order', r => r.draft_session_id === s.id && r.group_member_id === p_member_id)
      }
      deleteRows('draft_preferences', r => r.group_member_id === p_member_id)
      deleteRows('group_members', r => r.id === p_member_id && r.group_id === p_group_id)
    },

    admin_set_member_name({ p_group_id, p_member_id, p_name }) {
      const name = (p_name ?? '').trim()
      if (!isCommissioner(p_group_id)) throw new Error('Only the commissioner can rename members')
      if (!name) throw new Error("Name can't be empty")
      if (db.group_members.some(m => m.group_id === p_group_id && m.display_name === name && m.id !== p_member_id)) {
        throw new Error('Another player in this league already uses that name')
      }
      updateRows('group_members', r => r.id === p_member_id && r.group_id === p_group_id, { display_name: name })
    },

    admin_set_pick_team({ p_pick_id, p_team_id }) {
      if (p_team_id < 1 || p_team_id > 48) throw new Error('Invalid team')
      const pick = db.draft_picks.find(p => p.id === p_pick_id)
      if (!pick || groupOfSession(sessionById(pick.draft_session_id))?.commissioner_id !== uid()) throw new Error('Not authorized')
      if (pick.team_id === p_team_id) return
      const other = db.draft_picks.find(p => p.draft_session_id === pick.draft_session_id && p.team_id === p_team_id)
      if (other) {
        const [a, b] = [clone(pick), clone(other)]
        deleteRows('draft_picks', r => r.id === a.id || r.id === b.id)
        insertRows('draft_picks', [
          { draft_session_id: a.draft_session_id, pick_number: a.pick_number, group_member_id: a.group_member_id, team_id: b.team_id, picked_at: a.picked_at },
          { draft_session_id: b.draft_session_id, pick_number: b.pick_number, group_member_id: b.group_member_id, team_id: a.team_id, picked_at: b.picked_at },
        ])
      } else {
        updateRows('draft_picks', r => r.id === pick.id, { team_id: p_team_id })
      }
    },

    admin_add_pick({ p_group_id, p_member_id, p_team_id }) {
      if (!isCommissioner(p_group_id)) throw new Error('Only the commissioner can add picks')
      if (!db.group_members.some(m => m.id === p_member_id && m.group_id === p_group_id)) throw new Error('Member not found in this league')
      const s = sessionForGroup(p_group_id)
      if (!s) throw new Error("The draft hasn't started yet")
      if (db.draft_picks.some(p => p.draft_session_id === s.id && p.team_id === p_team_id)) throw new Error('That team has already been drafted')
      const next = Math.max(0, ...db.draft_picks.filter(p => p.draft_session_id === s.id).map(p => p.pick_number)) + 1
      insertRows('draft_picks', [{ draft_session_id: s.id, pick_number: next, group_member_id: p_member_id, team_id: p_team_id }])
    },

    upsert_match_result({ p_id, p_team1, p_score1, p_team2, p_score2, p_stage, p_played_at }) {
      if (DEMO_USERS[role].email !== DEMO_USERS.admin.email) throw new Error('Not authorized')
      const values = { team1: p_team1, score1: p_score1, team2: p_team2, score2: p_score2, stage: p_stage, played_at: p_played_at, updated_by: uid(), updated_at: now() }
      if (p_id == null) return insertRows('match_results', [values]).data[0].id
      updateRows('match_results', r => r.id === p_id, values)
      return p_id
    },

    delete_match_result({ p_id }) {
      if (DEMO_USERS[role].email !== DEMO_USERS.admin.email) throw new Error('Not authorized')
      deleteRows('match_results', r => r.id === p_id)
    },

    reset_all_match_results() {
      if (DEMO_USERS[role].email !== DEMO_USERS.admin.email) throw new Error('Not authorized')
      deleteRows('match_results', () => true)
    },

    save_draft_preferences({ p_member_id, p_team_ids }) {
      const member = db.group_members.find(m => m.id === p_member_id)
      if (!member) throw new Error('Member not found')
      if (member.user_id !== uid()) throw new Error('Not authorized')
      deleteRows('draft_preferences', r => r.group_member_id === p_member_id)
      insertRows('draft_preferences', p_team_ids.map((team_id, i) => ({ group_member_id: p_member_id, team_id, rank: i + 1 })))
    },

    set_my_display_name({ p_name }) {
      const name = (p_name ?? '').trim()
      if (!name) throw new Error('Name cannot be empty')
      const mine = db.group_members.filter(m => m.user_id === uid())
      for (const m of mine) {
        if (db.group_members.some(o => o.group_id === m.group_id && o.display_name === name && o.id !== m.id)) {
          throw new Error('That name is already taken in one of your leagues')
        }
      }
      updateRows('group_members', r => r.user_id === uid(), { display_name: name })
    },
  }

  async function rpc(fn, args = {}) {
    await wait()
    const impl = RPC[fn]
    if (!impl) return { data: null, error: pgError(`function ${fn} does not exist`, '42883') }
    try {
      return { data: clone(impl(args)) ?? null, error: null }
    } catch (e) {
      return { data: null, error: pgError(e.message) }
    }
  }

  // ── Channels ──────────────────────────────────────────────────────────────
  function channel(name) {
    const ch = {
      name,
      listeners: [],
      on(type, filter, callback) { this.listeners.push({ type, filter, callback }); return this },
      subscribe(cb) { channels.add(this); cb?.('SUBSCRIBED'); return this },
      // Broadcasts go to other people's browsers; in the demo there are none.
      send() { return Promise.resolve('ok') },
      unsubscribe() { channels.delete(this); return Promise.resolve('ok') },
    }
    return ch
  }

  const auth = {
    async getSession() { return { data: { session: currentSession() }, error: null } },
    onAuthStateChange(cb) {
      authListeners.add(cb)
      return { data: { subscription: { unsubscribe: () => authListeners.delete(cb) } } }
    },
    async signOut() { return { error: null } },
    async signInWithOtp() { return { data: {}, error: null } },
    async updateUser({ data } = {}) {
      if (data?.display_name != null) userMeta[uid()] = data.display_name
      const session = currentSession()
      authListeners.forEach(cb => setTimeout(() => cb('USER_UPDATED', session), 0))
      return { data: { user: session.user }, error: null }
    },
  }

  return {
    from: table => new Query(table),
    rpc,
    channel,
    removeChannel: ch => { channels.delete(ch); return Promise.resolve('ok') },
    auth,
    // Demo-only controls, used by the DemoBar.
    demo: {
      getRole: () => role,
      setRole(next) {
        if (!DEMO_USERS[next]) return
        role = next
        scheduleBot()
      },
      reset() {
        clearTimeout(botTimer)
        db = createSeed()
        Object.keys(userMeta).forEach(k => delete userMeta[k])
      },
    },
  }
}
