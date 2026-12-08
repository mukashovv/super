insert into st_private.trials as t(owner, expires_at)
select id, ((created_at at time zone 'UTC') + interval '1 month') at time zone 'UTC'
from auth.users
where created_at >= timestamptz '2026-12-06 00:00 Asia/Bishkek'
and st_private.trial_until(id) < ((created_at at time zone 'UTC') + interval '1 month') at time zone 'UTC'
on conflict(owner) do update set expires_at = greatest(t.expires_at, excluded.expires_at);
