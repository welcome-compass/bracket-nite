-- Admin access by account, and a record of what each admin did.
-- Same lock as the other tables: RLS forced, service_role only.

-- Who may open /admin. Rows are added by hand in Supabase, so addresses stay out of the repository.
create table public.admins (
  email text primary key,
  added timestamptz not null default now(),
  constraint admins_email_lowercase check (email = lower(email))
);

-- Every change made from /admin. Kept after the bracket is gone, so no foreign key.
create table public.admin_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  admin text not null,
  action text not null,
  tournament_id uuid,
  title text,
  owner text,
  detail jsonb
);

create index admin_log_at_idx on public.admin_log (at desc);

alter table public.admins enable row level security;
alter table public.admins force row level security;
revoke all on table public.admins from anon, authenticated;
grant select on table public.admins to service_role;
create policy admins_service_role on public.admins for select to service_role using (true);

alter table public.admin_log enable row level security;
alter table public.admin_log force row level security;
revoke all on table public.admin_log from anon, authenticated;
grant select, insert on table public.admin_log to service_role;
create policy admin_log_service_role_read on public.admin_log for select to service_role using (true);
create policy admin_log_service_role_write on public.admin_log for insert to service_role with check (true);
