-- Reviewed source. Apply ONLY the generated migration, after explicit approval.
begin;
create schema st_loyalty;
revoke all on schema st_loyalty from public,anon,authenticated;
create table st_loyalty.config (
 singleton boolean primary key default true check(singleton),
 income integer[] not null default '{5,1,1}', expense integer[] not null default '{2,1,1}',
 section_points integer not null default 10, section_month_max integer not null default 30,
 sections_enabled boolean not null default false check(not sections_enabled),
 package_stars integer not null default 100 check(package_stars>0),
 package_days integer not null default 3 check(package_days>0),
 days_per_month integer not null default 5, day_seconds integer not null default 86400,
 rating_zone text not null default 'UTC', launched_at timestamptz not null default now()
);
insert into st_loyalty.config default values;
create table st_loyalty.wallets (
 owner uuid primary key references auth.users(id) on delete cascade,
 balance bigint not null default 0, reward_zone text not null default 'Asia/Bishkek',
 display_zone text not null default 'Asia/Bishkek', zone_selected boolean not null default false,
 nickname text not null default '', public_rating boolean not null default false,
 bonus_seconds numeric not null default 0 check(bonus_seconds>=0),
 checked_at timestamptz not null default now(), pause_until timestamptz,
 exchanged_days integer not null default 0 check(exchanged_days>=0),
 admin_blocked boolean not null default false, uncertain_access boolean not null default false,
 bonus_running boolean not null default false
);
create table st_loyalty.events (
 id bigint generated always as identity primary key,
 owner uuid not null references auth.users(id) on delete cascade,
 event_key text not null, kind text not null,
 stars integer not null default 0, activity integer not null default 0,
 rating_month date, at timestamptz not null default now(),
 seconds numeric not null default 0, starts_at timestamptz, ends_at timestamptz,
 unique(owner,event_key)
);
create index loyalty_events_month on st_loyalty.events(rating_month,owner) where activity<>0;
create table st_loyalty.operations (
 owner uuid not null references auth.users(id) on delete cascade,
 operation_id text not null, record_key text not null, fingerprint text not null,
 reward_day date, rating_month date, income_slot integer, expense_slot integer,
 stars integer not null default 0, reversed boolean not null default false,
 primary key(owner,operation_id)
);
create index loyalty_fingerprint on st_loyalty.operations(owner,fingerprint);
create table st_loyalty.daily (
 owner uuid not null references auth.users(id) on delete cascade, day date not null,
 income integer not null default 0, expense integer not null default 0, primary key(owner,day)
);
create table st_loyalty.payments (
 id uuid primary key default gen_random_uuid(), owner uuid not null references auth.users(id),
 request_id uuid not null references st_regional.requests(id), source text not null,
 payment_id text not null, plan text not null, access_level text not null check(access_level='full'),
 starts_at timestamptz not null, ends_at timestamptz not null check(ends_at>starts_at),
 months integer not null check(months>0), quota_days integer not null check(quota_days>0),
 status text not null default 'confirmed' check(status in ('confirmed','refunded','canceled')),
 evidence text not null, actor uuid not null references auth.users(id), confirmed_at timestamptz not null default now(),
 unique(source,payment_id)
);
create index loyalty_payment_owner on st_loyalty.payments(owner);
create table st_loyalty.payment_audit (
 id bigint generated always as identity primary key, payment uuid not null references st_loyalty.payments(id),
 actor uuid not null references auth.users(id), at timestamptz not null default now(),
 status text not null, reason text not null
);
create table st_loyalty.confirmed_ends (
 request_id uuid primary key references st_regional.requests(id), ends_at timestamptz not null,
 actor uuid not null references auth.users(id), evidence text not null, at timestamptz not null default now()
);
create function st_loyalty.uncertain(u uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from st_regional.requests r where owner=u and
 ((status='revoked' and confirmed_at is not null) or (method='patreon' and
 (status='pending' or (status='active' and isfinite(expires_at) and not exists
 (select 1 from st_loyalty.confirmed_ends e where e.request_id=r.id and e.ends_at=r.expires_at))))));
