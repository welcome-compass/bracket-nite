-- Read-only summaries for the /admin page. Same lock as everything else: service_role only.

-- The newest brackets with what a moderator needs to see at a glance.
create function public.bn_admin_brackets(lim integer)
returns table (id uuid, slug text, owner text, title text, status text, mode text, visibility text, archived boolean, entries integer, pictures integer, players bigint, comments bigint, created timestamptz)
language sql stable
set search_path = ''
as $$
  select t.id, t.slug, t.owner, t.title, t.status, t.data->>'mode', t.visibility,
    coalesce((t.data->>'archived')::boolean, false),
    jsonb_array_length(t.data->'entries'),
    (select count(*)::integer from jsonb_array_elements(t.data->'entries') e where e ? 'image'),
    (select count(*) from public.participants p where p.tournament_id = t.id),
    (select count(*) from public.reactions r where r.tournament_id = t.id and r.note is not null),
    t.created
  from public.tournaments t
  order by t.created desc
  limit lim
$$;

-- Hosts, with how much they have made and how many players they have drawn.
create function public.bn_admin_hosts(lim integer)
returns table (owner text, brackets bigint, players bigint, latest timestamptz)
language sql stable
set search_path = ''
as $$
  select t.owner, count(distinct t.id), count(p.id), max(t.created)
  from public.tournaments t left join public.participants p on p.tournament_id = t.id
  group by t.owner
  order by 4 desc
  limit lim
$$;

-- How often each kind of event happened since a moment.
create function public.bn_event_counts(since timestamptz)
returns table (name text, total bigint)
language sql stable
set search_path = ''
as $$
  select e.name, count(*) from public.events e where e.at >= since group by e.name
$$;

revoke execute on function public.bn_admin_brackets(integer), public.bn_admin_hosts(integer), public.bn_event_counts(timestamptz) from public, anon, authenticated;
grant execute on function public.bn_admin_brackets(integer), public.bn_admin_hosts(integer), public.bn_event_counts(timestamptz) to service_role;
