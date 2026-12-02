-- OCC Production board: database setup.
-- Run this once in Supabase: SQL Editor → New query → paste → Run.

create extension if not exists pgcrypto;

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  color text not null default '#0073ea',
  role text check (role in ('systems','owner','production','driver'))
);

create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  title text not null,
  color text not null,
  position int not null default 0
);

create table if not exists items (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id),
  name text not null,
  position double precision not null default 0,
  owners uuid[] not null default '{}',
  current_step text,
  on_track text,
  qty int,
  size_range text,
  size_curve text,
  date_to_complete date,
  current_completion date,
  blocked_by text[] not null default '{}',
  spec_path text,
  spec_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists steps (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items(id) on delete cascade,
  name text not null,
  position double precision not null default 0,
  owners uuid[] not null default '{}',
  status text,
  location text,
  due date,
  sent_out date,
  due_back date,
  notes text
);
create index if not exists steps_item_idx on steps(item_id);

create table if not exists updates (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items(id) on delete cascade,
  author_id uuid references members(id),
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists updates_item_idx on updates(item_id);

create table if not exists activity (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items(id) on delete cascade,
  actor_id uuid references members(id),
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists activity_item_idx on activity(item_id);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  item_id uuid references items(id) on delete cascade,
  title text not null,
  body text not null default '',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_member_idx on notifications(member_id, created_at desc);

-- Keep updated_at fresh
create or replace function touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists items_touch on items;
create trigger items_touch before update on items for each row execute function touch_updated_at();

-- Let signed-in users (and the daily alerts job) use these tables; the rules below still limit it to the team.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on members, groups, items, steps, updates, activity, notifications to authenticated, service_role;

-- Only people listed in `members` (matched on their login email) can see or change anything.
create or replace function is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where lower(email) = lower(auth.jwt() ->> 'email'));
$$;
revoke execute on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['members','groups','items','steps','updates','activity','notifications'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists team_all on %I', t);
    execute format('create policy team_all on %I for all to authenticated using (is_member()) with check (is_member())', t);
  end loop;
end $$;

-- Live updates: everyone sees changes without refreshing
do $$
declare t text;
begin
  foreach t in array array['items','steps','updates','notifications','groups'] loop
    begin
      execute format('alter publication supabase_realtime add table %I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- Spec sheet PDFs (private bucket, team only, 50 MB max per file)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('specs', 'specs', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;

drop policy if exists specs_team on storage.objects;
create policy specs_team on storage.objects for all to authenticated
  using (bucket_id = 'specs' and public.is_member())
  with check (bucket_id = 'specs' and public.is_member());

-- Stock: trims (labels, buttons, rivets, bags…) and their in/out/count log.
-- Stock on hand = latest count, plus ins and minus outs since that count.
create table if not exists trims (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text,
  unit text not null default 'each',
  supplier text,
  lead_time_days int,
  reorder_point numeric,
  notes text,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists trim_moves (
  id uuid primary key default gen_random_uuid(),
  trim_id uuid not null references trims(id) on delete cascade,
  kind text not null check (kind in ('in','out','count')),
  qty numeric not null,
  reason text,
  item_id uuid references items(id) on delete set null,
  by_id uuid references members(id),
  created_at timestamptz not null default now()
);
create index if not exists trim_moves_trim_idx on trim_moves(trim_id, created_at);
alter table trims enable row level security;
alter table trim_moves enable row level security;
drop policy if exists team_all on trims;
create policy team_all on trims for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists team_all on trim_moves;
create policy team_all on trim_moves for all to authenticated using (public.is_member()) with check (public.is_member());
grant select, insert, update, delete on trims, trim_moves to authenticated, service_role;
do $$ begin
  alter publication supabase_realtime add table trims, trim_moves;
exception when duplicate_object then null; end $$;
