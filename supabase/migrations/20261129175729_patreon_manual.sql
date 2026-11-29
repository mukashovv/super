alter table st_regional.requests drop constraint requests_method_check,
 add constraint requests_method_check check(method in ('boosty','whatsapp','patreon'));

create unique index patreon_active_subscription on st_regional.requests(lower(boosty_email))
 where method='patreon' and status='active';

create function public.st_regional_patreon(p_email text,p_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=st_regional.require_user(); attempts int; rid uuid; stamp timestamptz:=now();
begin
 insert into st_regional.attempts as a(owner,count) values(u,1)
 on conflict(owner) do update set count=case when a.window_at<=now()-interval '1 hour' then 1 else least(6,a.count+1) end,
 window_at=case when a.window_at<=now()-interval '1 hour' then now() else a.window_at end returning count into attempts;
 if attempts>5 then return jsonb_build_object('error','RATE_LIMIT'); end if;
 if p_email is null or length(p_email)>254 or btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then return jsonb_build_object('error','EMAIL_REQUIRED'); end if;
 if p_code is null or length(p_code)>100 or encode(sha256(convert_to(upper(btrim(p_code)),'UTF8')),'hex')<>'f75b0c846840bc7caf226b14adfaf0f05fcdd4d84f3d598be54f5a1e08498206' then return jsonb_build_object('error','INVALID_CODE'); end if;
 insert into st_regional.requests(owner,boosty_email,plan,method,status,expires_at)
 values(u,lower(btrim(p_email)),'monthly','patreon','pending',stamp)
 on conflict(owner) where status='pending' do nothing returning id into rid;
 if rid is null then return jsonb_build_object('error','ALREADY_PENDING'); end if;
 insert into st_regional.audit(request_id,actor,action) values(rid,u,'submitted');
 insert into st_regional.notifications(request_id,kind,period_end) values(rid,'new_request',stamp);
 return jsonb_build_object('id',rid,'status','pending');
end $$;
revoke all on function public.st_regional_patreon(text,text) from public,anon;
grant execute on function public.st_regional_patreon(text,text) to authenticated;

create or replace function st_regional.my_requests() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=st_regional.require_user(); begin
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'plan',plan,'method',method,'status',case when method='patreon' and status='pending' then 'pending' when status in ('pending','active') and expires_at<=now() then 'expired' else status end,'expires_at',expires_at,'created_at',created_at) order by created_at desc),'[]') from st_regional.requests where owner=u);
end $$;