$$;
-- Legacy IDs are tombstoned without granting historical rewards.
insert into st_loyalty.operations(owner,operation_id,record_key,fingerprint)
select owner,e->>'id',key,md5((e-'id'-'done')::text) from st_private.records,
lateral jsonb_array_elements(data->'entries') e where kind='months' and e->>'id' is not null
on conflict do nothing;

create function st_loyalty.nonbonus_until(u uuid) returns timestamptz
language sql stable set search_path='' as $$
 select greatest(st_private.regional_access_until(u),st_private.trial_until(u));
$$;
create function st_loyalty.ensure_wallet(u uuid) returns void language plpgsql set search_path='' as $$
begin
 if u is null then raise exception 'AUTH_REQUIRED'; end if;
 insert into st_loyalty.wallets(owner,pause_until,uncertain_access)
 values(u,st_loyalty.nonbonus_until(u),st_loyalty.uncertain(u)) on conflict do nothing;
 perform 1 from st_loyalty.wallets where owner=u for update;
end $$;
create function st_loyalty.remaining(w st_loyalty.wallets, stamp timestamptz) returns numeric
language sql immutable set search_path='' as $$
 select case when w.admin_blocked or w.uncertain_access then w.bonus_seconds else
 greatest(0,w.bonus_seconds-greatest(0,extract(epoch from (stamp-greatest(w.checked_at,coalesce(w.pause_until,w.checked_at)))))) end;
$$;
create function st_loyalty.settle(u uuid) returns void language plpgsql set search_path='' as $$
declare w st_loyalty.wallets; left_seconds numeric; started timestamptz; used numeric;
begin
 perform st_loyalty.ensure_wallet(u);
 select * into strict w from st_loyalty.wallets where owner=u;
 left_seconds:=st_loyalty.remaining(w,now()); used:=w.bonus_seconds-left_seconds;
 started:=greatest(w.checked_at,coalesce(w.pause_until,w.checked_at));
 if used>0 then
  insert into st_loyalty.events(owner,event_key,kind,seconds,starts_at,ends_at)
  values(u,'consume:'||w.checked_at::text,'bonus_consumed',-used,started,started+used*interval '1 second');
  if not w.bonus_running then
   insert into st_loyalty.events(owner,event_key,kind,at)
   values(u,'start:'||started::text,'bonus_started',started) on conflict do nothing;
  end if;
  if left_seconds=0 then
   insert into st_loyalty.events(owner,event_key,kind,at)
   values(u,'end:'||started::text,'bonus_ended',started+used*interval '1 second') on conflict do nothing;
  end if;
 end if;
 update st_loyalty.wallets set bonus_seconds=left_seconds,checked_at=now(),
 bonus_running=left_seconds>0 and not admin_blocked and not uncertain_access and coalesce(pause_until<=now(),true) where owner=u;
end $$;
create function st_loyalty.bonus_until(u uuid) returns timestamptz language sql stable set search_path='' as $$
 select case when not w.admin_blocked and not w.uncertain_access and st_loyalty.remaining(w,now())>0 then
 greatest(now(),coalesce(w.pause_until,now()))+st_loyalty.remaining(w,now())*interval '1 second' end
 from st_loyalty.wallets w where owner=u;
$$;
-- Keep the same entry point used by every existing access check.
create or replace function st_private.effective_access_until(u uuid) returns timestamptz
language sql stable security definer set search_path='' as $$
 select case when exists(select 1 from st_loyalty.wallets where owner=u and admin_blocked) then null else
 greatest(st_loyalty.nonbonus_until(u),st_loyalty.bonus_until(u)) end;
