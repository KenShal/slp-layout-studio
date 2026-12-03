-- Run AFTER schema.sql. Moves the permission helpers into a private schema that the
-- public API does not expose, and repoints every policy, trigger and RPC at them.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.current_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
$$;
create or replace function private.is_editor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.editors e where e.email = private.current_email())
$$;
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.editors e where e.email = private.current_email() and e.role = 'admin')
$$;
revoke all on function private.current_email(), private.is_editor(), private.is_admin() from public, anon;
grant execute on function private.current_email(), private.is_editor(), private.is_admin() to authenticated;

drop policy if exists "editors insert layouts" on public.layouts;
create policy "editors insert layouts" on public.layouts for insert to authenticated with check (private.is_editor());
drop policy if exists "editors update layouts" on public.layouts;
create policy "editors update layouts" on public.layouts for update to authenticated using (private.is_editor()) with check (private.is_editor());
drop policy if exists "editors delete layouts" on public.layouts;
create policy "editors delete layouts" on public.layouts for delete to authenticated using (private.is_editor());
drop policy if exists "admins read editors" on public.editors;
create policy "admins read editors" on public.editors for select to authenticated using (private.is_admin());
drop policy if exists "admins add editors" on public.editors;
create policy "admins add editors" on public.editors for insert to authenticated with check (private.is_admin());
drop policy if exists "admins change editors" on public.editors;
create policy "admins change editors" on public.editors for update to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy if exists "admins remove editors" on public.editors;
create policy "admins remove editors" on public.editors for delete to authenticated using (private.is_admin());
drop policy if exists "admins read history" on public.layout_history;
create policy "admins read history" on public.layout_history for select to authenticated using (private.is_admin());

create or replace function public.layouts_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.rev := 1; else new.id := old.id; new.rev := old.rev + 1; end if;
  new.updated_at := now(); new.updated_by := private.current_email(); return new;
end $$;
create or replace function public.layouts_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.layout_history(layout_id, action, name, rev, data, changed_by) values (old.id, 'delete', old.name, old.rev, old.data, private.current_email());
    return old;
  end if;
  insert into public.layout_history(layout_id, action, name, rev, data, changed_by) values (new.id, lower(tg_op), new.name, new.rev, new.data, private.current_email());
  return new;
end $$;
create or replace function public.editors_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin new.email := lower(new.email); new.added_by := private.current_email(); return new; end $$;
create or replace function public.editors_keep_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'DELETE' and old.role = 'admin') or (tg_op = 'UPDATE' and old.role = 'admin' and new.role <> 'admin') then
    if (select count(*) from public.editors where role = 'admin') <= 1 then raise exception 'At least one admin must remain'; end if;
  end if;
  return coalesce(new, old);
end $$;

-- the only two functions the app calls: your own role, and the admin-only category save
create or replace function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select e.role from public.editors e where e.email = private.current_email()
$$;
create or replace function public.replace_categories(cats jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only admins can change categories' using errcode = '42501'; end if;
  if jsonb_typeof(cats) <> 'array' or jsonb_array_length(cats) = 0 or jsonb_array_length(cats) > 200 then raise exception 'Invalid category list'; end if;
  delete from public.categories where true;
  insert into public.categories(name, color, position)
    select left(trim(c->>'name'), 60), upper(c->>'color'), (ord - 1)::int
    from jsonb_array_elements(cats) with ordinality as t(c, ord);
end $$;
revoke all on function public.my_role(), public.replace_categories(jsonb) from public, anon;
grant execute on function public.my_role(), public.replace_categories(jsonb) to authenticated;

drop function if exists public.is_admin();
drop function if exists public.is_editor();
drop function if exists public.current_email();

-- first admin (change to your own email when setting up a fresh project):
-- insert into public.editors(email, role) values ('you@example.com', 'admin');
