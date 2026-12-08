// Accounts, projects and live saving through Supabase. Without config the app runs local-only.
// The database (supabase/schema.sql) enforces every permission; this file only mirrors the rules in the UI.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const enabled = !!(SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase);
let sb = null, hooks = {}, user = null;
let pid = null, myRole = enabled ? 'none' : 'local', channel = null;
let revs = new Map(), synced = new Map(), syncedCats = '', projName = '';
let online = false, saving = false, pending = null, busy = false;

export const role = () => myRole;               // local | none | viewer | editor | admin | owner
export const projectId = () => pid;
export const email = () => user?.email?.toLowerCase() || null;
export const status = () => ({ enabled, user: email(), role: myRole, online, saving, project: pid });
const note = () => hooks.onStatus && hooks.onStatus();
const layoutData = l => ({ w: l.w, h: l.h, snap: l.snap, spaces: l.spaces, lines: l.lines, labels: l.labels, rel: l.rel, ...(l.study ? { study: l.study } : {}) });
// key-order-independent JSON (jsonb from the database sorts keys differently from the app)
const stable = v => JSON.stringify(v, (_k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, k) => (o[k] = x[k], o), {}) : x);
const sig = (l, position) => stable({ name: l.name, position, data: layoutData(l) });
const fromRow = r => { const l = { ...(r.data || {}), id: r.id, name: r.name }; return hooks.clean ? hooks.clean(l) : l; };
const msg = e => e ? (e.message || String(e)) : null;

export async function init(h) {
  hooks = h;
  if (!enabled) return;
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  const { data } = await sb.auth.getSession();
  user = data.session?.user || null;
  if (/[?&#](code|access_token|error)=/.test(location.href)) history.replaceState(null, '', location.pathname);
  sb.auth.onAuthStateChange((_e, session) => {
    const u = session?.user || null;
    if ((u?.id || null) !== (user?.id || null)) { user = u; closeProject(); hooks.onAuth && hooks.onAuth(); }
  });
}

// ---------- sign in with a 6-digit email code (a link in the same email also works) ----------
export async function sendCode(addr) {
  const { error } = await sb.auth.signInWithOtp({ email: addr, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
  return { error: msg(error) };
}
export async function verifyCode(addr, code) {
  let { error } = await sb.auth.verifyOtp({ email: addr, token: code, type: 'email' });
  if (error) ({ error } = await sb.auth.verifyOtp({ email: addr, token: code, type: 'signup' })); // first-time accounts
  return { error: msg(error) };
}
export async function signInPassword(addr, password) {
  const { error } = await sb.auth.signInWithPassword({ email: addr, password });
  return { error: msg(error) };
}
export async function signOut() { closeProject(); if (sb) await sb.auth.signOut(); user = null; }

// ---------- projects ----------
export async function listProjects() {
  if (!user) return [];
  const { data, error } = await sb.from('project_members').select('role, projects(id, name, updated_at)').eq('email', email());
  if (error) return [];
  return data.filter(r => r.projects).map(r => ({ id: r.projects.id, name: r.projects.name, updated: r.projects.updated_at, role: r.role }))
    .sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
}
export async function createProject(name) {
  const { data, error } = await sb.rpc('create_project', { p_name: name });
  return { id: data, error: msg(error) };
}
export async function renameProject(name) { const { error } = await sb.from('projects').update({ name }).eq('id', pid); if (!error) projName = name.trim(); return { error: msg(error) }; }
export async function deleteProject() {
  const id = pid; closeProject();
  const { data, error } = await sb.from('projects').delete().eq('id', id).select('id');
  return { error: msg(error) || (!data?.length ? 'Only the owner can delete this project' : null) };
}

export async function openProject(id) {
  closeProject();
  pid = id;
  const { data: me } = await sb.from('project_members').select('role').eq('project_id', id).eq('email', email()).maybeSingle();
  if (!me) { pid = null; return { error: 'You are not a member of this project' }; }
  myRole = me.role;
  const res = await fetchAll(id);
  if (res.error) { pid = null; myRole = 'none'; return res; }
  let first = true;
  channel = sb.channel('p-' + id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'layouts', filter: `project_id=eq.${id}` }, onRemoteEvent)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'categories', filter: `project_id=eq.${id}` }, onRemoteEvent)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'projects', filter: `id=eq.${id}` }, onRemoteEvent)
    .subscribe(s => {
      online = s === 'SUBSCRIBED'; note();
      if (online && !first) resync(); // reconnected (e.g. an iPad waking up): catch up on anything we missed
      if (online) first = false;
    });
  return res;
}
export function closeProject() {
  if (channel) { sb.removeChannel(channel); channel = null; }
  pid = null; myRole = enabled ? 'none' : 'local'; revs = new Map(); synced = new Map(); syncedCats = ''; projName = '';
  pending = null; online = false; clearRemote(); clearTimeout(kickT); clearTimeout(retryT);
}
async function fetchAll(id) {
  if (!id) return { error: 'No project' };
  const [pr, lr, cr] = await Promise.all([
    sb.from('projects').select('id,name').eq('id', id).maybeSingle(),
    sb.from('layouts').select('id,name,position,rev,data').eq('project_id', id).order('position'),
    sb.from('categories').select('name,color,position').eq('project_id', id).order('position'),
  ]);
  if (pr.error || lr.error || cr.error || !pr.data) { online = false; note(); return { error: msg(pr.error || lr.error || cr.error) || 'Project not found' }; }
  if (id !== pid) return { error: 'stale' };
  const layouts = lr.data.map(fromRow);
  revs = new Map(lr.data.map(r => [r.id, r.rev]));
  synced = new Map(layouts.map((l, i) => [l.id, sig(l, lr.data[i].position)]));
  projName = pr.data.name;
  const project = { name: pr.data.name, categories: cr.data.length ? cr.data.map(c => ({ name: c.name, color: c.color })) : null, layouts };
  syncedCats = project.categories ? stable(project.categories) : '';
  note();
  return { project };
}

