// Shared editing through Supabase. Without config the app runs local-only.
// The database (see supabase/schema.sql) enforces who can write; this file only mirrors those rules in the UI.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const enabled = !!(SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase);
let sb = null, hooks = {}, user = null, myRole = enabled ? 'viewer' : 'local';
let revs = new Map();          // layout id -> rev we last saw
let synced = new Map();        // layout id -> JSON we last saved/loaded
let syncedCats = '';
let online = false, saving = false, pending = null, busy = false, refetchT = null;

export const role = () => myRole;
export const status = () => ({ enabled, user: user?.email || null, role: myRole, online, saving });
const note = () => hooks.onStatus && hooks.onStatus();

const layoutData = l => ({ w: l.w, h: l.h, snap: l.snap, spaces: l.spaces, lines: l.lines, labels: l.labels, rel: l.rel });

export async function init(h) {
  hooks = h;
  if (!enabled) { note(); return; }
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  const { data } = await sb.auth.getSession();
  await setUser(data.session?.user || null);
  sb.auth.onAuthStateChange((_e, session) => { const u = session?.user || null; if ((u?.id || null) !== (user?.id || null)) setUser(u).then(() => fetchAll(true)); });
  // strip the one-time sign-in code from the address bar
  if (/[?&#](code|access_token|error)=/.test(location.href)) history.replaceState(null, '', location.pathname);
  await fetchAll(true);
  sb.channel('slp-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'layouts' }, onRemoteEvent)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, onRemoteEvent)
    .subscribe(s => { online = s === 'SUBSCRIBED'; note(); });
}
async function setUser(u) {
  user = u; myRole = 'viewer';
  if (u) {
    const { data, error } = await sb.rpc('my_role');
    if (!error && (data === 'editor' || data === 'admin')) myRole = data;
  }
  note();
}
function onRemoteEvent(ev) {
  const row = ev.new || ev.old || {};
  if (ev.table === 'layouts' && ev.eventType !== 'DELETE' && revs.get(row.id) === row.rev) return; // our own write echoing back
  clearTimeout(refetchT); refetchT = setTimeout(() => fetchAll(false), 400);
}

async function fetchAll(first) {
  const [lr, cr] = await Promise.all([
    sb.from('layouts').select('id,name,position,rev,data').order('position'),
    sb.from('categories').select('name,color,position').order('position'),
  ]);
  if (lr.error || cr.error) { online = false; note(); console.warn(lr.error || cr.error); return; }
  online = true;
  if (!lr.data.length && myRole === 'admin') {   // first run: the admin's current layouts fill the empty database
    const seed = hooks.getProject() || hooks.seedIfEmpty();
    revs = new Map(); synced = new Map(); syncedCats = '';
    await pushNow(seed, true); return;
  }
  const local = hooks.getProject();
  const project = {
    colorMode: local?.colorMode, active: local?.active,
    categories: cr.data.length ? cr.data.map(c => ({ name: c.name, color: c.color })) : local?.categories,
    layouts: lr.data.map(r => ({ ...(r.data || {}), id: r.id, name: r.name })),
  };
  revs = new Map(lr.data.map(r => [r.id, r.rev]));
  synced = new Map(lr.data.map(r => [r.id, JSON.stringify({ name: r.name, position: r.position, data: r.data })]));
  syncedCats = JSON.stringify(project.categories);
  if (!lr.data.length) project.layouts = local?.layouts || [];
  hooks.onRemote(project);
  note();
}

export function push(P) {
  if (!enabled || !(myRole === 'editor' || myRole === 'admin')) return;
  pending = P; if (!busy) drain();
}
async function drain() {
  busy = true;
  while (pending) { const P = pending; pending = null; await pushNow(P, false); }
  busy = false;
}
async function pushNow(P, all) {
  saving = true; note();
  let conflict = false;
  const seen = new Set();
  for (const [i, l] of P.layouts.entries()) {
    seen.add(l.id);
    const row = { name: l.name, position: i, data: layoutData(l) }, js = JSON.stringify(row);
    if (!all && synced.get(l.id) === js) continue;
    if (!revs.has(l.id)) {
      const { data, error } = await sb.from('layouts').insert({ id: l.id, ...row }).select('rev').single();
      if (error) { console.warn(error); conflict = true; continue; }
      revs.set(l.id, data.rev); synced.set(l.id, js);
    } else {
      const { data, error } = await sb.from('layouts').update(row).eq('id', l.id).eq('rev', revs.get(l.id)).select('rev');
      if (error || !data.length) { conflict = true; continue; }
      revs.set(l.id, data[0].rev); synced.set(l.id, js);
    }
  }
  for (const id of [...revs.keys()]) if (!seen.has(id)) {
    const { error } = await sb.from('layouts').delete().eq('id', id);
    if (!error) { revs.delete(id); synced.delete(id); } else conflict = true;
  }
  const cats = JSON.stringify(P.categories);
  if (myRole === 'admin' && cats !== syncedCats) {
    const { error } = await sb.rpc('replace_categories', { cats: P.categories });
    if (!error) syncedCats = cats; else console.warn(error);
  }
  saving = false; note();
  if (conflict) await fetchAll(false); // someone else changed it first: take theirs
}

export async function signIn(email) {
  if (!enabled) return { error: 'Shared editing is not set up' };
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } });
  return { error: error?.message };
}
export async function signOut() { if (sb) { await sb.auth.signOut(); await setUser(null); await fetchAll(false); } }
export async function listEditors() { const { data } = await sb.from('editors').select('email,role').order('email'); return data || []; }
export async function upsertEditor(email, role) { const { error } = await sb.from('editors').upsert({ email, role }); return { error: error?.message }; }
export async function removeEditor(email) {
  if (email === user?.email?.toLowerCase()) return { error: "You can't remove yourself" };
  const { error } = await sb.from('editors').delete().eq('email', email); return { error: error?.message };
}