$$;
-- Capture the old access boundary BEFORE a payment/access mutation; pause AFTER it.
create function st_loyalty.access_change() returns trigger language plpgsql security definer set search_path='' as $$
declare u uuid:=case when TG_OP='DELETE' then old.owner else new.owner end;
begin
 if exists(select 1 from st_loyalty.wallets where owner=u) then
  if TG_WHEN='BEFORE' then perform st_loyalty.settle(u);
  else
   update st_loyalty.wallets set pause_until=st_loyalty.nonbonus_until(u),
   uncertain_access=st_loyalty.uncertain(u),bonus_running=false where owner=u;
   insert into st_loyalty.events(owner,event_key,kind) values(u,'access:'||gen_random_uuid(),'access_changed');
  end if;
 end if;
 if TG_OP='DELETE' then return old; else return new; end if;
end $$;
create trigger loyalty_before_access before insert or update or delete on st_private.accounts for each row execute function st_loyalty.access_change();
create trigger loyalty_after_access after insert or update or delete on st_private.accounts for each row execute function st_loyalty.access_change();
create trigger loyalty_before_regional before insert or update or delete on st_regional.requests for each row execute function st_loyalty.access_change();
create trigger loyalty_after_regional after insert or update or delete on st_regional.requests for each row execute function st_loyalty.access_change();
create trigger loyalty_before_trial before insert or update or delete on st_private.trials for each row execute function st_loyalty.access_change();
create trigger loyalty_after_trial after insert or update or delete on st_private.trials for each row execute function st_loyalty.access_change();

create function st_loyalty.record_change() returns trigger language plpgsql security definer set search_path='' as $$
declare u uuid; previous jsonb:='[]'; current_entries jsonb:='[]'; e jsonb; op st_loyalty.operations;
 c st_loyalty.config; w st_loyalty.wallets; d date; m date; fp text; n integer; inc integer; exp integer; points integer;
begin
 u:=case when TG_OP='DELETE' then old.owner else new.owner end;
 if (case when TG_OP='DELETE' then old.kind else new.kind end)<>'months' then return null; end if;
 perform st_loyalty.ensure_wallet(u);
 select * into w from st_loyalty.wallets where owner=u;
 select * into c from st_loyalty.config;
 if TG_OP<>'INSERT' then previous:=old.data->'entries'; end if;
 if TG_OP<>'DELETE' then current_entries:=new.data->'entries'; end if;
 -- Reject ambiguous IDs before they can bypass edit/delete attribution.
 if exists(select 1 from jsonb_array_elements(current_entries) x where nullif(x->>'id','') is null or length(x->>'id')>100)
 or (select count(*) from jsonb_array_elements(current_entries))<>(select count(distinct x->>'id') from jsonb_array_elements(current_entries) x)
 then raise exception 'BAD_OPERATION_ID'; end if;
 for e in select x from jsonb_array_elements(previous) x where not exists(select 1 from jsonb_array_elements(current_entries) y where y->>'id'=x->>'id') loop
  select * into op from st_loyalty.operations where owner=u and operation_id=e->>'id';
  if found and not op.reversed then
   update st_loyalty.operations set reversed=true where owner=u and operation_id=op.operation_id;
   if op.stars>0 then
    update st_loyalty.wallets set balance=balance-op.stars where owner=u;
    insert into st_loyalty.events(owner,event_key,kind,stars,activity,rating_month)
    values(u,'reverse:'||op.operation_id,'reversal',-op.stars,-op.stars,op.rating_month);
   end if;
  end if;
 end loop;
 select count(*) into n from jsonb_array_elements(current_entries) x where not exists(select 1 from jsonb_array_elements(previous) y where y->>'id'=x->>'id');
 d:=(now() at time zone w.reward_zone)::date;
 m:=date_trunc('month',now() at time zone c.rating_zone)::date;
 for e in select x from jsonb_array_elements(current_entries) x where not exists(select 1 from jsonb_array_elements(previous) y where y->>'id'=x->>'id') loop
  if exists(select 1 from st_loyalty.operations where owner=u and operation_id=e->>'id') then continue; end if;
  fp:=md5((e-'id'-'done')::text); points:=0; inc:=null; exp:=null;
  -- Bulk/import saves, transfer markers, duplicates and invalid money never earn.
  if n=1 and coalesce(current_setting('st_loyalty.import',true),'')<>'true'
   and not (e ?| array['imported','importId','transfer','transferId','duplicateOf'])
   and coalesce(e->>'income','') ~ '^[0-9]+(\.[0-9]+)?$'
   and coalesce(e->>'expense','') ~ '^[0-9]+(\.[0-9]+)?$'
   and not exists(select 1 from st_loyalty.operations where owner=u and fingerprint=fp) then
   insert into st_loyalty.daily(owner,day) values(u,d) on conflict do nothing;
   if (e->>'income')::numeric>0 then
    update st_loyalty.daily set income=least(income+1,4) where owner=u and day=d returning income into inc;
    points:=points+coalesce(c.income[inc],0);
   end if;
   if (e->>'expense')::numeric>0 then
    update st_loyalty.daily set expense=least(expense+1,4) where owner=u and day=d returning expense into exp;
    points:=points+coalesce(c.expense[exp],0);
   end if;
  end if;
  insert into st_loyalty.operations(owner,operation_id,record_key,fingerprint,reward_day,rating_month,income_slot,expense_slot,stars)
  values(u,e->>'id',new.key,fp,d,m,inc,exp,points);
  if points>0 then
   update st_loyalty.wallets set balance=balance+points where owner=u;
   insert into st_loyalty.events(owner,event_key,kind,stars,activity,rating_month) values(u,'earn:'||(e->>'id'),'earned',points,points,m);
  elsif inc=4 or exp=4 then
   insert into st_loyalty.events(owner,event_key,kind) values(u,'limit:'||d::text||':'||case when inc=4 then 'income' else 'expense' end,'daily_limit') on conflict do nothing;
  end if;
 end loop;
 return null;