// ---------- live updates from other people ----------
// Remote changes are applied per layout and merged per item against the last copy both sides agreed on, so an
// edit made here (saved, being saved, or still waiting for the save timer) is never replaced by an older copy.
// Our own writes come back through Realtime too; they are recognised by their rev and ignored.
let remoteIds = new Set(), remoteDel = new Set(), conflictIds = new Set(), remoteCats = false, kickT = null, retryT = null;
const clearRemote = () => { remoteIds = new Set(); remoteDel = new Set(); conflictIds = new Set(); remoteCats = false; };
const hasRemote = () => remoteIds.size || remoteDel.size || remoteCats;
const canApply = () => !hooks.canApply || hooks.canApply();
function onRemoteEvent(ev) {
  const nw = ev.new && Object.keys(ev.new).length ? ev.new : null, row = nw || ev.old || {};
  if (ev.table === 'layouts') {
    if (ev.eventType === 'DELETE') { if (row.id && revs.has(row.id)) remoteDel.add(row.id); }
    else if (row.id && !(revs.get(row.id) >= row.rev)) remoteIds.add(row.id); // a rev we already have = our own echo
  } else if (ev.table === 'categories') remoteCats = true;
  else if (ev.table === 'projects' && nw && nw.name && nw.name !== projName) { projName = nw.name; hooks.onRemote && hooks.onRemote({ name: nw.name }); }
  kick();
}
export function kick(ms = 120) { // run queued remote work (the app calls this when a drag or text edit ends)
  clearTimeout(kickT); kickT = setTimeout(() => { if (!busy && pid) drain(); }, ms);
}
async function resync() { // after a reconnect: compare revs and queue whatever changed
  const id = pid; if (!id) return;
  const { data, error } = await sb.from('layouts').select('id,rev').eq('project_id', id);
  if (error || id !== pid) return;
  const there = new Set(data.map(r => r.id));
  for (const r of data) if (!(revs.get(r.id) >= r.rev)) remoteIds.add(r.id);
  for (const lid of revs.keys()) if (!there.has(lid)) remoteDel.add(lid);
  remoteCats = true;
  const { data: pr } = await sb.from('projects').select('name').eq('id', id).maybeSingle();
  if (pr && pr.name !== projName && id === pid) { projName = pr.name; hooks.onRemote && hooks.onRemote({ name: pr.name }); }
  kick(0);
}
async function pullRemote() {
  const id = pid, ids = [...remoteIds], del = [...remoteDel], conf = conflictIds, cats = remoteCats;
  remoteIds = new Set(); remoteDel = new Set(); conflictIds = new Set(); remoteCats = false;
  const [lr, gone, cr] = await Promise.all([
    ids.length ? sb.from('layouts').select('id,name,position,rev,data').eq('project_id', id).in('id', ids) : { data: [] },
    del.length ? sb.from('layouts').select('id').eq('project_id', id).in('id', del) : { data: [] },
    cats ? sb.from('categories').select('name,color,position').eq('project_id', id).order('position') : { data: null },
  ]);
  if (id !== pid) return;
  if (lr.error || gone.error || cr.error) { // try again shortly
    ids.forEach(x => remoteIds.add(x)); del.forEach(x => remoteDel.add(x)); conf.forEach(x => conflictIds.add(x)); remoteCats = remoteCats || cats;
    clearTimeout(retryT); retryT = setTimeout(() => kick(0), 4000); return;
  }
  // everything below runs in one tick, against the app's current state
  const P = hooks.local && hooks.local(); if (!P) return;
  const out = { upsert: [], remove: [] }; let repush = false, denied = false;
  const stillThere = new Set(gone.data.map(r => r.id));
  for (const lid of del) if (revs.has(lid) && !stillThere.has(lid)) { revs.delete(lid); synced.delete(lid); out.remove.push(lid); }
  for (const r of lr.data) {
    if (revs.get(r.id) >= r.rev) { if (conf.has(r.id)) denied = true; continue; } // nothing newer: the save was refused, not raced
    const remote = fromRow(r), i = P.layouts.findIndex(l => l.id === r.id);
    const base = synced.has(r.id) ? JSON.parse(synced.get(r.id)) : null;
    revs.set(r.id, r.rev); synced.set(r.id, sig(remote, r.position));
    if (i < 0) { if (!base) out.upsert.push({ layout: remote, position: r.position }); else repush = true; continue; } // gone here = deleted here, keep that
    const local = P.layouts[i], mine = JSON.parse(sig(local, i));
    if (!base || (mine.name === base.name && stable(mine.data) === stable(base.data))) { out.upsert.push({ layout: remote, position: r.position }); continue; }
    out.upsert.push({ layout: merge3(base, local, remote), position: r.position }); repush = true;
  }
  if (cr.data) {
    const rc = cr.data.length ? cr.data.map(c => ({ name: c.name, color: c.color })) : null, rs = rc ? stable(rc) : '';
    if (rs !== syncedCats) { const dirty = stable(P.categories) !== syncedCats; syncedCats = rs; if (rc && !dirty) out.categories = rc; else if (dirty) repush = true; }
  }
  if (out.upsert.length || out.remove.length || out.categories) hooks.onRemote && hooks.onRemote(out);
  if (denied && hooks.onError) hooks.onError('this change was not accepted. You may no longer have edit access; reopen the project.');
  if (repush) pending = { P: hooks.local(), id };
}
// three-way merge of one layout: base = last agreed copy, local = this browser, remote = newest from the database
const eq = (a, b) => stable(a) === stable(b);
function mergeList(b = [], l = [], r = []) {
  const B = new Map(b.map(o => [o.id, o])), L = new Map(l.map(o => [o.id, o])), R = new Map(r.map(o => [o.id, o])), out = [];
  for (const o of l) {
    const bo = B.get(o.id), ro = R.get(o.id);
    if (!bo) { out.push(o); continue; }                   // added here
    if (!ro) { if (!eq(o, bo)) out.push(o); continue; }   // deleted there (kept only if we changed it meanwhile)
    out.push(eq(o, bo) && !eq(o, ro) ? ro : o);           // changed there only → theirs; otherwise ours
  }
  for (const ro of r) if (!L.has(ro.id) && !B.has(ro.id)) out.push(ro); // added there; deleted here stays deleted
  return out;
}
function mergeMap(b = {}, l = {}, r = {}) {
  const out = {};
  for (const k of new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)])) {
    const v = eq(l[k], b[k]) ? r[k] : l[k];
    if (v !== undefined) out[k] = v;
  }
  return out;
}
function merge3(base, local, remote) {
  const b = { ...base.data, name: base.name }, m = { id: local.id };
  for (const k of ['name', 'w', 'h', 'snap']) m[k] = eq(local[k], b[k]) ? remote[k] : local[k];
  for (const k of ['spaces', 'lines', 'labels']) m[k] = mergeList(b[k], local[k], remote[k]);
  m.rel = mergeMap(b.rel, local.rel, remote.rel);
  const st = eq(local.study, b.study) ? remote.study : local.study; if (st) m.study = st;
  return hooks.clean ? hooks.clean(m) : m;
}

