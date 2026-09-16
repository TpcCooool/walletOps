create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table if not exists private.approval_history_rate_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  window_start timestamptz not null,
  request_count integer not null check (request_count > 0),
  primary key (user_id, window_start)
);

alter table private.approval_history_rate_limits enable row level security;
revoke all on table private.approval_history_rate_limits
  from public, anon, authenticated;

create or replace function private.consume_approval_history_rate_limit()
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_time timestamptz := pg_catalog.clock_timestamp();
  current_window timestamptz := pg_catalog.date_trunc('minute', current_time);
  consumed_count integer;
begin
  if current_user_id is null then
    raise exception 'Authentication required.' using errcode = '28000';
  end if;

  delete from private.approval_history_rate_limits
  where user_id = current_user_id
    and window_start < current_window - interval '10 minutes';

  insert into private.approval_history_rate_limits (
    user_id,
    window_start,
    request_count
  )
  values (current_user_id, current_window, 1)
  on conflict (user_id, window_start)
  do update
    set request_count =
      private.approval_history_rate_limits.request_count + 1
  returning request_count into consumed_count;

  allowed := consumed_count <= 2;
  retry_after_seconds := pg_catalog.greatest(
    1,
    pg_catalog.ceil(
      extract(epoch from (current_window + interval '1 minute' - current_time))
    )::integer
  );
  return next;
end;
$$;

revoke all on function private.consume_approval_history_rate_limit()
  from public, anon, authenticated;
grant execute on function private.consume_approval_history_rate_limit()
  to authenticated;

create or replace function public.check_approval_history_rate_limit()
returns table (allowed boolean, retry_after_seconds integer)
language sql
security invoker
set search_path = ''
as $$
  select limiter.allowed, limiter.retry_after_seconds
  from private.consume_approval_history_rate_limit() as limiter;
$$;

revoke all on function public.check_approval_history_rate_limit()
  from public, anon, authenticated;
grant execute on function public.check_approval_history_rate_limit()
  to authenticated;

comment on function public.check_approval_history_rate_limit() is
  'Atomically allows two authenticated approval-history scans per UTC minute.';