end $$;
create trigger loyalty_records after insert or update or delete on st_private.records for each row execute function st_loyalty.record_change();

-- Preserve the existing validation, revision conflict handling and payment gate.
alter function public.st_save(text,text,integer,jsonb) rename to st_save_before_loyalty;
alter function public.st_save_before_loyalty(text,text,integer,jsonb) set schema st_loyalty;
create function public.st_save(p_kind text,p_key text,p_revision integer,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; before_balance bigint; after_balance bigint;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 -- Same lock order as existing writer: account, then wallet.
 perform 1 from st_private.accounts where owner=auth.uid() for update;
 perform st_loyalty.settle(auth.uid());
 select balance into before_balance from st_loyalty.wallets where owner=auth.uid();
 result:=st_loyalty.st_save_before_loyalty(p_kind,p_key,p_revision,p_data);
 select balance into after_balance from st_loyalty.wallets where owner=auth.uid();
 return result||jsonb_build_object('loyalty',jsonb_build_object('awarded',greatest(0,after_balance-before_balance),'balance',greatest(0,after_balance),'debt',greatest(0,-after_balance)));
end $$;

create function st_loyalty.profile() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); w st_loyalty.wallets; c st_loyalty.config; quota integer; history jsonb; ranking jsonb; pos bigint; participants bigint; m date; paid_end timestamptz;
begin
 perform st_loyalty.settle(u);
 select * into w from st_loyalty.wallets where owner=u;
 select * into c from st_loyalty.config;
 select coalesce(sum(quota_days),0)-w.exchanged_days into quota from st_loyalty.payments where owner=u and status in ('confirmed','canceled');
 m:=date_trunc('month',now() at time zone c.rating_zone)::date;
 with scores as (select v.owner,v.nickname,coalesce(sum(e.activity),0) points from st_loyalty.wallets v
 left join st_loyalty.events e on e.owner=v.owner and e.rating_month=m where v.public_rating group by v.owner,v.nickname),
 ranked as (select *,rank() over(order by points desc) place from scores)
 select (select place from ranked where owner=u),count(*),
 (select coalesce(jsonb_agg(jsonb_build_object('nickname',nickname,'points',points,'place',place) order by place,nickname),'[]') from (select * from ranked order by place,nickname limit 50) top)
 into pos,participants,ranking from ranked;
 select coalesce(jsonb_agg(to_jsonb(x) order by id desc),'[]') into history from
 (select id,kind,stars,at,seconds from st_loyalty.events where owner=u order by id desc limit 50) x;
 select max(ends_at) into paid_end from st_loyalty.payments where owner=u and status in ('confirmed','canceled');
 return jsonb_build_object('balance',greatest(0,w.balance),'debt',greatest(0,-w.balance),'quota_days',greatest(0,quota),'quota_debt',greatest(0,-quota),
 'exchange_days',least(greatest(0,w.balance)/c.package_stars,greatest(0,quota)/c.package_days)*c.package_days,
 'package_stars',c.package_stars,'package_days',c.package_days,'day_seconds',c.day_seconds,
 'bonus_seconds',w.bonus_seconds,'paid_until',paid_end,'bonus_active',not w.admin_blocked and not w.uncertain_access and w.bonus_seconds>0 and coalesce(w.pause_until<=now(),true),
 'admin_blocked',w.admin_blocked,'uncertain_access',w.uncertain_access,
 'waiting',w.bonus_seconds>0 and coalesce(w.pause_until>now(),false),'nickname',w.nickname,'public_rating',w.public_rating,
 'reward_zone',w.reward_zone,'display_zone',w.display_zone,'ranking_zone',c.rating_zone,'month',m,
 'place',pos,'participants',participants,'ranking',ranking,'history',history,'sections_enabled',c.sections_enabled);
