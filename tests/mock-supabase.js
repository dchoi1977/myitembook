/* In-browser stand-in for supabase-js, for local smoke tests only (never shipped: index.html does not load it).
   Gives the app a signed-in member and small in-memory tables so every screen can render without a network. */
(function(){
 const ME = (window.__MOCK_ME = window.__MOCK_ME || { id: "00000000-0000-0000-0000-00000000000a", nickname: "영태", role: window.__MOCK_ROLE || "admin" });
 const now = () => new Date().toISOString();
 const T = window.__T = {
  profiles: [
   { id: ME.id, nickname: ME.nickname, role: ME.role, quiet_view: false, joined_at: new Date(Date.now() - 9 * 864e5).toISOString(), avatar: "stone", avatar_scope: "friends", avatar_v: 0, consent: { version: "cbt-2" } },
   { id: "00000000-0000-0000-0000-00000000000b", nickname: "벗", role: "tester", quiet_view: false, joined_at: now(), avatar: "stone", avatar_scope: "friends", avatar_v: 0 }
  ],
  app_state: [], items: [], cards: [], friendships: [{ id: 1, requester: ME.id, addressee: "00000000-0000-0000-0000-00000000000b", status: "accepted", created_at: now() }],
  reactions: [], words: [], card_views: [], feed_events: [], notifications: [], announcements: [], feedback: [], events: [], reports: [],
  settings: [{ key: "cbt_title", value: "MIB CBT 1기" }, { key: "support_url", value: "" }, { key: "gem_style", value: { mode: window.__GEM || "off" } }, ...(window.__PHASE ? [{ key: "phase", value: window.__PHASE }] : [])],
  heart_notes: [], gem_shapes: [], role_models: [], card_requests: [], my_places: [], app_errors: []
 };
 let idSeq = 1000;
 const RPC = Object.assign({
  my_consent: () => window.__CONSENT || { version: "cbt-2" },
  continue_service: ({ agree, research }) => (window.__CONSENT = { ...(window.__CONSENT || { version: "cbt-2" }), extend: { agree, at: now(), version: "ext-1" }, ...(research == null ? {} : { research }) }),
  // shapes follow the real SQL functions (pg_get_function_result) — keep them in step when an RPC changes
  my_reach: () => ({ visits: 3, visitors: 2 }), my_visitors: () => [], card_words: () => [], my_role_followers: () => 0,
  cohort_summary: () => ({ participants: 9, cap: 30, stones: { 오팔: 3, 호박: 2 }, discovered: 8, steps: 40, logs: 20 }),
  ask_status: () => ({ day: 9, questions: [1, 2, 3].map(i => ({ id: i, ord: i, text: "질문 " + i + "?", hint: "장면 하나", max_len: 80, unlock_day: i, open: true, round: null })) }),
  asks_for_me: () => [], friends_of: () => [], record_view: () => null,
  admin_overview: () => ({ people: T.profiles.map(p => ({ id: p.id, nickname: p.nickname, role: p.role, joined_at: p.joined_at, active_days: 3, analyses: 1, steps: 2, ai_calls: 0 })) }),
  admin_consents: () => T.profiles.map(p => ({ id: p.id, consent: p.consent || {} })), admin_errors: () => [], admin_dashboard: () => ({}), admin_alert_config: () => ({})
 }, window.__RPC || {});

 function builder(table) {
  let rows = null, op = "select", payload = null, filters = [], single = 0, order = null, lim = null;
  const api = {
   select() { return api }, insert(p) { op = "insert"; payload = p; return api }, upsert(p) { op = "upsert"; payload = p; return api },
   update(p) { op = "update"; payload = p; return api }, delete() { op = "delete"; return api },
   eq(c, v) { filters.push(r => r[c] === v); return api }, neq(c, v) { filters.push(r => r[c] !== v); return api },
   in(c, vs) { filters.push(r => vs.includes(r[c])); return api }, is(c, v) { filters.push(r => (r[c] ?? null) === v); return api },
   gt(c, v) { filters.push(r => r[c] > v); return api }, gte(c, v) { filters.push(r => r[c] >= v); return api }, lt(c, v) { filters.push(r => r[c] < v); return api }, lte(c, v) { filters.push(r => r[c] <= v); return api },
   or() { return api }, not() { return api }, contains() { return api }, filter() { return api }, match(o) { Object.entries(o).forEach(([c, v]) => filters.push(r => r[c] === v)); return api },
   order(c, o) { order = [c, !(o && o.ascending === false)]; return api }, limit(n) { lim = n; return api }, range() { return api },
   maybeSingle() { single = 1; return api }, single() { single = 2; return api },
   then(res, rej) { return Promise.resolve(run()).then(res, rej) }
  };
  function run() {
   if (table === "app_state" && window.__SEED !== false && window.__seedState) window.__seedState();
   const tb = T[table] || (T[table] = []);
   const pass = r => filters.every(f => f(r));
   if (op === "insert" || op === "upsert") {
    const arr = (Array.isArray(payload) ? payload : [payload]).map(r => ({ id: r.id ?? ++idSeq, created_at: now(), updated_at: now(), ...r }));
    arr.forEach(r => { const k = r.user_id && table !== "events" && table !== "feed_events" && op === "upsert" ? tb.findIndex(x => x.user_id === r.user_id && (r.key === undefined || x.key === r.key)) : -1; if (k >= 0) tb[k] = { ...tb[k], ...r }; else tb.push(r) });
    rows = arr;
   } else if (op === "update") { rows = tb.filter(pass); rows.forEach(r => Object.assign(r, payload, { updated_at: now() })) }
   else if (op === "delete") { rows = tb.filter(pass); T[table] = tb.filter(r => !pass(r)) }
   else { rows = tb.filter(pass); if (order) rows = [...rows].sort((a, b) => (a[order[0]] > b[order[0]] ? 1 : -1) * (order[1] ? 1 : -1)); if (lim) rows = rows.slice(0, lim) }
   if (single) { if (!rows.length) return single === 2 ? { data: null, error: { code: "PGRST116", message: "no rows" } } : { data: null, error: null }; return { data: rows[0], error: null } }
   return { data: rows, error: null, count: rows.length };
  }
  return api;
 }
 const session = { access_token: "mock", user: { id: ME.id, email: "me@example.com" } };
 const fakeUrl = p => "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#9ab"/></svg>') + "#" + p;
 const client = {
  auth: {
   getSession: async () => ({ data: { session: window.__LOGGED_OUT ? null : session }, error: null }),
   getUser: async () => ({ data: { user: session.user }, error: null }),
   onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
   signInWithPassword: async () => ({ data: { session }, error: null }), signOut: async () => ({ error: null }), updateUser: async () => ({ data: {}, error: null })
  },
  from: builder,
  rpc: async (name, args) => { const f = RPC[name]; if (!f) return { data: null, error: { code: "PGRST202", message: "mock: no rpc " + name } }; try { return { data: await f(args || {}), error: null } } catch (e) { return { data: null, error: { message: String(e) } } } },
  storage: { from: () => ({
   createSignedUrl: async p => ({ data: { signedUrl: fakeUrl(p) }, error: null }),
   createSignedUrls: async ps => ({ data: ps.map(p => ({ path: p, signedUrl: fakeUrl(p) })), error: null }),
   upload: async p => ({ data: { path: p }, error: null }), remove: async () => ({ data: [], error: null }), getPublicUrl: p => ({ data: { publicUrl: fakeUrl(p) } })
  }) },
  functions: { invoke: async (n, o) => ({ data: (window.__FN && window.__FN(n, o && o.body)) || { ok: true }, error: null }) },
  channel: () => { const ch = { on: () => ch, subscribe: () => ch, unsubscribe() {} }; return ch }, removeChannel() {}
 };
 window.supabase = { createClient: () => client };
 // seed a finished first gem so the app opens on the home screen
 window.__seedState = () => { if (!T.app_state.length && typeof demoState === "function") T.app_state.push({ user_id: ME.id, data: demoState(), updated_at: now() }) };
})();
