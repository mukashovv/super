create table st_private.finik_orders (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references st_private.accounts(owner) on delete cascade,
 months integer not null check (months in (1,12,24,36)),
 amount integer generated always as (case months when 1 then 320 when 12 then 1999 when 24 then 3999 when 36 then 5997 end) stored,
 created_at timestamptz not null default now(),
 transaction_id text unique,
 settled_at timestamptz
);
create index finik_orders_owner_created on st_private.finik_orders(owner,created_at);
alter table st_private.finik_orders enable row level security;

create function public.st_finik_order(p_owner uuid,p_months integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o st_private.finik_orders;
begin
 perform 1 from st_private.accounts where owner=p_owner for update;
 if (select count(*) from st_private.finik_orders where owner=p_owner and created_at>now()-interval '10 minutes') >= 20 then raise exception 'RATE_LIMIT'; end if;
 insert into st_private.finik_orders(owner,months) values(p_owner,p_months) returning * into o;
 return jsonb_build_object('id',o.id,'amount',o.amount);
end $$;

create function public.st_finik_settle(p_order uuid,p_transaction text,p_amount numeric) returns void
language plpgsql security definer set search_path='' as $$
declare o st_private.finik_orders; expiry timestamptz; existing timestamptz;
begin
 select * into strict o from st_private.finik_orders where id=p_order for update;
 if p_amount is distinct from o.amount or nullif(trim(p_transaction),'') is null then raise exception 'INVALID_PAYMENT'; end if;
 if o.transaction_id=p_transaction then return; end if;
 if o.transaction_id is not null then raise exception 'ALREADY_PAID'; end if;
 perform 1 from st_private.accounts where owner=o.owner for update;
 existing:=st_private.regional_access_until(o.owner);
 expiry:=greatest(now(),st_private.trial_until(o.owner),case when isfinite(existing) then existing end)
         +make_interval(months=>o.months);
 update st_private.accounts set paid=true,paid_until=greatest(expiry,paid_until),access_notice_pending=true
 where owner=o.owner and not (paid and paid_until is null);
 update st_private.finik_orders set transaction_id=p_transaction,settled_at=now() where id=o.id;
end $$;
revoke all on function public.st_finik_order(uuid,integer), public.st_finik_settle(uuid,text,numeric) from public,anon,authenticated;
grant execute on function public.st_finik_order(uuid,integer), public.st_finik_settle(uuid,text,numeric) to service_role;
