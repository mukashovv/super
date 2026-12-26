-- A checkout display hint only. No addresses stored and no change to access grants.
create function public.st_regional_payment_country() returns text
language sql stable security invoker set search_path='' as $$
  select case when code ~ '^[A-Z]{2}$' and code not in ('XX','ZZ') then code end
  from (select upper(nullif(current_setting('request.headers',true),'')::jsonb->>'cf-ipcountry') code) h
$$;
revoke all on function public.st_regional_payment_country() from public,anon;
grant execute on function public.st_regional_payment_country() to authenticated;
