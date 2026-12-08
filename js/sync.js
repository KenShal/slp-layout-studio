// Accounts, projects and live saving through Supabase. Without config the app runs local-only.
// The database (supabase/schema.sql) enforces every permission; this file only mirrors the rules in the UI.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const enabled = !!(SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase);
let sb = null, hooks = {}, user = null;
let pid = null, myRole = enabled ? 'none' : 'local', channel = null;
let revs = new Map(), synced = new Map(), syncedCats = '';
let online = false, saving = false, pending = null, busy = false, refetchT = null, knownName = null, tries = 0;
// true while we hold edits the server has not seen yet; remote copies must never overwrite them
const localBusy = () => busy || !!pending || !!(hooks.isDirty && hooks.isDirty());

export const role = () => myRole;               // local | none | viewer | editor | admin | owner
export const projectId = () => pid;
export const email = () => user?.email?.toLowerCase() || null;
export const status = () => ({ enabled, user: email(), role: myRole, online, saving, project: pid });
const note = () => hooks.onStatus && hooks.onStatus();
const layoutData = l => ({ w: l.w, h: l.h, snap: l.snap, spaces: l.spaces, lines: l.lines, labels: l.labels, rel: l.rel, ...(l.study ? { study: l.study } : {}) });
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
export async function renameProject(name) { const { error } = await sb.from('projects').update({ name }).eq('id', pid); if (!error) knownName = name.trim(); return { error: msg(error) }; }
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
  channel = sb.channel('p-' + id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'layouts', filter: `project_id=eq.${id}` }, onRemoteEvent)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'categories', filter: `project_id=eq.${id}` }, onRemoteEvent)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'projects', filter: `id=eq.${id}` }, onRemoteEvent)
    .subscribe(s => { online = s === 'SUBSCRIBED'; note(); });
  return res;
}
export function closeProject() {
  if (channel) { sb.removeChannel(channel); channel = null; }
  pid = null; myRole = enabled ? 'none' : 'local'; revs = new Map(); synced = new Map(); syncedCats = ''; pending = null; online = false;
}
function onRemoteEvent(ev) {
  const row = ev.new || ev.old || {};
  if (ev.table === 'layouts' && ev.eventType !== 'DELETE' && revs.get(row.id) === row.rev) return; // our own write echoing back
  scheduleRefresh(400);
}
function scheduleRefresh(ms) { clearTimeout(refetchT); refetchT = setTimeout(refresh, ms); }
async function refresh() {
  const id = pid; if (!id) return;
  if (localBusy()) { if (++tries < 25) scheduleRefresh(700); return; } // wait until our own edits are saved
  tries = 0;
  const r = await fetchAll(id, true);
  if (r.deferred) return scheduleRefresh(700);
  if (!r.error && r.project) hooks.onRemote(r.project);
}
async function fetchAll(id, quiet) {
  if (!id) return { error: 'No project' };
  const [pr, lr, cr] = await Promise.all([
    sb.from('projects').select('id,name').eq('id', id).maybeSingle(),
    sb.from('layouts').select('id,name,position,rev,data').eq('project_id', id).order('position'),
    sb.from('categories').select('name,color,position').eq('project_id', id).order('position'),
  ]);
  if (pr.error || lr.error || cr.error || !pr.data) { online = false; note(); return { error: msg(pr.error || lr.error || cr.error) || 'Project not found' }; }
  if (id !== pid) return { error: 'stale' };
  const cats = cr.data.length ? JSON.stringify(cr.data.map(c => ({ name: c.name, color: c.color }))) : '';
  if (quiet) {
    if (localBusy()) return { deferred: true }; // user edited while we were downloading: drop this copy
    const same = lr.data.length === revs.size && lr.data.every(r => revs.get(r.id) === r.rev) && cats === syncedCats && pr.data.name === knownName;
    if (same) return { unchanged: true };       // only an echo of our own save: nothing to apply
  }
  knownName = pr.data.name;
  revs = new Map(lr.data.map(r => [r.id, r.rev]));
  synced = new Map(lr.data.map(r => [r.id, JSON.stringify({ name: r.name, position: r.position, data: r.data })]));
  const project = {
    name: pr.data.name,
    categories: cr.data.length ? cr.data.map(c => ({ name: c.name, color: c.color })) : null,
    layouts: lr.data.map(r => ({ ...(r.data || {}), id: r.id, name: r.name })),
  };
  syncedCats = project.categories ? JSON.stringify(project.categories) : '';
  note();
  return { project };
}

// ---------- saving ----------
const canWrite = () => ['owner', 'admin', 'editor'].includes(myRole);
export function push(P) {
  if (!enabled || !pid || !canWrite()) return;
  pending = { P, id: pid }; if (!busy) drain();
}
async function drain() {
  busy = true;
  while (pending) { const job = pending; pending = null; if (job.id === pid) await pushNow(job.P, job.id); }
  busy = false;
}
async function pushNow(P, id) {
  saving = true; note();
  let conflict = false, failed = null;
  const seen = new Set();
  for (const [i, l] of P.layouts.entries()) {
    seen.add(l.id);
    const row = { name: l.name, position: i, data: layoutData(l) }, js = JSON.stringify(row);
    if (synced.get(l.id) === js) continue;
    if (!revs.has(l.id)) {
      const { data, error } = await sb.from('layouts').insert({ project_id: id, id: l.id, ...row }).select('rev').single();
      if (error) { failed = msg(error); conflict = true; continue; }
      revs.set(l.id, data.rev); synced.set(l.id, js);
    } else {
      const { data, error } = await sb.from('layouts').update(row).eq('project_id', id).eq('id', l.id).eq('rev', revs.get(l.id)).select('rev');
      if (error || !data.length) { failed = msg(error); conflict = true; continue; }
      revs.set(l.id, data[0].rev); synced.set(l.id, js);
    }
  }
  for (const lid of [...revs.keys()]) if (!seen.has(lid)) {
    const { data, error } = await sb.from('layouts').delete().eq('project_id', id).eq('id', lid).select('id');
    if (!error && data.length) { revs.delete(lid); synced.delete(lid); } else { failed = msg(error) || 'Only owners and admins can delete layouts'; conflict = true; }
  }
  const cats = JSON.stringify(P.categories);
  if (['owner', 'admin'].includes(myRole) && cats !== syncedCats) {
    const { error } = await sb.rpc('replace_categories', { p_project: id, cats: P.categories });
    if (!error) syncedCats = cats; else failed = msg(error);
  }
  saving = false; note();
  if (failed && hooks.onError) hooks.onError(failed);
  if (conflict && id === pid && !pending) { const r = await fetchAll(id); if (!r.error && r.project) hooks.onRemote(r.project); } // someone else changed it first: take theirs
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
