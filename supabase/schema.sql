-- SLP Layout Studio — database schema and security rules.
-- Everyone (even signed-out visitors) may READ layouts and categories.
-- Only signed-in users whose verified email is in `editors` may WRITE layouts.
-- Only admins may change categories or the editor list. Every layout change is kept in layout_history.

-- ---------- tables ----------
create table if not exists public.editors (
  email      text primary key check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  role       text not null default 'editor' check (role in ('editor', 'admin')),
  added_by   text,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  name     text primary key check (length(name) between 1 and 60),
  color    text not null check (color ~ '^#[0-9A-F]{6}$'),
  position int  not null default 0
);

create table if not exists public.layouts (
  id         text primary key check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  name       text not null check (length(name) between 1 and 80),
  position   int  not null default 0,
  rev        bigint not null default 1,
  data       jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 2000000),
  updated_at timestamptz not null default now(),
  updated_by text
);

create table if not exists public.layout_history (
  hist_id    bigint generated always as identity primary key,
  layout_id  text not null,
  action     text not null,
  name       text,
  rev        bigint,
  data       jsonb,
  changed_by text,
  changed_at timestamptz not null default now()
);

-- ---------- helper functions (run with definer rights, fixed search_path) ----------
create or replace function public.current_email() returns text
language sql stable security definer set search_path = public as $$
  -- only trust the email once Supabase has confirmed it (magic-link users are confirmed by clicking the link)
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select e.role from public.editors e where e.email = public.current_email()
$$;

create or replace function public.is_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.editors e where e.email = public.current_email())
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.editors e where e.email = public.current_email() and e.role = 'admin')
$$;

-- ---------- triggers: server sets rev / who / when; history is append-only ----------
create or replace function public.layouts_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.rev := 1;
  else
    new.id := old.id;                -- ids can't be changed
    new.rev := old.rev + 1;
  end if;
  new.updated_at := now();
  new.updated_by := public.current_email();
  return new;
end $$;

create or replace function public.layouts_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into public.layout_history(layout_id, action, name, rev, data, changed_by) values (old.id, 'delete', old.name, old.rev, old.data, public.current_email());
    return old;
  end if;
  insert into public.layout_history(layout_id, action, name, rev, data, changed_by) values (new.id, lower(tg_op), new.name, new.rev, new.data, public.current_email());
  return new;
end $$;

drop trigger if exists layouts_stamp on public.layouts;
create trigger layouts_stamp before insert or update on public.layouts for each row execute function public.layouts_stamp();
drop trigger if exists layouts_audit on public.layouts;
create trigger layouts_audit after insert or update or delete on public.layouts for each row execute function public.layouts_audit();

create or replace function public.editors_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.email := lower(new.email);
  new.added_by := public.current_email();
  return new;
end $$;
drop trigger if exists editors_stamp on public.editors;
create trigger editors_stamp before insert or update on public.editors for each row execute function public.editors_stamp();

-- admins can't lock everyone out: the last admin can't be removed or demoted
create or replace function public.editors_keep_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'DELETE' and old.role = 'admin') or (tg_op = 'UPDATE' and old.role = 'admin' and new.role <> 'admin') then
    if (select count(*) from public.editors where role = 'admin') <= 1 then
      raise exception 'At least one admin must remain';
    end if;
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists editors_keep_admin on public.editors;
create trigger editors_keep_admin before update or delete on public.editors for each row execute function public.editors_keep_admin();

-- replace the whole category list in one transaction (admins only)
create or replace function public.replace_categories(cats jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only admins can change categories' using errcode = '42501'; end if;
  if jsonb_typeof(cats) <> 'array' or jsonb_array_length(cats) = 0 or jsonb_array_length(cats) > 200 then raise exception 'Invalid category list'; end if;
  delete from public.categories where true;
  insert into public.categories(name, color, position)
    select trim(c->>'name'), upper(c->>'color'), (ord - 1)::int
    from jsonb_array_elements(cats) with ordinality as t(c, ord);
end $$;

-- ---------- row level security ----------
alter table public.editors        enable row level security;
alter table public.categories     enable row level security;
alter table public.layouts        enable row level security;
alter table public.layout_history enable row level security;
alter table public.editors        force row level security;
alter table public.categories     force row level security;
alter table public.layouts        force row level security;
alter table public.layout_history force row level security;

drop policy if exists "layouts readable by anyone" on public.layouts;
create policy "layouts readable by anyone" on public.layouts for select to anon, authenticated using (true);
drop policy if exists "editors insert layouts" on public.layouts;
create policy "editors insert layouts" on public.layouts for insert to authenticated with check (public.is_editor());
drop policy if exists "editors update layouts" on public.layouts;
create policy "editors update layouts" on public.layouts for update to authenticated using (public.is_editor()) with check (public.is_editor());
drop policy if exists "editors delete layouts" on public.layouts;
create policy "editors delete layouts" on public.layouts for delete to authenticated using (public.is_editor());

drop policy if exists "categories readable by anyone" on public.categories;
create policy "categories readable by anyone" on public.categories for select to anon, authenticated using (true);
-- no insert/update/delete policies: categories change only through replace_categories()

drop policy if exists "admins read editors" on public.editors;
create policy "admins read editors" on public.editors for select to authenticated using (public.is_admin());
drop policy if exists "admins add editors" on public.editors;
create policy "admins add editors" on public.editors for insert to authenticated with check (public.is_admin());
drop policy if exists "admins change editors" on public.editors;
create policy "admins change editors" on public.editors for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins remove editors" on public.editors;
create policy "admins remove editors" on public.editors for delete to authenticated using (public.is_admin());

drop policy if exists "admins read history" on public.layout_history;
create policy "admins read history" on public.layout_history for select to authenticated using (public.is_admin());
-- no write policies on history: only the audit trigger (definer rights) can add rows; nobody can edit or delete them

-- ---------- table privileges: least privilege ----------
revoke all on public.editors, public.categories, public.layouts, public.layout_history from anon, authenticated;
grant select on public.layouts, public.categories to anon, authenticated;
grant insert, update, delete on public.layouts to authenticated;
grant select, insert, update, delete on public.editors to authenticated;
grant select on public.layout_history to authenticated;
revoke all on function public.current_email(), public.my_role(), public.is_editor(), public.is_admin(), public.replace_categories(jsonb) from public, anon;
grant execute on function public.my_role(), public.is_editor(), public.is_admin(), public.current_email() to authenticated;
grant execute on function public.replace_categories(jsonb) to authenticated;
revoke all on function public.layouts_stamp(), public.layouts_audit(), public.editors_stamp(), public.editors_keep_admin() from public, anon, authenticated;

-- ---------- live updates ----------
do $$ begin
  begin alter publication supabase_realtime add table public.layouts; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.categories; exception when duplicate_object then null; end;
end $$;
