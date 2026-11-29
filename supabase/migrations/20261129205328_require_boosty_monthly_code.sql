CREATE OR REPLACE FUNCTION st_regional.activate(p_kind text, p_email text, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=st_regional.require_user(); a st_regional.attempts; p text; expiry timestamptz; rid uuid; begin
 -- Serialize attempts and requests per user; return errors rather than raise so counters commit.
 insert into st_regional.attempts(owner) values(u) on conflict do nothing;
 select * into a from st_regional.attempts where owner=u for update;
 if a.window_at<=now()-interval '1 hour' then update st_regional.attempts set window_at=now(),count=0 where owner=u; a.count:=0; end if;
 if a.count>=5 then return jsonb_build_object('error','RATE_LIMIT'); end if;
 update st_regional.attempts set count=count+1 where owner=u;
 if p_email is null or length(p_email)>254 or btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then return jsonb_build_object('error','EMAIL_REQUIRED'); end if;
 if exists(select 1 from st_regional.requests where owner=u and status='pending') then return jsonb_build_object('error','ALREADY_PENDING'); end if;
 if p_kind='monthly' and p_code is not null and length(p_code) between 1 and 100 then
 select id into p from st_regional.plans where id='monthly' and code_hash=st_regional.digest_code(p_code);
 elsif p_kind='long' and p_code is not null and length(p_code)<=100 then
 select id into p from st_regional.plans where code_hash=st_regional.digest_code(p_code) and id<>'monthly';
 end if;
 if p is null then return jsonb_build_object('error','INVALID_CODE'); end if;
 begin
 insert into st_regional.provisional(owner,expires_at) select u,now()+make_interval(hours=>provisional_hours) from st_regional.settings on conflict do nothing;
 select expires_at into expiry from st_regional.provisional where owner=u;
 insert into st_regional.requests(owner,boosty_email,plan,method,status,expires_at) values(u,lower(btrim(p_email)),p,'boosty','pending',expiry) returning id into rid;
 exception when raise_exception then
 if SQLERRM='BOOSTY_EMAIL_USED' then return jsonb_build_object('error','BOOSTY_EMAIL_USED'); else raise; end if;
 end;
 insert into st_regional.audit(request_id,actor,action) values(rid,u,'submitted');
 insert into st_regional.notifications(request_id,kind,period_end) values(rid,'new_request',expiry);
 return jsonb_build_object('id',rid,'expires_at',expiry,'status',case when expiry>now() then 'pending' else 'expired' end);
end $function$
