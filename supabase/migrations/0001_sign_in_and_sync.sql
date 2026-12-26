-- English Dojo: who may sign in, and the copy of each person's progress that keeps their devices in step.
-- Emails are added in Supabase only, never in this public repository:
--   insert into public.ed_allowed_emails (email) values ('you@example.com');

-- ---- tables ----
create table public.ed_allowed_emails (email text primary key);

create table public.ed_account (
  user_id uuid primary key references auth.users on delete cascade,
  generation int not null default 0 -- goes up when a backup is restored
);

-- One row per record on the device. JSON null in `data` means the record was deleted.
create table public.ed_rows (
  user_id uuid not null references auth.users on delete cascade,
  tbl text not null check (tbl in ('cards', 'lessons', 'answers', 'activity', 'freezes', 'settings')),
  key text not null,
  data jsonb not null,
  updated_at bigint not null,
  seq bigint generated always as identity,
  primary key (user_id, tbl, key)
);
create index ed_rows_user_seq on public.ed_rows (user_id, seq);

-- ---- who may use it ----
-- Checked on every request, so removing an email takes effect at once.
create function public.ed_is_allowed() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    join public.ed_allowed_emails a on lower(a.email) = lower(u.email)
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null);
$$;

-- No account is created for an email that is not on the list.
create function public.ed_check_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.ed_allowed_emails a where lower(a.email) = lower(new.email)) then
    raise exception 'This app is private';
  end if;
  return new;
end;
$$;
create trigger ed_check_new_user before insert on auth.users
  for each row execute function public.ed_check_new_user();

alter table public.ed_allowed_emails enable row level security; -- no policy: the app can never read or change the list
alter table public.ed_account enable row level security;
alter table public.ed_rows enable row level security;
create policy ed_account_own on public.ed_account for all to authenticated
  using (user_id = (select auth.uid()) and (select public.ed_is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.ed_is_allowed()));
create policy ed_rows_own on public.ed_rows for all to authenticated
  using (user_id = (select auth.uid()) and (select public.ed_is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.ed_is_allowed()));

-- ---- sync ----
-- All three run with the caller's own rights, so the policies above apply inside them.

-- Everything newer than the device's last position, 500 rows at a time.
create function public.ed_pull(after_seq bigint) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if not public.ed_is_allowed() then
    raise exception 'This app is private' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'generation', coalesce((select a.generation from public.ed_account a where a.user_id = me), 0),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('tbl', r.tbl, 'key', r.key, 'data', r.data, 'updated_at', r.updated_at, 'seq', r.seq) order by r.seq)
      from (select * from public.ed_rows r where r.user_id = me and r.seq > after_seq order by r.seq limit 500) r
    ), '[]'::jsonb));
end;
$$;

-- Saves up to 500 rows, but only from a device that has seen everything saved so far. Any other device gets
-- {"behind": true} and must fetch and merge first, so nothing is ever overwritten unseen.
create function public.ed_push_rows(rows jsonb, last_seq bigint, on_generation int) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
  gen int;
  top bigint;
begin
  if not public.ed_is_allowed() then
    raise exception 'This app is private' using errcode = '42501';
  end if;
  if jsonb_array_length(rows) > 500 then
    raise exception 'Too many rows in one go' using errcode = '22023';
  end if;
  insert into public.ed_account (user_id) values (me) on conflict do nothing;
  -- Holds back this person's other devices until this one is done, so positions are handed out in order.
  select a.generation into gen from public.ed_account a where a.user_id = me for update;
  select coalesce(max(r.seq), 0) into top from public.ed_rows r where r.user_id = me;
  if gen <> on_generation or top > last_seq then
    return jsonb_build_object('behind', true);
  end if;

  -- Replaced rows are deleted first, because that gives them a new position.
  delete from public.ed_rows r using jsonb_array_elements(ed_push_rows.rows) e
    where r.user_id = me and r.tbl = e ->> 'tbl' and r.key = e ->> 'key';
  insert into public.ed_rows (user_id, tbl, key, data, updated_at)
    select me, e ->> 'tbl', e ->> 'key', e -> 'data', (e ->> 'updated_at')::bigint
    from jsonb_array_elements(ed_push_rows.rows) e;
  -- Answers are kept for 90 days, like on the device.
  delete from public.ed_rows r
    where r.user_id = me and r.tbl = 'answers' and r.updated_at < (extract(epoch from now()) - 90 * 86400) * 1000;

  select coalesce(max(r.seq), last_seq) into top from public.ed_rows r where r.user_id = me;
  return jsonb_build_object('behind', false, 'seq', greatest(top, last_seq));
end;
$$;

-- Restoring a backup: empties the saved copy and starts a new generation, so other devices drop their old one.
create function public.ed_start_generation() returns int
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
  gen int;
begin
  if not public.ed_is_allowed() then
    raise exception 'This app is private' using errcode = '42501';
  end if;
  insert into public.ed_account as a (user_id, generation) values (me, 1)
    on conflict (user_id) do update set generation = a.generation + 1
    returning a.generation into gen;
  delete from public.ed_rows r where r.user_id = me;
  return gen;
end;
$$;

-- ---- rights ----
-- Spelled out, because what a new Supabase project allows by default has changed over time.
revoke all on public.ed_allowed_emails, public.ed_account, public.ed_rows from anon, authenticated;
grant select, insert, update, delete on public.ed_account, public.ed_rows to authenticated;
revoke execute on function public.ed_is_allowed(), public.ed_check_new_user(), public.ed_pull(bigint),
  public.ed_push_rows(jsonb, bigint, int), public.ed_start_generation() from public, anon, authenticated;
grant execute on function public.ed_is_allowed(), public.ed_pull(bigint),
  public.ed_push_rows(jsonb, bigint, int), public.ed_start_generation() to authenticated;
