-- Stories are text only. No direct client access to drafts or viewer IDs.
create table st_private.stories (
 id uuid primary key default gen_random_uuid(),
 locale text not null check(locale in ('*','ru','en','ky','kk','es','de','pt-BR','fr','tr','id','ja')),
 theme text not null check(theme in ('graphite','lime','paper')),
 kicker text not null default '' check(char_length(kicker)<=26),
 headline text not null check(char_length(btrim(headline)) between 1 and 60),
 copy text not null default '' check(char_length(copy)<=150),
 caption text not null default '' check(char_length(caption)<=28),
 href text not null default '' check((href='' and caption='') or
   (href ~ '^https://[a-zA-Z0-9.-]+(/[^[:space:]]*)?$' and char_length(href)<=500 and btrim(caption)<>'')),
 starts_at timestamptz,
 withdrawn boolean not null default false,
 updated_at timestamptz not null default now()
);
create index stories_live on st_private.stories(starts_at) where not withdrawn;
create table st_private.story_views (
 story uuid references st_private.stories on delete cascade,
 viewer uuid references auth.users on delete cascade,
 primary key (story,viewer)
);
alter table st_private.stories enable row level security;
alter table st_private.story_views enable row level security;
revoke all on st_private.stories, st_private.story_views from public, anon, authenticated;

create function public.st_stories(op text, payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 actor uuid := auth.uid();
 sid uuid := (payload->>'id')::uuid;
 result jsonb;
 start_time timestamptz;
begin
 if actor is null then raise exception 'FORBIDDEN'; end if;
 if op='feed' then
   select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object('seen',v.viewer is not null,
     'expires',s.starts_at+interval '24 hours') order by s.starts_at,s.id),'[]'::jsonb)
   into result from st_private.stories s
   left join st_private.story_views v on v.story=s.id and v.viewer=actor
   where not s.withdrawn and s.starts_at<=now() and s.starts_at>now()-interval '24 hours'
   and s.locale in ('*',payload->>'locale');
   return jsonb_build_object('items',result,'clock',now());
 elsif op='seen' then
   insert into st_private.story_views(story,viewer)
   select id,actor from st_private.stories where id=sid and not withdrawn
   and starts_at<=now() and starts_at>now()-interval '24 hours'
   and locale in ('*',payload->>'locale') on conflict do nothing;
   return 'true'::jsonb;
 end if;
 if st_private.is_manager() is not true then raise exception 'FORBIDDEN'; end if;
 if op='list' then
   select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object(
     'views',(select count(*) from st_private.story_views where story=s.id),
     'state',case when withdrawn then 'removed' when starts_at is null then 'draft'
       when starts_at>now() then 'scheduled' when starts_at<=now()-interval '24 hours' then 'expired'
       else 'live' end) order by updated_at desc),'[]'::jsonb)
   into result from st_private.stories s;
   return result;
 elsif op='withdraw' then
   update st_private.stories set withdrawn=true,updated_at=now() where id=sid;
 elsif op in ('draft','publish','schedule') then
   if op='publish' then start_time:=now();
   elsif op='schedule' then
     start_time:=(payload->>'start')::timestamptz;
     if start_time is null or not isfinite(start_time) or start_time<=now() then raise exception 'INVALID_TIME'; end if;
   end if;
   if sid is not null then
     perform 1 from st_private.stories where id=sid and not withdrawn and
       (starts_at is null or starts_at>now()) and updated_at=(payload->>'updated_at')::timestamptz for update;
     if not found then raise exception 'STALE'; end if;
   end if;
   insert into st_private.stories(id,locale,theme,kicker,headline,copy,caption,href,starts_at)
   values(coalesce(sid,gen_random_uuid()),payload->>'locale',payload->>'theme',payload->>'kicker',
     payload->>'headline',payload->>'copy',payload->>'caption',payload->>'href',start_time)
   on conflict(id) do update set locale=excluded.locale,theme=excluded.theme,kicker=excluded.kicker,
     headline=excluded.headline,copy=excluded.copy,caption=excluded.caption,href=excluded.href,
     starts_at=excluded.starts_at,updated_at=now();
 else raise exception 'UNKNOWN_ACTION';
 end if;
 return 'true'::jsonb;
end
$$;
revoke all on function public.st_stories(text,jsonb) from public,anon;
grant execute on function public.st_stories(text,jsonb) to authenticated;

insert into st_private.stories(locale,theme,kicker,headline,copy) values
('ru','graphite','Обновление','Истории в таблице','Появилось цветное кольцо? Нажмите на логотип, чтобы посмотреть, что нового.'),
('ru','lime','','11 языков','Выберите свой язык прямо на главной странице.'),
('ru','paper','','Деньги любят счёт.','А вы помните, на что потратили деньги вчера?');
