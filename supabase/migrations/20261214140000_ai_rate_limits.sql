create table if not exists public.ai_rate_counters (
  key text not null,
  bucket text not null,
  window_start timestamptz not null,
  count integer not null default 0 check (count >= 0),
  primary key (key, bucket, window_start)
);

alter table public.ai_rate_counters enable row level security;
revoke all on table public.ai_rate_counters from public, anon, authenticated;

create or replace function public.consume_ai_limit(
  p_key text,
  p_bucket text,
  p_window text,
  p_limit integer
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Keep counters and cleanup separate even when minute and day starts coincide.
  counter_bucket text := p_bucket || ':' || p_window;
  bucket_start timestamptz;
  bucket_end timestamptz;
  next_count integer;
begin
  if p_window is null or p_window not in ('minute', 'day') then
    raise exception 'Invalid AI rate limit window: %', p_window;
  end if;
  if p_limit is null or p_limit <= 0 then
    raise exception 'AI rate limit must be positive';
  end if;

  if p_window = 'minute' then
    bucket_start := date_trunc('minute', now());
    bucket_end := bucket_start + interval '1 minute';
  else
    bucket_start := ((now() at time zone 'America/Lima')::date)::timestamp at time zone 'America/Lima';
    bucket_end := ((bucket_start at time zone 'America/Lima') + interval '1 day') at time zone 'America/Lima';
  end if;

  delete from public.ai_rate_counters
  where key = p_key and bucket = counter_bucket and window_start < bucket_start;

  insert into public.ai_rate_counters (key, bucket, window_start, count)
  values (p_key, counter_bucket, bucket_start, 1)
  on conflict (key, bucket, window_start) do update
    set count = public.ai_rate_counters.count + 1
    where public.ai_rate_counters.count < p_limit
  returning count into next_count;

  if next_count is not null then
    return 0;
  end if;
  return greatest(1, ceil(extract(epoch from (bucket_end - now()))))::integer;
end;
$$;

revoke all on function public.consume_ai_limit(text, text, text, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_limit(text, text, text, integer) to service_role;
