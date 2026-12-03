-- SLP Studio — multi-project database schema and security rules (v3).
-- Every project is PRIVATE: only its members can see it. Roles per project:
--   owner  : everything, including deleting the project and managing owners
--   admin  : edit layouts, delete layout tabs, manage categories and members (not owners)
--   editor : edit layouts
--   viewer : read only
-- Permission helpers live in the `private` schema, which the public API does not expose.

-- ---------- clean slate (v1/v2 single-project tables) ----------
drop table if exists public.layout_history cascade;
drop table if exists public.layouts cascade;
drop table if exists public.categories cascade;
drop table if exists public.editors cascade;
drop function if exists public.replace_categories(jsonb);
drop function if exists public.my_role();
drop function if exists public.layouts_stamp() cascade;
drop function if exists public.layouts_audit() cascade;
drop function if exists public.editors_stamp() cascade;
drop function if exists public.editors_keep_admin() cascade;
drop function if exists private.is_editor();
drop function if exists private.is_admin();

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- ---------- tables ----------
create table public.projects (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) between 1 and 80),
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  email      text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  role       text not null check (role in ('owner', 'admin', 'editor', 'viewer')),
  added_by   text,
  created_at timestamptz not null default now(),
  primary key (project_id, email)
);
create index project_members_email on public.project_members(email);

create table public.categories (
  project_id uuid not null references public.projects(id) on delete cascade,
  name       text not null check (length(name) between 1 and 60),
  color      text not null check (color ~ '^#[0-9A-F]{6}$'),
  position   int  not null default 0,
  primary key (project_id, name)
);

create table public.layouts (
  project_id uuid not null references public.projects(id) on delete cascade,
  id         text not null check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  name       text not null check (length(name) between 1 and 80),
  position   int  not null default 0,
  rev        bigint not null default 1,
  data       jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 2000000),
  updated_at timestamptz not null default now(),
  updated_by text,
  primary key (project_id, id)
);

create table public.layout_history (
  hist_id    bigint generated always as identity primary key,
  project_id uuid not null,
  layout_id  text not null,
  action     text not null,
  name       text,
  rev        bigint,
  data       jsonb,
  changed_by text,
  changed_at timestamptz not null default now()
);
create index layout_history_project on public.layout_history(project_id, changed_at desc);

