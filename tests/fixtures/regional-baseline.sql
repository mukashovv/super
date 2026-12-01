-- Regional payments. No activation codes or secret values belong in this file.
begin;
create schema st_regional;
revoke all on schema st_regional from public,anon,authenticated;
grant usage on schema st_regional to authenticated;
create table st_regional.settings(singleton boolean primary key default true check(singleton), provisional_hours integer not null default 24 check(provisional_hours between 1 and 168));
insert into st_regional.settings default values;
create table st_regional.plans(id text primary key, months integer not null, price integer not null check(price>0), url text not null check(url ~ '^https://boosty\.to/super_tablica(/|$)'), code_hash text unique);
insert into st_regional.plans values
('monthly',1,320,'https://boosty.to/super_tablica/purchase/4125522?ssource=DIRECT&share=subscription_link',null),
('year1',12,1999,'https://boosty.to/super_tablica/posts/f7c26d59-364c-4c06-a51e-93e1e40fa6ec?share=post_link',null),
('year2',24,3999,'https://boosty.to/super_tablica/posts/5bfc19b5-e988-4e7c-8b2e-e703e45e5dbf?share=post_link',null),
('year3',36,5997,'https://boosty.to/super_tablica/posts/a3c25db7-8dd2-4367-8598-bc588b4376bd?share=post_link',null);
create table st_regional.attempts(owner uuid primary key references auth.users(id), window_at timestamptz not null default now(), count integer not null default 0);
create table st_regional.provisional(owner uuid primary key references auth.users(id), expires_at timestamptz not null);
create table st_regional.requests(
 id uuid primary key default gen_random_uuid(), owner uuid not null references auth.users(id),
 boosty_email text, plan text not null references st_regional.plans(id), method text not null check(method in ('boosty','whatsapp')),
 status text not null check(status in ('pending','active','revoked','rejected')),
 created_at timestamptz not null default now(), confirmed_at timestamptz, last_payment_at timestamptz,
 expires_at timestamptz not null, purchase_id text, verification text, comment text not null default '',
 revision integer not null default 1
);
create index requests_owner on st_regional.requests(owner);
create index requests_expiry on st_regional.requests(expires_at);
create unique index pending_owner on st_regional.requests(owner) where status='pending';
-- Keep purchase claims even after revocation: no transfer to another account.
create table st_regional.claims(method text not null, purchase_id text not null, owner uuid not null references auth.users(id), request_id uuid not null references st_regional.requests(id), primary key(method,purchase_id));
create table st_regional.audit(id bigint generated always as identity primary key, request_id uuid references st_regional.requests(id), actor uuid, action text not null, at timestamptz not null default now(), details jsonb not null default '{}');
create table st_regional.notifications(id bigint generated always as identity primary key, request_id uuid not null references st_regional.requests(id), kind text not null, period_end timestamptz not null, created_at timestamptz not null default now(), sent_at timestamptz, unique(request_id,kind,period_end));
do $$ declare t text; begin
 foreach t in array array['settings','plans','attempts','provisional','requests','claims','audit','notifications'] loop
 execute format('alter table st_regional.%I enable row level security',t);
 execute format('revoke all on st_regional.%I from public,anon,authenticated',t);
 end loop;
end $$;

create function st_regional.require_user() returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); begin
 if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null and deleted_at is null) then raise exception 'AUTH_REQUIRED'; end if;
 return u;
end $$;
create function st_regional.require_manager() returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=st_regional.require_user(); begin
 if not st_private.is_manager() then raise exception 'FORBIDDEN' using errcode='42501'; end if; return u;
end $$;
create function st_regional.digest_code(code text) returns text language plpgsql security definer set search_path='' as $$
declare secret text; begin
 select decrypted_secret into secret from vault.decrypted_secrets where name='st_regional_hmac';
 if secret is null then raise exception 'REGIONAL_NOT_READY'; end if;
 return encode(extensions.hmac(upper(btrim(code)),secret,'sha256'),'hex');
