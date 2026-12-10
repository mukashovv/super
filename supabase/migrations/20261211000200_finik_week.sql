-- Zero calendar months denotes the fixed seven-day checkout.
alter table st_private.finik_orders drop constraint finik_orders_months_check,
 add constraint finik_orders_months_check check (months in (0,1,12,24,36));
alter table st_private.finik_orders alter column amount set expression as
 (case months when 0 then 1 when 1 then 320 when 12 then 1999 when 24 then 3999 when 36 then 5997 end);

create or replace function public.st_finik_settle(p_order uuid,p_transaction text,p_amount numeric) returns void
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
         +case when o.months=0 then interval '7 days' else make_interval(months=>o.months) end;
 update st_private.accounts set paid=true,paid_until=greatest(expiry,paid_until),access_notice_pending=true
 where owner=o.owner and not (paid and paid_until is null);
 update st_private.finik_orders set transaction_id=p_transaction,settled_at=now() where id=o.id;
end $$;
