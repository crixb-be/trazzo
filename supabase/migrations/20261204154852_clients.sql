create table public.clients (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null,
  deleted_at timestamptz
);

create index clients_user_id_idx on public.clients (user_id, id);

alter table public.clients enable row level security;
revoke all on public.clients from public, anon, authenticated;
grant select, insert, update on public.clients to authenticated;

create policy clients_owner on public.clients
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create trigger clients_keep_latest_version
  before update on public.clients
  for each row execute function public.keep_latest_offline_version();
