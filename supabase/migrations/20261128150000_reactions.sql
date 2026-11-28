-- Reactions: one per player per matchup, with an optional short comment.
-- Same lock as the other tables: RLS forced, service_role only.

create table public.reactions (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  match_id text not null,
  participant_id uuid not null references public.participants (id) on delete cascade,
  kind text not null,
  note text,
  created timestamptz not null default now(),
  primary key (tournament_id, match_id, participant_id),
  constraint reactions_note_length check (note is null or char_length(note) between 1 and 80)
);

create index reactions_participant_idx on public.reactions (participant_id);

alter table public.reactions enable row level security;
alter table public.reactions force row level security;
revoke all on table public.reactions from anon, authenticated;
grant select, insert, update, delete on table public.reactions to service_role;
create policy reactions_service_role on public.reactions for all to service_role using (true) with check (true);

-- Reaction counts per matchup.
create function public.bn_reactions(tid uuid)
returns table (match_id text, kind text, total bigint)
language sql stable
set search_path = ''
as $$
  select r.match_id, r.kind, count(*)
  from public.reactions r
  where r.tournament_id = tid
  group by r.match_id, r.kind
$$;

-- The newest comments in a bracket, with who wrote them.
create function public.bn_notes(tid uuid, lim integer)
returns table (match_id text, participant_id uuid, name text, note text)
language sql stable
set search_path = ''
as $$
  select r.match_id, r.participant_id, p.name, r.note
  from public.reactions r join public.participants p on p.id = r.participant_id
  where r.tournament_id = tid and r.note is not null
  order by r.created desc
  limit lim
$$;

revoke execute on function public.bn_reactions(uuid), public.bn_notes(uuid, integer) from public, anon, authenticated;
grant execute on function public.bn_reactions(uuid), public.bn_notes(uuid, integer) to service_role;
