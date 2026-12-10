create table st_private.finik_testers(email text primary key);
alter table st_private.finik_testers enable row level security;
create function st_private.finik_tester(u uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users a join st_private.finik_testers t on t.email=lower(a.email)
 where a.id=u and a.email_confirmed_at is not null and a.deleted_at is null)
$$;
revoke all on function st_private.finik_tester(uuid) from public,anon,authenticated;
create function public.st_regional_finik_test_enabled() returns boolean language sql stable security definer set search_path='' as $$
 select st_private.finik_tester(auth.uid());
$$;
revoke all on function public.st_regional_finik_test_enabled() from public,anon;
grant execute on function public.st_regional_finik_test_enabled() to authenticated;

create or replace function public.st_finik_order(p_owner uuid,p_months integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o st_private.finik_orders;
begin
 if p_months=0 and not st_private.finik_tester(p_owner) then raise exception 'TEST_ONLY'; end if;
 perform 1 from st_private.accounts where owner=p_owner for update;
 if (select count(*) from st_private.finik_orders where owner=p_owner and created_at>now()-interval '10 minutes') >= 20 then raise exception 'RATE_LIMIT'; end if;
 insert into st_private.finik_orders(owner,months) values(p_owner,p_months) returning * into o;
 return jsonb_build_object('id',o.id,'amount',o.amount);
end $$;