end $$;
create function st_loyalty.exchange(p_key uuid,p_packages integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); w st_loyalty.wallets; c st_loyalty.config; quota integer; days integer; cost integer;
begin
 perform st_loyalty.settle(u);
 if p_key is null or p_packages is null or p_packages not between 1 and 10000 then raise exception 'BAD_EXCHANGE'; end if;
 if exists(select 1 from st_loyalty.events where owner=u and event_key='exchange:'||p_key) then return st_loyalty.profile(); end if;
 select * into w from st_loyalty.wallets where owner=u;
 select * into c from st_loyalty.config; days:=p_packages*c.package_days; cost:=p_packages*c.package_stars;
 if w.admin_blocked or w.uncertain_access then raise exception 'ACCESS_ON_HOLD'; end if;
 select coalesce(sum(quota_days),0)-w.exchanged_days into quota from st_loyalty.payments where owner=u and status in ('confirmed','canceled');
 if w.balance<cost then raise exception 'INSUFFICIENT_STARS'; end if;
 if quota<days then raise exception 'INSUFFICIENT_QUOTA'; end if;
 update st_loyalty.wallets set balance=balance-cost,exchanged_days=exchanged_days+days,bonus_seconds=bonus_seconds+days::numeric*c.day_seconds where owner=u;
 insert into st_loyalty.events(owner,event_key,kind,stars,seconds) values(u,'exchange:'||p_key,'exchange',-cost,days::numeric*c.day_seconds);
 return st_loyalty.profile();