// ---------- saving ----------
const canWrite = () => ['owner', 'admin', 'editor'].includes(myRole);
export function push(P) {
  if (!enabled || !pid || !canWrite()) return;
  pending = { P, id: pid }; if (!busy) drain();
}
export const unsaved = () => !!(pending || busy || hasRemote());
async function drain() {
  busy = true;
  try {
    while (pid && (pending || (hasRemote() && canApply()))) {
      if (hasRemote() && canApply()) await pullRemote();      // merge others' changes first so our save carries the right rev
      const job = pending; pending = null;
      if (job && job.id === pid) await pushNow(job.P, job.id);
    }
  } finally { busy = false; saving = false; note(); }
}
async function pushNow(P, id) {
  saving = true; note();
  let failed = null, retry = false;
  const seen = new Set();
  for (const [i, l] of P.layouts.entries()) {
    seen.add(l.id);
    const row = { name: l.name, position: i, data: layoutData(l) }, js = sig(l, i);
    if (synced.get(l.id) === js) continue;
    if (!revs.has(l.id)) {
      const { data, error } = await sb.from('layouts').insert({ project_id: id, id: l.id, ...row }).select('rev').single();
      if (id !== pid) return;
      if (error) { failed = msg(error); retry = !/duplicate|violat|permission|denied|at most/i.test(failed); if (/duplicate/i.test(failed)) { remoteIds.add(l.id); conflictIds.add(l.id); } continue; }
      revs.set(l.id, data.rev); synced.set(l.id, js);
    } else {
      const { data, error } = await sb.from('layouts').update(row).eq('project_id', id).eq('id', l.id).eq('rev', revs.get(l.id)).select('rev');
      if (id !== pid) return;
      if (error) { failed = msg(error); retry = true; continue; }
      if (!data.length) { remoteIds.add(l.id); conflictIds.add(l.id); continue; } // someone saved this layout first: merge, then save again
      revs.set(l.id, data[0].rev); synced.set(l.id, js);
    }
  }
  for (const lid of [...revs.keys()]) if (!seen.has(lid)) {
    const { data, error } = await sb.from('layouts').delete().eq('project_id', id).eq('id', lid).select('id');
    if (id !== pid) return;
    if (error) { failed = msg(error); retry = true; }
    else if (data.length) { revs.delete(lid); synced.delete(lid); }
    else { failed = 'only owners and admins can delete layouts'; revs.delete(lid); synced.delete(lid); remoteIds.add(lid); } // bring it back
  }
  const cats = stable(P.categories);
  if (['owner', 'admin'].includes(myRole) && cats !== syncedCats) {
    const { error } = await sb.rpc('replace_categories', { p_project: id, cats: P.categories });
    if (id !== pid) return;
    if (!error) syncedCats = cats; else { failed = msg(error); retry = true; }
  }
  if (failed && hooks.onError) hooks.onError(failed);
  if (retry) { clearTimeout(retryT); retryT = setTimeout(() => { if (id === pid && hooks.local && hooks.local()) push(hooks.local()); }, 5000); }
}

