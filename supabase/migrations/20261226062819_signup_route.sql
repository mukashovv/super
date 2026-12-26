-- Route the public email step. No addresses or raw IPs are stored in the counter table.
create table st_private.signup_limits (
  bucket timestamptz not null,
  source text not null,
  hits integer not null,
  primary key (bucket,source)
);
alter table st_private.signup_limits enable row level security;
revoke all on st_private.signup_limits from public,anon,authenticated;

create function public.st_signup_route(p_email text)
returns text language plpgsql volatile security definer set search_path=''
as $$
declare
  email_key text:=lower(btrim(p_email));
  headers jsonb:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
  ip inet;
  slot timestamptz:=date_trunc('hour',now())+floor(extract(minute from now())/5)*interval '5 minutes';
  n integer;
begin
  if email_key is null or length(email_key) not between 3 and 254 or email_key !~ '^[^@[:space:]]+@[^@[:space:]]+$' then
    return 'manual';
  end if;
  begin
    ip:=btrim(coalesce(nullif(headers->>'cf-connecting-ip',''),nullif(headers->>'x-real-ip',''),
        split_part(headers->>'x-forwarded-for',',',1)))::inet;
  exception when invalid_text_representation then ip:=null;
  end;
  -- A separate ceiling also bounds requests with rotating or missing addresses.
  insert into st_private.signup_limits as l values(slot,'all',1)
    on conflict(bucket,source) do update set hits=l.hits+1 where l.hits<300 returning hits into n;
  if not found then return 'manual'; end if;
  if n=1 then delete from st_private.signup_limits where bucket<slot-interval '5 minutes'; end if;
  insert into st_private.signup_limits as l values(slot,coalesce(md5(extract(epoch from slot)::text||host(ip)),'shared'),1)
    on conflict(bucket,source) do update set hits=l.hits+1 where l.hits<12 returning hits into n;
  if not found then return 'manual'; end if;
  if exists(select from auth.users u where lower(u.email)=email_key and u.deleted_at is null) then
    return 'login';
  end if;
  return 'register';
end
$$;
revoke all on function public.st_signup_route(text) from public;
grant execute on function public.st_signup_route(text) to anon,authenticated;