end $$;
create function st_loyalty.preferences(p_nickname text,p_public boolean,p_zone text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform st_loyalty.ensure_wallet(auth.uid());
 if p_nickname is null or length(btrim(p_nickname))>40 or p_nickname ~ '[@[:cntrl:]]' or (p_public and length(btrim(p_nickname))<2)
 or p_public is null or p_zone is null or not exists(select 1 from pg_timezone_names where name=p_zone) then raise exception 'BAD_PROFILE'; end if;
 update st_loyalty.wallets set nickname=btrim(p_nickname),public_rating=p_public,display_zone=p_zone,
 reward_zone=case when not zone_selected and not exists(select 1 from st_loyalty.daily where owner=auth.uid()) then p_zone else reward_zone end,zone_selected=true where owner=auth.uid();
 return st_loyalty.profile();
end $$;

-- This confirms evidence for loyalty only. Existing payment/access workflow stays authoritative.
create function st_loyalty.confirm_payment(p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); r st_regional.requests; prior st_loyalty.payments; months integer;
 start_at timestamptz; end_at timestamptz; pid uuid; c st_loyalty.config;
begin
 if actor is null or not st_private.is_manager() then raise exception 'FORBIDDEN'; end if;
 select * into strict r from st_regional.requests where id=(p->>'request_id')::uuid;
 perform st_loyalty.settle(r.owner);
 if r.status<>'active' or r.confirmed_at is null then raise exception 'CONFIRMED_ACCESS_REQUIRED'; end if;
 if nullif(btrim(p->>'payment_id'),'') is null or length(p->>'payment_id')>180 or length(coalesce(p->>'evidence','')) not between 5 and 2000 then raise exception 'VERIFICATION_REQUIRED'; end if;
 start_at:=(p->>'starts_at')::timestamptz; end_at:=(p->>'ends_at')::timestamptz;
 select * into prior from st_loyalty.payments where source=r.method and payment_id=btrim(p->>'payment_id');
 if found then
  if prior.owner<>r.owner or prior.request_id<>r.id or prior.starts_at is distinct from start_at or prior.ends_at is distinct from end_at then raise exception 'PAYMENT_CONFLICT'; end if;
  return jsonb_build_object('id',prior.id,'status',prior.status,'replayed',true);
 end if;
 select * into c from st_loyalty.config;
 if start_at is null or end_at is null or not isfinite(start_at) or not isfinite(end_at) or start_at>=end_at or start_at>now()
 or start_at<c.launched_at or end_at>r.expires_at then raise exception 'PAYMENT_PERIOD_REVIEW_REQUIRED'; end if;
 select pl.months into months from st_regional.plans pl where pl.id=r.plan;
 if months is null or months<1 or months>36 or (r.method='patreon' and months<>1) then raise exception 'UNSUPPORTED_PLAN'; end if;
 -- Exact confirmed calendar term; no duration inference from money or infinity.
 if abs(extract(epoch from (end_at-(((start_at at time zone 'UTC')+make_interval(months=>months)) at time zone 'UTC'))))>86400 then raise exception 'PAYMENT_TERM_MISMATCH'; end if;
 if exists(select 1 from st_loyalty.payments where owner=r.owner and tstzrange(starts_at,ends_at,'[)') && tstzrange(start_at,end_at,'[)')) then raise exception 'OVERLAPPING_PAYMENT'; end if;
 insert into st_loyalty.payments(owner,request_id,source,payment_id,plan,access_level,starts_at,ends_at,months,quota_days,evidence,actor)
 values(r.owner,r.id,r.method,btrim(p->>'payment_id'),r.plan,'full',start_at,end_at,months,months*c.days_per_month,p->>'evidence',actor) returning id into pid;
 insert into st_loyalty.payment_audit(payment,actor,status,reason) values(pid,actor,'confirmed',p->>'evidence');
 -- Late evidence refunds only actual bonus seconds spent inside this paid period.
 -- All recorded periods (including refunds) remain non-overlapping, preventing double compensation.
 with consumed as (select coalesce(sum(extract(epoch from least(ends_at,end_at)-greatest(starts_at,start_at))),0) seconds
 from st_loyalty.events where owner=r.owner and kind='bonus_consumed' and starts_at<end_at and ends_at>start_at),
 credited as (insert into st_loyalty.events(owner,event_key,kind,seconds)
 select r.owner,'late-payment:'||pid,'bonus_restored',seconds from consumed where seconds>0 returning seconds)
 update st_loyalty.wallets set bonus_seconds=bonus_seconds+credited.seconds from credited where owner=r.owner;
 return jsonb_build_object('id',pid,'status','confirmed','quota_days',months*c.days_per_month);
end $$;
create function st_loyalty.block_access(p_owner uuid,p_blocked boolean,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not st_private.is_manager() then raise exception 'FORBIDDEN'; end if;
 if p_blocked is null or length(coalesce(p_reason,'')) not between 5 and 2000 then raise exception 'BAD_BLOCK'; end if;
 perform st_loyalty.settle(p_owner);
 update st_loyalty.wallets set admin_blocked=p_blocked,bonus_running=false where owner=p_owner;
 insert into st_loyalty.events(owner,event_key,kind) values(p_owner,'block:'||gen_random_uuid(),case when p_blocked then 'admin_blocked' else 'admin_unblocked' end);
 -- Actor and reason are administrative data, never exposed in the public ranking.
 insert into st_regional.audit(actor,action,details) values(auth.uid(),'loyalty_access_block',jsonb_build_object('owner',p_owner,'blocked',p_blocked,'reason',p_reason));
 return jsonb_build_object('ok',true);
end $$;
create function public.st_loyalty_block_access(p_owner uuid,p_blocked boolean,p_reason text) returns jsonb language sql security invoker set search_path='' as $$ select st_loyalty.block_access(p_owner,p_blocked,p_reason); $$;
create function st_loyalty.confirm_end(p_request uuid,p_end timestamptz,p_evidence text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r st_regional.requests;
begin
 if auth.uid() is null or not st_private.is_manager() then raise exception 'FORBIDDEN'; end if;
 if p_end is null or not isfinite(p_end) or p_end>now() or length(coalesce(p_evidence,'')) not between 5 and 2000 then raise exception 'VERIFICATION_REQUIRED'; end if;
 select * into strict r from st_regional.requests where id=p_request for update;
 if r.confirmed_at is null or p_end<r.created_at then raise exception 'BAD_CONFIRMED_END'; end if;
 perform st_loyalty.settle(r.owner);
 insert into st_loyalty.confirmed_ends(request_id,ends_at,actor,evidence) values(r.id,p_end,auth.uid(),p_evidence)
 on conflict(request_id) do update set ends_at=excluded.ends_at,actor=excluded.actor,evidence=excluded.evidence,at=now();
 -- Explicit verified expiry is different from an administrative freeze/revoke.
 update st_regional.requests set status='active',expires_at=p_end,revision=revision+1 where id=r.id;
 insert into st_regional.audit(request_id,actor,action,details) values(r.id,auth.uid(),'confirmed_paid_end',jsonb_build_object('end',p_end,'evidence',p_evidence));
 return jsonb_build_object('ok',true);
end $$;
create function public.st_loyalty_confirm_end(p_request uuid,p_end timestamptz,p_evidence text) returns jsonb language sql security invoker set search_path='' as $$ select st_loyalty.confirm_end(p_request,p_end,p_evidence); $$;
create function st_loyalty.payment_status(p_id uuid,p_status text,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare pay st_loyalty.payments;
begin
 if auth.uid() is null or not st_private.is_manager() then raise exception 'FORBIDDEN'; end if;
 if p_status is null or p_status not in ('refunded','canceled') or length(coalesce(p_reason,'')) not between 5 and 2000 then raise exception 'BAD_PAYMENT_STATUS'; end if;
 select * into strict pay from st_loyalty.payments where id=p_id;
 perform st_loyalty.settle(pay.owner);
 select * into strict pay from st_loyalty.payments where id=p_id for update;
 if pay.status=p_status then return jsonb_build_object('ok',true); end if;
 if pay.status='refunded' then raise exception 'FINAL_PAYMENT_STATUS'; end if;
 update st_loyalty.payments set status=p_status where id=p_id;
 insert into st_loyalty.payment_audit(payment,actor,status,reason) values(p_id,auth.uid(),p_status,p_reason);
 insert into st_loyalty.events(owner,event_key,kind) values(pay.owner,'payment:'||p_id||':'||p_status,'payment_'||p_status);
 return jsonb_build_object('ok',true);
end $$;
create function st_loyalty.admin_payments(p_request uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not st_private.is_manager() then raise exception 'FORBIDDEN'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(p) order by confirmed_at desc),'[]') from st_loyalty.payments p where request_id=p_request);
end $$;
create function st_loyalty.view_profile() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform st_loyalty.ensure_wallet(auth.uid());
 insert into st_loyalty.events(owner,event_key,kind) values(auth.uid(),'view:'||date_trunc('hour',now())::text,'profile_viewed') on conflict do nothing;
 return st_loyalty.profile();
end $$;
create function public.st_loyalty_profile() returns jsonb language sql security invoker set search_path='' as $$ select st_loyalty.view_profile(); $$;
create function public.st_loyalty_exchange(p_key uuid,p_packages integer) returns jsonb language sql security invoker set search_path='' as $$ select st_loyalty.exchange(p_key,p_packages); $$;
create function public.st_loyalty_preferences(p_nickname text,p_public boolean,p_zone text) returns jsonb language sql security invoker set search_path='' as $$ select st_loyalty.preferences(p_nickname,p_public,p_zone); $$;
create function public.st_loyalty_confirm_payment(p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select st_loyalty.confirm_payment(p); $$;
create function public.st_loyalty_payment_status(p_id uuid,p_status text,p_reason text) returns jsonb language sql security invoker set search_path='' as $$ select st_loyalty.payment_status(p_id,p_status,p_reason); $$;
create function public.st_loyalty_admin_payments(p_request uuid) returns jsonb language sql security invoker set search_path='' as $$ select st_loyalty.admin_payments(p_request); $$;
do $$ declare t text; begin
 foreach t in array array['config','wallets','events','operations','daily','payments','payment_audit','confirmed_ends'] loop
 execute format('alter table st_loyalty.%I enable row level security',t);
 end loop;
end $$;
revoke all on all tables in schema st_loyalty from public,anon,authenticated;
revoke all on all sequences in schema st_loyalty from public,anon,authenticated;
revoke all on all functions in schema st_loyalty from public,anon,authenticated;
grant usage on schema st_loyalty to authenticated;
grant execute on function st_loyalty.confirm_end(uuid,timestamptz,text) to authenticated;
revoke all on function public.st_loyalty_confirm_end(uuid,timestamptz,text) from public,anon;
grant execute on function public.st_loyalty_confirm_end(uuid,timestamptz,text) to authenticated;
grant execute on function st_loyalty.block_access(uuid,boolean,text) to authenticated;
revoke all on function public.st_loyalty_block_access(uuid,boolean,text) from public,anon;
grant execute on function public.st_loyalty_block_access(uuid,boolean,text) to authenticated;
grant execute on function st_loyalty.view_profile(),st_loyalty.exchange(uuid,integer),st_loyalty.preferences(text,boolean,text),st_loyalty.confirm_payment(jsonb),st_loyalty.payment_status(uuid,text,text),st_loyalty.admin_payments(uuid) to authenticated;
revoke all on function public.st_save(text,text,integer,jsonb),public.st_loyalty_profile(),public.st_loyalty_exchange(uuid,integer),public.st_loyalty_preferences(text,boolean,text),public.st_loyalty_confirm_payment(jsonb),public.st_loyalty_payment_status(uuid,text,text),public.st_loyalty_admin_payments(uuid) from public,anon;
grant execute on function public.st_save(text,text,integer,jsonb),public.st_loyalty_profile(),public.st_loyalty_exchange(uuid,integer),public.st_loyalty_preferences(text,boolean,text),public.st_loyalty_confirm_payment(jsonb),public.st_loyalty_payment_status(uuid,text,text),public.st_loyalty_admin_payments(uuid) to authenticated;
commit;
