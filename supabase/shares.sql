-- SLP Studio — v4: read-only share links for a single layout tab.
-- A link holds a 144-bit random token. Visitors with the link can read ONE layout (and the project's
-- category colours) through get_shared_layout(); they can never list links, see other tabs, members,
-- the project name, or write anything. Only project owners/admins can create, see or revoke links.

create table public.layout_shares (
  token      text primary key check (token ~ '^[A-Za-z0-9_-]{24}$'),
  project_id uuid not null,
  layout_id  text not null,
  created_by text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  foreign key (project_id, layout_id) references public.layouts(project_id, id) on delete cascade
);
create index layout_shares_layout on public.layout_shares(project_id, layout_id);
alter table public.layout_shares enable row level security;
revoke all on public.layout_shares from public, anon, authenticated;
grant select, delete on public.layout_shares to authenticated;
create policy "admins see share links"    on public.layout_shares for select to authenticated using (private.is_padmin(project_id));
create policy "admins revoke share links" on public.layout_shares for delete to authenticated using (private.is_padmin(project_id));

create or replace function public.create_share(p_project uuid, p_layout text, p_days int) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare t text;
begin
  if not private.is_padmin(p_project) then raise exception 'Only owners and admins can create share links' using errcode = '42501'; end if;
  if not exists (select 1 from public.layouts l where l.project_id = p_project and l.id = p_layout) then raise exception 'Layout not found'; end if;
  if p_days is not null and (p_days < 1 or p_days > 365) then raise exception 'Expiry must be 1 to 365 days'; end if;
  if (select count(*) from public.layout_shares s where s.project_id = p_project) >= 50 then raise exception 'This project already has 50 share links. Revoke some first.'; end if;
  t := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
  insert into public.layout_shares(token, project_id, layout_id, created_by, expires_at)
  values (t, p_project, p_layout, private.current_email(), case when p_days is null then null else now() + make_interval(days => p_days) end);
  return t;
end $$;

create or replace function public.get_shared_layout(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s record; r jsonb;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then return null; end if;
  select x.project_id, x.layout_id into s from public.layout_shares x
   where x.token = p_token and (x.expires_at is null or x.expires_at > now());
  if not found then return null; end if;
  select jsonb_build_object('name', l.name, 'data', l.data, 'updated_at', l.updated_at,
           'categories', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'color', c.color) order by c.position)
                                     from public.categories c where c.project_id = s.project_id), '[]'::jsonb))
    into r from public.layouts l where l.project_id = s.project_id and l.id = s.layout_id;
  return r;
end $$;

revoke all on function public.create_share(uuid, text, int), public.get_shared_layout(text) from public, anon, authenticated;
grant execute on function public.create_share(uuid, text, int) to authenticated;
grant execute on function public.get_shared_layout(text) to anon, authenticated;