// ---------- members ----------
export async function listMembers() {
  const { data } = await sb.from('project_members').select('email,role').eq('project_id', pid).order('email');
  const order = { owner: 0, admin: 1, editor: 2, viewer: 3 };
  return (data || []).sort((a, b) => order[a.role] - order[b.role] || a.email.localeCompare(b.email));
}
export async function addMember(addr, r) { const { error } = await sb.from('project_members').insert({ project_id: pid, email: addr, role: r }); return { error: msg(error) }; }
export async function setMemberRole(addr, r) {
  const { data, error } = await sb.from('project_members').update({ role: r }).eq('project_id', pid).eq('email', addr).select('email');
  return { error: msg(error) || (!data?.length ? "You can't change that member" : null) };
}
export async function removeMember(addr) {
  const { data, error } = await sb.from('project_members').delete().eq('project_id', pid).eq('email', addr).select('email');
  return { error: msg(error) || (!data?.length ? "You can't remove that member" : null) };
}

// ---------- read-only share links (one layout tab; owners/admins manage them) ----------
const TOKEN_RE = /^[A-Za-z0-9_-]{24}$/;
export async function listShares(layoutId) {
  const { data, error } = await sb.from('layout_shares').select('token,created_at,expires_at,created_by').eq('project_id', pid).eq('layout_id', layoutId).order('created_at', { ascending: false });
  return { list: data || [], error: msg(error) };
}
export async function createShare(layoutId, days) {
  const { data, error } = await sb.rpc('create_share', { p_project: pid, p_layout: layoutId, p_days: days || null });
  return { token: TOKEN_RE.test(data || '') ? data : null, error: msg(error) };
}
export async function revokeShare(token) {
  const { data, error } = await sb.from('layout_shares').delete().eq('project_id', pid).eq('token', token).select('token');
  return { error: msg(error) || (!data?.length ? "You can't revoke that link" : null) };
}
export async function getShared(token) {
  if (!sb || !TOKEN_RE.test(token)) return { error: 'This link is not valid.' };
  const { data, error } = await sb.rpc('get_shared_layout', { p_token: token });
  if (error) return { error: 'Could not load this link. Try again in a moment.' };
  if (!data || typeof data !== 'object' || !data.data) return { error: 'This link has expired or was turned off.' };
  return { layout: { ...data.data, name: String(data.name || 'Shared layout').slice(0, 80) }, categories: Array.isArray(data.categories) && data.categories.length ? data.categories : null, updated: data.updated_at };
}
