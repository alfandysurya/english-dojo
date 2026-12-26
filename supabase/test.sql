-- Checks the script above on an empty local PostgreSQL: npm run test:db. Never run this in Supabase.
\set ON_ERROR_STOP on
\set QUIET on
-- Stand-ins for what Supabase brings.
create role anon; create role authenticated;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
create schema auth;
grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
\ir migrations/0001_sign_in_and_sync.sql

create function public.t(ok boolean, what text) returns void language plpgsql as $$ begin if ok is not true then raise exception 'FAILED: %', what; end if; end $$;
create function public.fails(cmd text, what text) returns void language plpgsql as $$
begin
  begin execute cmd; exception when others then return; end;
  raise exception 'FAILED, was allowed: %', what;
end $$;
\set ann '00000000-0000-0000-0000-00000000000a'
\set ben '00000000-0000-0000-0000-00000000000b'
\set eve '00000000-0000-0000-0000-00000000000e'
\o /dev/null
insert into public.ed_allowed_emails values ('Ann@example.com'), ('ben@example.com'), ('eve@example.com');
insert into auth.users values (:'ann', 'ann@example.com', now()), (:'ben', 'ben@example.com', now()), (:'eve', 'eve@example.com', now());
select t(count(*) = 3, 'listed emails can join') from auth.users;
select fails($$insert into auth.users values (gen_random_uuid(), 'mallory@example.com', now())$$, 'an email off the list joined');
delete from public.ed_allowed_emails where email = 'eve@example.com'; -- was allowed, then removed

set role authenticated;
select set_config('test.uid', :'ann', false);
select t(ed_is_allowed(), 'Ann is allowed, whatever the capitals');
select t(ed_pull(0) = '{"generation": 0, "rows": []}', 'nothing saved yet');
select t(not (ed_push_rows('[{"tbl":"cards","key":"a","data":{"n":1},"updated_at":1},{"tbl":"cards","key":"b","data":{"n":2},"updated_at":2}]', 0, 0) ->> 'behind')::boolean, 'the first rows are saved');
select t(jsonb_array_length(ed_pull(0) -> 'rows') = 2, 'both rows come back');
select t((ed_push_rows('[{"tbl":"cards","key":"a","data":{"n":9},"updated_at":9}]', 0, 0) ->> 'behind')::boolean, 'a device that is behind is told so');
select t(ed_pull(0) #> '{rows,0,data,n}' = '1', 'and changes nothing');
select (ed_pull(0) #>> '{rows,1,seq}')::bigint as top \gset
\o
\o /dev/null
select ed_push_rows('[{"tbl":"cards","key":"a","data":null,"updated_at":9}]', :top, 0) as r \gset
select t((:'r'::jsonb ->> 'seq')::bigint > :top, 'a changed row gets a new position');
select t(jsonb_array_length(ed_pull(:top) -> 'rows') = 1 and ed_pull(:top) #> '{rows,0,data}' = 'null', 'only the change is fetched, and it is a deletion');
select t((ed_push_rows('[]', 999999, 5) ->> 'behind')::boolean, 'another generation counts as behind');
select fails($$select ed_push_rows('[{"tbl":"other","key":"a","data":{},"updated_at":9}]', 999999, 0)$$, 'an unknown table');
select fails('select ed_push_rows((select jsonb_agg(1) from generate_series(1, 501)), 999999, 0)', 'more than 500 rows');
select fails('select * from ed_allowed_emails', 'reading the list');
select fails($$insert into ed_allowed_emails values ('x@example.com')$$, 'adding to the list');
select fails(format('insert into ed_rows (user_id, tbl, key, data, updated_at) values (%L, %L, %L, %L, 1)', '00000000-0000-0000-0000-00000000000b', 'cards', 'x', '{}'), 'writing for someone else');

select set_config('test.uid', :'ben', false);
select t(ed_pull(0) = '{"generation": 0, "rows": []}', 'Ben sees nothing of Ann');
select t((select count(*) from ed_rows) = 0 and (select count(*) from ed_account) = 0, 'not in the tables either');
select ed_push_rows('[{"tbl":"cards","key":"a","data":{"n":5},"updated_at":1}]', 0, 0);
select t(ed_start_generation() = 1, 'a restore starts generation 1');
select t(ed_pull(0) = '{"generation": 1, "rows": []}', 'and empties Ben''s copy');
select set_config('test.uid', :'ann', false);
select t(jsonb_array_length(ed_pull(0) -> 'rows') = 2, 'but not Ann''s');

select set_config('test.uid', :'eve', false);
select t(not ed_is_allowed(), 'Eve was removed');
select fails($$select ed_push_rows('[]', 0, 0)$$, 'Eve saving');
select fails('select ed_start_generation()', 'Eve restoring');
select fails(format('insert into ed_account (user_id) values (%L)', '00000000-0000-0000-0000-00000000000e'), 'Eve writing directly');
select fails('select ed_pull(0)', 'Eve fetching');
select t((select count(*) from ed_rows) = 0, 'Eve sees nothing');

reset role; set role anon;
select set_config('test.uid', '', false);
select fails('select ed_is_allowed()', 'asking without signing in');
select fails('select ed_pull(0)', 'fetching without signing in');
select fails('select * from ed_rows', 'reading without signing in');

reset role;
insert into public.ed_rows (user_id, tbl, key, data, updated_at) values (:'ann', 'answers', 'old', '{}', 1);
select set_config('test.uid', :'ann', false);
set role authenticated;
select ed_push_rows(format('[{"tbl":"answers","key":"new","data":{},"updated_at":%s}]', (extract(epoch from now()) * 1000)::bigint)::jsonb, 999999, 0);
select t((select string_agg(key, ',') from ed_rows where tbl = 'answers') = 'new', 'answers older than 90 days are dropped');
\o
\echo The database script works.
