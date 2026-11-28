-- Growth features: shareable slugs, public brackets, round deadlines, and
-- players and votes in their own tables so a large bracket no longer rewrites
-- one row per vote.
--
-- Same lock as `tournaments`: RLS forced, service_role only. Functions are
-- security invoker and not executable by anon or authenticated.

alter table public.tournaments
  add column slug text unique,
  add column visibility text not null default 'unlisted',
  add column status text not null default 'draft',
  add column title text not null default '',
  add column champion text,
  add column root uuid,
  add column closes_at timestamptz,
  add constraint tournaments_visibility check (visibility in ('unlisted', 'public'));

update public.tournaments t set
  status = t.data->>'status',
  title = t.data->>'title',
  root = case when t.data->>'source' ~ '^[0-9a-f-]{36}$' then (t.data->>'source')::uuid end,
  champion = (
    select e->>'name' from jsonb_array_elements(t.data->'entries') e
    where t.data->>'status' = 'complete' and e->>'id' = t.data->'matches'->-1->>'winner'
  );

create index tournaments_public_idx on public.tournaments (created desc) where visibility = 'public';
create index tournaments_root_idx on public.tournaments (root) where root is not null;
create index tournaments_closes_idx on public.tournaments (closes_at) where closes_at is not null;

create table public.participants (
  id uuid primary key,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  name text not null,
  account text,
  hash text,
  notify boolean not null default false,
  picks jsonb,
  profile jsonb,
  created timestamptz not null default now()
);

create unique index participants_account_idx on public.participants (tournament_id, account) where account is not null;
create unique index participants_hash_idx on public.participants (tournament_id, hash) where hash is not null;
create index participants_tournament_idx on public.participants (tournament_id);
create index participants_by_account_idx on public.participants (account) where account is not null;

create table public.votes (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  match_id text not null,
  participant_id uuid not null references public.participants (id) on delete cascade,
  entry_id text not null,
  primary key (tournament_id, match_id, participant_id)
);

create index votes_participant_idx on public.votes (participant_id);

-- Product analytics and rate limits. `actor` is a hash, never an email or an IP.
create table public.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  name text not null,
  tournament_id uuid,
  actor text,
  ref uuid,
  meta jsonb
);

create index events_name_at_idx on public.events (name, at desc);
create index events_actor_at_idx on public.events (actor, at desc) where actor is not null;

do $$
declare t text;
begin
  foreach t in array array['participants', 'votes', 'events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
    execute format('create policy %I on public.%I for all to service_role using (true) with check (true)', t || '_service_role', t);
  end loop;
end $$;

-- Carry players and votes out of the old single-row layout.
insert into public.participants (id, tournament_id, name, account, hash)
select p.key::uuid, t.id, p.value->>'name', p.value->>'account', p.value->>'hash'
from public.tournaments t, jsonb_each(coalesce(t.data->'participants', '{}'::jsonb)) p
where p.key ~ '^[0-9a-f-]{36}$';

insert into public.votes (tournament_id, match_id, participant_id, entry_id)
select t.id, m.key, v.key::uuid, v.value #>> '{}'
from public.tournaments t,
  jsonb_each(coalesce(t.data->'votes', '{}'::jsonb)) m,
  jsonb_each(m.value) v
where v.key ~ '^[0-9a-f-]{36}$';

-- Vote counts for the given matchups.
create function public.bn_tally(tid uuid, matches text[])
returns table (match_id text, entry_id text, votes bigint)
language sql stable
set search_path = ''
as $$
  select v.match_id, v.entry_id, count(*)
  from public.votes v
  where v.tournament_id = tid and v.match_id = any (matches)
  group by v.match_id, v.entry_id
$$;

-- Prediction scores: a correct call is worth 2^round. Computed from the
-- bracket's decided matchups, so it can never drift from the results.
create function public.bn_leaderboard(tid uuid, lim integer)
returns table (participant_id uuid, name text, score bigint)
language sql stable
set search_path = ''
as $$
  with decided as (
    select m->>'id' as id, m->>'winner' as winner, (m->>'round')::int as round
    from public.tournaments t, jsonb_array_elements(t.data->'matches') m
    where t.id = tid and (m->>'closed')::boolean and not (m->>'bye')::boolean
  )
  select p.id, p.name,
    coalesce(sum(case when p.picks->>d.id = d.winner then (1 << d.round) else 0 end), 0)::bigint as score
  from public.participants p left join decided d on true
  where p.tournament_id = tid and p.picks is not null
  group by p.id, p.name, p.created
  order by score desc, p.created
  limit lim
$$;

-- Public brackets for the gallery and the sitemap. `plays` counts copies.
create function public.bn_public_brackets(lim integer)
returns table (id uuid, slug text, title text, status text, champion text, entries integer, players bigint, plays bigint, created timestamptz)
language sql stable
set search_path = ''
as $$
  select t.id, t.slug, t.title, t.status, t.champion,
    jsonb_array_length(t.data->'entries'),
    (select count(*) from public.participants p where p.tournament_id = t.id),
    (select count(*) from public.tournaments c where c.root = t.id),
    t.created
  from public.tournaments t
  where t.visibility = 'public' and t.status <> 'draft' and t.slug is not null
  order by 8 desc, 7 desc, t.created desc
  limit lim
$$;

-- How often each entry won across a bracket and every copy of it.
create function public.bn_family(family uuid)
returns table (champion text, wins bigint)
language sql stable
set search_path = ''
as $$
  select t.champion, count(*)
  from public.tournaments t
  where (t.id = family or t.root = family) and t.champion is not null
  group by t.champion
  order by 2 desc
$$;

-- Brackets a signed-in player has joined.
create function public.bn_joined(who text)
returns table (id uuid, slug text, title text, status text, mode text, entries integer, created timestamptz)
language sql stable
set search_path = ''
as $$
  select t.id, t.slug, t.title, t.status, t.data->>'mode', jsonb_array_length(t.data->'entries'), t.created
  from public.participants p join public.tournaments t on t.id = p.tournament_id
  where p.account = who and t.owner <> who
  order by p.created desc
  limit 50
$$;

revoke execute on function
  public.bn_tally(uuid, text[]),
  public.bn_leaderboard(uuid, integer),
  public.bn_public_brackets(integer),
  public.bn_family(uuid),
  public.bn_joined(text)
from public, anon, authenticated;

grant execute on function
  public.bn_tally(uuid, text[]),
  public.bn_leaderboard(uuid, integer),
  public.bn_public_brackets(integer),
  public.bn_family(uuid),
  public.bn_joined(text)
to service_role;
