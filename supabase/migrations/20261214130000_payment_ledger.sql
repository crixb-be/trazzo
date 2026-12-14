alter table public.payment_events
  add column if not exists user_id uuid,
  add column if not exists outcome text;

create or replace function public.apply_payment_event(
  p_ledger_id text,
  p_provider text,
  p_payload jsonb,
  p_user_id uuid,
  p_plan text,
  p_cycle text,
  p_approved boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  verified boolean;
  event_outcome text;
begin
  if p_cycle is null or p_cycle not in ('monthly', 'annual') then
    raise exception 'Invalid billing cycle: %', p_cycle;
  end if;

  insert into public.payment_events (id, provider, payload, processed_at, user_id, outcome)
  values (p_ledger_id, p_provider, p_payload, now(), p_user_id, null)
  on conflict (id) do nothing;
  if not found then
    return 'duplicate';
  end if;

  if p_approved is not true or p_user_id is null or p_plan is null or p_plan not in ('student', 'pro') then
    event_outcome := 'ignored';
  else
    select student_verified into verified
    from public.profiles
    where id = p_user_id
    for update;

    if not found then
      event_outcome := 'no_profile';
    elsif p_plan = 'student' and verified is not true then
      event_outcome := 'pending_eligibility';
    else
      update public.profiles
      set plan = p_plan::public.plan_type,
          subscription_expires_at = greatest(coalesce(subscription_expires_at, now()), now())
            + (case when p_cycle = 'annual' then interval '365 days' else interval '30 days' end),
          ai_queries_used = 0
      where id = p_user_id;
      event_outcome := 'applied';
    end if;
  end if;

  update public.payment_events set outcome = event_outcome where id = p_ledger_id;
  return event_outcome;
end;
$$;

revoke all on function public.apply_payment_event(text, text, jsonb, uuid, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.apply_payment_event(text, text, jsonb, uuid, text, text, boolean)
  to service_role;
