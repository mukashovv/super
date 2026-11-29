CREATE OR REPLACE FUNCTION st_regional.admin_change(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=st_regional.require_manager(); r st_regional.requests; action text:=p->>'action'; who uuid; until_at timestamptz; paid_at timestamptz; begin
 if action is null or action not in ('confirm','reject','revoke','extend','set_expiry','manual','resume') then raise exception 'BAD_INPUT'; end if;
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
 if action='resume' and (r.method<>'patreon' or r.status<>'revoked' or r.confirmed_at is null) then raise exception 'BAD_STATE'; end if;
 if r.method='patreon' and action in ('extend','set_expiry') then raise exception 'BAD_STATE'; end if;
 if r.method='patreon' and action in ('confirm','resume') then
 update st_regional.requests set status='active',confirmed_at=coalesce(confirmed_at,now()),expires_at='infinity' where id=r.id;
 elsif action in ('confirm','manual','extend') then
 until_at:=(p->>'expires_at')::timestamptz; paid_at:=(p->>'paid_at')::timestamptz;
 if until_at is null or until_at<=now() or until_at>now()+interval '4 years' or paid_at is null or paid_at>now() or until_at<=paid_at then raise exception 'BAD_INPUT'; end if;
 if action='extend' and until_at<=r.expires_at then raise exception 'BAD_INPUT'; end if;
 update st_regional.requests set status='active',confirmed_at=coalesce(confirmed_at,now()),last_payment_at=paid_at,expires_at=until_at where id=r.id;
 elsif action='set_expiry' then
 until_at:=(p->>'expires_at')::timestamptz;
 if until_at is null or until_at>now()+interval '4 years' or length(coalesce(p->>'comment',''))<3 then raise exception 'BAD_INPUT'; end if;
 update st_regional.requests set expires_at=until_at where id=r.id;
 else update st_regional.requests set status=case when action='reject' then 'rejected' else 'revoked' end where id=r.id;
 end if;
 update st_regional.requests set comment=coalesce(p->>'comment',''),revision=revision+1 where id=r.id;
 insert into st_regional.audit(request_id,actor,action,details) values(r.id,actor,action,jsonb_build_object('before',to_jsonb(r),'after',(select to_jsonb(x) from st_regional.requests x where id=r.id)));
 return jsonb_build_object('ok',true);
end $function$
; 
CREATE OR REPLACE FUNCTION st_regional.admin_list(p_search text, p_filter text, p_offset integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=st_regional.require_manager(); begin
 if p_offset is null or p_offset<0 or length(p_search)>254 then raise exception 'BAD_INPUT'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (
 select r.*,a.email as account_email,case when r.status in ('pending','active') and r.expires_at<=now() then 'expired' else r.status end as effective_status
 from st_regional.requests r join auth.users a on a.id=r.owner
 where (coalesce(p_search,'')='' or a.email ilike '%'||p_search||'%' or r.boosty_email ilike '%'||p_search||'%' or r.purchase_id ilike '%'||p_search||'%')
 and (p_filter='all' or (p_filter='patreon' and r.method='patreon' and r.status='active') or p_filter=r.status or (p_filter='review' and r.plan='monthly' and r.status='active' and r.expires_at<=now()+interval '3 days') or (p_filter='due' and r.status='active' and r.expires_at<=now()+interval '3 days') or (p_filter='expired' and r.status in ('pending','active') and r.expires_at<=now()))
 order by r.created_at desc,r.id limit 51 offset p_offset) x);
end $function$
;
update st_regional.requests set expires_at='infinity',revision=revision+1 where method='patreon' and status='active' and expires_at>now() and expires_at<'infinity';
update st_regional.requests set status='revoked',revision=revision+1 where method='patreon' and status='active' and expires_at<=now();
