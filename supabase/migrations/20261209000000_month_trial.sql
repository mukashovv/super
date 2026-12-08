-- Freeze the signup cutoff in the function when this migration runs.
do $migration$
begin
 execute format($ddl$
 create or replace function st_private.trial_until(u uuid) returns timestamptz
 language sql stable security definer set search_path='' as $body$
 select coalesce((select expires_at from st_private.trials where owner=u),
  (select case when created_at < %L::timestamptz then created_at + interval '72 hours'
    else ((created_at at time zone 'UTC') + interval '1 month') at time zone 'UTC' end
   from auth.users where id=u));
 $body$;
 $ddl$, transaction_timestamp());
end;
$migration$;