-- ---------- permission helpers ----------
create or replace function private.current_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
$$;
create or replace function private.role_in(pid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.project_members m where m.project_id = pid and m.email = private.current_email()
$$;
create or replace function private.can_view(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select private.role_in(pid) is not null $$;
create or replace function private.can_edit(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(private.role_in(pid) in ('owner','admin','editor'), false) $$;
create or replace function private.is_padmin(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(private.role_in(pid) in ('owner','admin'), false) $$;
create or replace function private.is_owner(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(private.role_in(pid) = 'owner', false) $$;

-- ---------- triggers ----------
create or replace function private.projects_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then new.id := old.id; new.created_by := old.created_by; new.created_at := old.created_at; end if;
  new.name := trim(new.name); new.updated_at := now(); return new;
end $$;
create trigger projects_stamp before insert or update on public.projects for each row execute function private.projects_stamp();

create or replace function private.members_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then new.project_id := old.project_id; new.email := old.email;
  else
    new.email := lower(trim(new.email));
    if (select count(*) from public.project_members where project_id = new.project_id) >= 100 then raise exception 'A project can have at most 100 members'; end if;
  end if;
  new.added_by := coalesce(private.current_email(), new.added_by); return new;
end $$;
create trigger members_stamp before insert or update on public.project_members for each row execute function private.members_stamp();

-- a project always keeps at least one owner (unless the whole project is being deleted)
create or replace function private.members_keep_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role <> 'owner')
     and exists (select 1 from public.projects p where p.id = old.project_id)
     and (select count(*) from public.project_members where project_id = old.project_id and role = 'owner') <= 1 then
    raise exception 'A project must keep at least one owner';
  end if;
  return coalesce(new, old);
end $$;
create trigger members_keep_owner before update or delete on public.project_members for each row execute function private.members_keep_owner();

create or replace function private.layouts_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.layouts where project_id = new.project_id) >= 100 then raise exception 'A project can have at most 100 layouts'; end if;
    new.rev := 1;
  else
    new.project_id := old.project_id; new.id := old.id; new.rev := old.rev + 1;
  end if;
  new.updated_at := now(); new.updated_by := private.current_email();
  update public.projects set updated_at = now() where id = new.project_id;
  return new;
end $$;
create trigger layouts_stamp before insert or update on public.layouts for each row execute function private.layouts_stamp();

create or replace function private.layouts_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.layout_history(project_id, layout_id, action, name, rev, data, changed_by) values (old.project_id, old.id, 'delete', old.name, old.rev, old.data, private.current_email());
    return old;
  end if;
  insert into public.layout_history(project_id, layout_id, action, name, rev, data, changed_by) values (new.project_id, new.id, lower(tg_op), new.name, new.rev, new.data, private.current_email());
  return new;
end $$;
create trigger layouts_audit after insert or update or delete on public.layouts for each row execute function private.layouts_audit();

-- ---------- RPCs (the only functions the app calls) ----------
create or replace function public.create_project(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me text := private.current_email(); pid uuid;
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from public.project_members where email = me and role = 'owner') >= 25 then raise exception 'You can own at most 25 projects'; end if;
  insert into public.projects(name, created_by) values (left(trim(p_name), 80), me) returning id into pid;
  insert into public.project_members(project_id, email, role, added_by) values (pid, me, 'owner', me);
  return pid;
end $$;

create or replace function public.replace_categories(p_project uuid, cats jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_padmin(p_project) then raise exception 'Only owners and admins can change categories' using errcode = '42501'; end if;
  if jsonb_typeof(cats) <> 'array' or jsonb_array_length(cats) = 0 or jsonb_array_length(cats) > 200 then raise exception 'Invalid category list'; end if;
  delete from public.categories where project_id = p_project;
  insert into public.categories(project_id, name, color, position)
    select p_project, left(trim(c->>'name'), 60), upper(c->>'color'), (ord - 1)::int
    from jsonb_array_elements(cats) with ordinality as t(c, ord);
end $$;

revoke all on function public.create_project(text), public.replace_categories(uuid, jsonb) from public, anon;
grant execute on function public.create_project(text), public.replace_categories(uuid, jsonb) to authenticated;
revoke all on all functions in schema private from public, anon;
grant execute on function private.current_email(), private.role_in(uuid), private.can_view(uuid), private.can_edit(uuid), private.is_padmin(uuid), private.is_owner(uuid) to authenticated;
revoke all on function private.projects_stamp(), private.members_stamp(), private.members_keep_owner(), private.layouts_stamp(), private.layouts_audit() from authenticated;

-- ---------- row level security ----------
alter table public.projects        enable row level security;  alter table public.projects        force row level security;
alter table public.project_members enable row level security;  alter table public.project_members force row level security;
alter table public.categories      enable row level security;  alter table public.categories      force row level security;
alter table public.layouts         enable row level security;  alter table public.layouts         force row level security;
alter table public.layout_history  enable row level security;  alter table public.layout_history  force row level security;

create policy "members see project"     on public.projects for select to authenticated using (private.can_view(id));
create policy "admins rename project"   on public.projects for update to authenticated using (private.is_padmin(id)) with check (private.is_padmin(id));
create policy "owners delete project"   on public.projects for delete to authenticated using (private.is_owner(id));
-- no insert policy: projects are created only through create_project()

create policy "members see members"     on public.project_members for select to authenticated using (private.can_view(project_id));
create policy "admins add members"      on public.project_members for insert to authenticated
  with check (private.is_padmin(project_id) and (role <> 'owner' or private.is_owner(project_id)));
create policy "admins change members"   on public.project_members for update to authenticated
  using (private.is_padmin(project_id) and (role <> 'owner' or private.is_owner(project_id)))
  with check (private.is_padmin(project_id) and (role <> 'owner' or private.is_owner(project_id)));
create policy "admins remove members, anyone can leave" on public.project_members for delete to authenticated
  using ((private.is_padmin(project_id) and (role <> 'owner' or private.is_owner(project_id))) or email = private.current_email());

create policy "members see categories"  on public.categories for select to authenticated using (private.can_view(project_id));
-- no write policies: categories change only through replace_categories()

create policy "members see layouts"     on public.layouts for select to authenticated using (private.can_view(project_id));
create policy "editors add layouts"     on public.layouts for insert to authenticated with check (private.can_edit(project_id));
create policy "editors change layouts"  on public.layouts for update to authenticated using (private.can_edit(project_id)) with check (private.can_edit(project_id));
create policy "admins delete layouts"   on public.layouts for delete to authenticated using (private.is_padmin(project_id));

create policy "admins read history"     on public.layout_history for select to authenticated using (private.is_padmin(project_id));
-- no write policies on history: only the audit trigger adds rows; nobody can edit or delete them (except by deleting the whole project)

-- ---------- least-privilege grants (signed-out visitors get nothing) ----------
revoke all on public.projects, public.project_members, public.categories, public.layouts, public.layout_history from anon, authenticated;
grant select, update (name), delete on public.projects to authenticated;
grant select, insert, update (role), delete on public.project_members to authenticated;
grant select on public.categories to authenticated;
grant select, insert, update (name, position, data), delete on public.layouts to authenticated;
grant select on public.layout_history to authenticated;

-- ---------- live updates (Realtime applies the same RLS rules per subscriber) ----------
do $$ begin
  begin alter publication supabase_realtime add table public.layouts;    exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.categories; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.projects;   exception when duplicate_object then null; end;
end $$;