end $$;
create function st_regional.catalog() returns jsonb language sql security definer set search_path='' as $$
 select jsonb_agg(jsonb_build_object('id',id,'months',months,'price',price,'url',url) order by months) from st_regional.plans;
$$;
create function st_regional.my_requests() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=st_regional.require_user(); begin
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'plan',plan,'method',method,'status',case when status in ('pending','active') and expires_at<=now() then 'expired' else status end,'expires_at',expires_at,'created_at',created_at) order by created_at desc),'[]') from st_regional.requests where owner=u);
end $$;
create function st_regional.activate(p_kind text,p_email text,p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=st_regional.require_user(); a st_regional.attempts; p text; expiry timestamptz; rid uuid; begin
 -- Serialize attempts and requests per user; return errors rather than raise so counters commit.
 insert into st_regional.attempts(owner) values(u) on conflict do nothing;
 select * into a from st_regional.attempts where owner=u for update;
 if a.window_at<=now()-interval '1 hour' then update st_regional.attempts set window_at=now(),count=0 where owner=u; a.count:=0; end if;
 if a.count>=5 then return jsonb_build_object('error','RATE_LIMIT'); end if;
 update st_regional.attempts set count=count+1 where owner=u;
 if p_email is null or length(p_email)>254 or btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then return jsonb_build_object('error','EMAIL_REQUIRED'); end if;
 if exists(select 1 from st_regional.requests where owner=u and status='pending') then return jsonb_build_object('error','ALREADY_PENDING'); end if;
 if p_kind='monthly' then p:='monthly';
 elsif p_kind='long' and p_code is not null and length(p_code)<=100 then
 select id into p from st_regional.plans where code_hash=st_regional.digest_code(p_code) and id<>'monthly';
 end if;
 if p is null then return jsonb_build_object('error','INVALID_CODE'); end if;
 insert into st_regional.provisional(owner,expires_at) select u,now()+make_interval(hours=>provisional_hours) from st_regional.settings on conflict do nothing;
 select expires_at into expiry from st_regional.provisional where owner=u;
 insert into st_regional.requests(owner,boosty_email,plan,method,status,expires_at) values(u,lower(btrim(p_email)),p,'boosty','pending',expiry) returning id into rid;
 insert into st_regional.audit(request_id,actor,action) values(rid,u,'submitted');
 insert into st_regional.notifications(request_id,kind,period_end) values(rid,'new_request',expiry);
 return jsonb_build_object('id',rid,'expires_at',expiry,'status',case when expiry>now() then 'pending' else 'expired' end);
end $$;

-- One access decision for legacy grants, regional purchases, and optional future Paddle.
create function st_private.regional_access_until(u uuid) returns timestamptz language plpgsql stable set search_path='' as $$
declare result timestamptz; paddle_until timestamptz; begin
 select max(expiry) into result from (
 select case when paid_until is null then 'infinity'::timestamptz else paid_until end as expiry from st_private.accounts where owner=u and paid
 union all select expires_at from st_regional.requests where owner=u and status in ('pending','active')
 ) sources;
 if to_regprocedure('st_private.billing_until(uuid)') is not null then
 execute 'select st_private.billing_until($1)' into paddle_until using u;
 result:=greatest(result,paddle_until);
 end if;
 return result;
end $$;
create or replace function st_private.has_access(a st_private.accounts) returns boolean language sql stable set search_path='' as $$
 select coalesce(st_private.regional_access_until(a.owner)>now(),false);
$$;
revoke all on function st_private.regional_access_until(uuid) from public,anon,authenticated;

create function st_regional.admin_list(p_search text,p_filter text,p_offset integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=st_regional.require_manager(); begin
 if p_offset is null or p_offset<0 or length(p_search)>254 then raise exception 'BAD_INPUT'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (
 select r.*,a.email as account_email,case when r.status in ('pending','active') and r.expires_at<=now() then 'expired' else r.status end as effective_status
 from st_regional.requests r join auth.users a on a.id=r.owner
 where (coalesce(p_search,'')='' or a.email ilike '%'||p_search||'%' or r.boosty_email ilike '%'||p_search||'%' or r.purchase_id ilike '%'||p_search||'%')
 and (p_filter='all' or p_filter=r.status or (p_filter='review' and r.plan='monthly' and r.status='active' and r.expires_at<=now()+interval '3 days') or (p_filter='due' and r.status='active' and r.expires_at<=now()+interval '3 days') or (p_filter='expired' and r.status in ('pending','active') and r.expires_at<=now()))
 order by r.created_at desc,r.id limit 51 offset p_offset) x);
end $$;
create function st_regional.history(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin perform st_regional.require_manager(); return (select coalesce(jsonb_agg(to_jsonb(a) order by at desc),'[]') from st_regional.audit a where request_id=p_id); end $$;
create function st_regional.admin_change(p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=st_regional.require_manager(); r st_regional.requests; action text:=p->>'action'; who uuid; until_at timestamptz; paid_at timestamptz; identity text; evidence text; c st_regional.claims; begin
 if action is null or action not in ('confirm','reject','revoke','extend','set_expiry','manual') then raise exception 'BAD_INPUT'; end if;
 if length(coalesce(p->>'comment',''))>2000 then raise exception 'BAD_INPUT'; end if;
 if action='manual' then
 select id into who from auth.users where lower(email)=lower(btrim(p->>'email')) and deleted_at is null and email_confirmed_at is not null;
 if who is null then raise exception 'ACCOUNT_UNAVAILABLE'; end if;
 if p->>'plan' not in ('monthly','year1','year2','year3') or p->>'method' not in ('boosty','whatsapp') then raise exception 'BAD_INPUT'; end if;
 insert into st_regional.requests(owner,plan,method,status,expires_at,boosty_email) values(who,p->>'plan',p->>'method','active',now(),nullif(lower(btrim(p->>'boosty_email')),'')) returning * into r;
 else
 select * into r from st_regional.requests where id=(p->>'id')::uuid for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 if r.revision is distinct from (p->>'revision')::integer then raise exception 'STALE_VERSION'; end if;
 end if;
 if action='confirm' and r.status<>'pending' then raise exception 'BAD_STATE'; end if;
 if action='reject' and r.status<>'pending' then raise exception 'BAD_STATE'; end if;
 if action in ('extend','set_expiry') and r.status<>'active' then raise exception 'BAD_STATE'; end if;
 if action in ('confirm','manual','extend') then
 until_at:=(p->>'expires_at')::timestamptz; paid_at:=(p->>'paid_at')::timestamptz;
 identity:=lower(btrim(p->>'purchase_id')); evidence:=btrim(p->>'verification');
 if until_at is null or until_at<=now() or until_at>now()+interval '4 years' or paid_at is null or paid_at>now() or until_at<=paid_at or length(identity) not between 3 and 200 or identity is null or evidence is null or length(evidence) not between 3 and 2000 then raise exception 'VERIFICATION_REQUIRED'; end if;
 if action='extend' and until_at<=r.expires_at then raise exception 'BAD_INPUT'; end if;
 if action='extend' and exists(select 1 from st_regional.claims where method=r.method and purchase_id=identity) then raise exception 'PURCHASE_USED'; end if;
 insert into st_regional.claims(method,purchase_id,owner,request_id) values(r.method,identity,r.owner,r.id) on conflict do nothing;
 select * into c from st_regional.claims where method=r.method and purchase_id=identity;
 if c.owner<>r.owner or c.request_id<>r.id or (action='extend' and identity=r.purchase_id) then raise exception 'PURCHASE_USED'; end if;
 update st_regional.requests set status='active',confirmed_at=coalesce(confirmed_at,now()),last_payment_at=paid_at,expires_at=until_at,purchase_id=identity,verification=evidence where id=r.id;
 elsif action='set_expiry' then
 until_at:=(p->>'expires_at')::timestamptz;
 if until_at is null or until_at>now()+interval '4 years' or length(coalesce(p->>'comment',''))<3 then raise exception 'BAD_INPUT'; end if;
 update st_regional.requests set expires_at=until_at where id=r.id;
 else update st_regional.requests set status=case when action='reject' then 'rejected' else 'revoked' end where id=r.id;
 end if;
 update st_regional.requests set comment=coalesce(p->>'comment',''),revision=revision+1 where id=r.id;
 insert into st_regional.audit(request_id,actor,action,details) values(r.id,actor,action,jsonb_build_object('before',to_jsonb(r),'after',(select to_jsonb(x) from st_regional.requests x where id=r.id)));
 return jsonb_build_object('ok',true);
end $$;
create function st_regional.configure(p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=st_regional.require_manager(); begin
 if p ? 'hours' then update st_regional.settings set provisional_hours=(p->>'hours')::integer;
 else
 if p->>'id' not in ('monthly','year1','year2','year3') then raise exception 'BAD_INPUT'; end if;
 update st_regional.plans set price=(p->>'price')::integer,url=p->>'url' where id=p->>'id';
 if coalesce(p->>'code','')<>'' then
 if p->>'id'='monthly' or length(btrim(p->>'code')) not between 8 and 100 then raise exception 'BAD_INPUT'; end if;
 update st_regional.plans set code_hash=st_regional.digest_code(p->>'code') where id=p->>'id';
 end if;
 end if;
 -- Deliberately never log code, digest or secret.
 insert into st_regional.audit(actor,action,details) values(u,'settings_changed',p-'code');
 return jsonb_build_object('ok',true);
end $$;
create function st_regional.admin_settings() returns jsonb language plpgsql security definer set search_path='' as $$
begin perform st_regional.require_manager(); return jsonb_build_object('hours',(select provisional_hours from st_regional.settings),'plans',st_regional.catalog()); end $$;
create function st_regional.queue_reminders() returns integer language plpgsql security definer set search_path='' as $$
declare n integer; begin
 insert into st_regional.notifications(request_id,kind,period_end)
 select id,case when plan='monthly' then 'monthly_review' else 'expiring' end,expires_at from st_regional.requests
 where status='active' and expires_at<=now()+interval '3 days' and expires_at>now()-interval '7 days'
 on conflict do nothing;
 get diagnostics n=row_count; return n;
end $$;
create function st_regional.summary() returns jsonb language plpgsql security definer set search_path='' as $$
begin perform st_regional.require_manager(); perform st_regional.queue_reminders();
return jsonb_build_object('pending',(select count(*) from st_regional.requests where status='pending'),'due',(select count(*) from st_regional.requests where status='active' and expires_at<=now()+interval '3 days'));
end $$;
-- All private entrypoints are explicit; no implicit PUBLIC execute.
revoke all on all functions in schema st_regional from public,anon,authenticated;
grant execute on function st_regional.catalog() to anon,authenticated;
grant usage on schema st_regional to anon;
grant execute on function st_regional.summary(),st_regional.my_requests(),st_regional.activate(text,text,text),st_regional.admin_list(text,text,integer),st_regional.history(uuid),st_regional.admin_change(jsonb),st_regional.configure(jsonb),st_regional.admin_settings() to authenticated;
create function public.st_regional_summary() returns jsonb language sql security invoker set search_path='' as $$ select st_regional.summary(); $$;
create function public.st_regional_catalog() returns jsonb language sql security invoker set search_path='' as $$ select st_regional.catalog(); $$;
create function public.st_regional_my_requests() returns jsonb language sql security invoker set search_path='' as $$ select st_regional.my_requests(); $$;
create function public.st_regional_activate(p_kind text,p_email text,p_code text default '') returns jsonb language sql security invoker set search_path='' as $$ select st_regional.activate(p_kind,p_email,p_code); $$;
create function public.st_regional_admin_list(p_search text default '',p_filter text default 'all',p_offset integer default 0) returns jsonb language sql security invoker set search_path='' as $$ select st_regional.admin_list(p_search,p_filter,p_offset); $$;
create function public.st_regional_history(p_id uuid) returns jsonb language sql security invoker set search_path='' as $$ select st_regional.history(p_id); $$;
create function public.st_regional_admin_change(p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select st_regional.admin_change(p); $$;
create function public.st_regional_configure(p jsonb) returns jsonb language sql security invoker set search_path='' as $$ select st_regional.configure(p); $$;
create function public.st_regional_admin_settings() returns jsonb language sql security invoker set search_path='' as $$ select st_regional.admin_settings(); $$;
revoke all on function public.st_regional_summary(),public.st_regional_catalog(),public.st_regional_my_requests(),public.st_regional_activate(text,text,text),public.st_regional_admin_list(text,text,integer),public.st_regional_history(uuid),public.st_regional_admin_change(jsonb),public.st_regional_configure(jsonb),public.st_regional_admin_settings() from public,anon,authenticated;
grant execute on function public.st_regional_catalog() to anon,authenticated;
grant execute on function public.st_regional_summary(),public.st_regional_my_requests(),public.st_regional_activate(text,text,text),public.st_regional_admin_list(text,text,integer),public.st_regional_history(uuid),public.st_regional_admin_change(jsonb),public.st_regional_configure(jsonb),public.st_regional_admin_settings() to authenticated;
create or replace function public.st_book(p_month text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  a st_private.accounts%rowtype;
  m jsonb;
  d jsonb;
begin
  if u is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_month is null or p_month !~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$' then raise exception 'BAD_MONTH'; end if;
  insert into st_private.accounts(owner,trial) values(u,p_month) on conflict do nothing;
  select * into strict a from st_private.accounts where owner=u;
  insert into st_private.records(owner,kind,key,rev,data)
    values(u,'months',a.trial,1,'{"entries":[],"goals":[{"name":"Подушка","rate":20}]}') on conflict do nothing;
  select coalesce(jsonb_object_agg(key,jsonb_build_object('rev',rev,'data',data)) filter(where kind='months'),'{}'),
         coalesce(jsonb_object_agg(key,jsonb_build_object('rev',rev,'data',data)) filter(where kind='debts'),'{}')
    into m,d from st_private.records where owner=u and (kind='months' or st_private.has_access(a));
  return jsonb_build_object('paid',st_private.has_access(a),'manager',st_private.is_manager(),'paid_until',case when st_private.regional_access_until(u)='infinity' then null else st_private.regional_access_until(u) end,'trial',a.trial,'months',m,'debts',d);
end $$;
create or replace function public.st_members(p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  members jsonb;
begin
  if not st_private.is_manager() then raise exception 'FORBIDDEN' using errcode='42501'; end if;
  if p_offset is null or p_offset < 0 then raise exception 'BAD_OFFSET'; end if;
  select coalesce(jsonb_agg(to_jsonb(m) order by m.joined desc, m.id),'[]'::jsonb)
    into members
    from (
      select u.id, u.email, u.created_at as joined,
             coalesce(st_private.has_access(a),false) as active, case when st_private.regional_access_until(u.id)='infinity' then null else st_private.regional_access_until(u.id) end as paid_until,
             u.id = auth.uid() as self
      from auth.users u left join st_private.accounts a on a.owner = u.id
      where u.deleted_at is null and u.email is not null
      order by u.created_at desc, u.id offset p_offset limit 26
    ) m;
  return members;
end $$;
commit;
