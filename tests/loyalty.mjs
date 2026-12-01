import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
process.on('uncaughtException',e=>{console.error(e.message,e.where||'',e.internalQuery||'');process.exit(1);});
const db=new PGlite();
await db.exec(`create role anon; create role authenticated; create schema auth; create schema extensions; create schema vault;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,created_at timestamptz default now());
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table vault.decrypted_secrets(name text,decrypted_secret text);
insert into vault.decrypted_secrets values('st_regional_hmac','isolated-test-secret');
create function extensions.hmac(text,text,text) returns bytea language sql as $$select decode(md5($1||$2)||md5($2||$1),'hex')$$;
grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
const read=p=>fs.readFile(new URL('../'+p,import.meta.url),'utf8');
await db.exec(await read('setup.sql'));
await db.exec(await read('tests/fixtures/regional-baseline.sql'));
for(const file of (await fs.readdir(new URL('../supabase/migrations/',import.meta.url))).filter(x=>!x.includes('my_stars')).sort()) await db.exec(await read('supabase/migrations/'+file));
const manager='00000000-0000-0000-0000-000000000001';
const user='00000000-0000-0000-0000-000000000002';
const other='00000000-0000-0000-0000-000000000003';
for(const [i,u] of [manager,user,other].entries()){
 await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[u,`test${i}@example.test`]);
 await db.query("insert into st_private.accounts(owner,trial,paid,paid_until) values($1,'2026-12',true,now()+interval '1 year')",[u]);
}
await db.query('insert into st_private.manager(owner) values($1)',[manager]);
await db.query(`insert into st_private.records(owner,kind,key,rev,data) values($1,'months','2026-11',1,'{"entries":[{"id":"historical","day":1,"income":1,"expense":0}],"goals":[]}')`,[user]);
await db.exec(await read('backend/loyalty.sql'));
let checks=0;
function check(actual,expected,label){assert.deepEqual(actual,expected,label);checks++;console.log('PASS',label);}
async function as(u,sql,args=[]){
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u||'']);
 await db.exec('set role '+(u?'authenticated':'anon'));
 try{return (await db.query(sql,args)).rows[0]?.v;} finally{await db.exec('reset role');}
}
async function error(u,sql,args,expected){await assert.rejects(as(u,sql,args),e=>e.message.includes(expected));checks++;console.log('PASS rejects',expected);}
const profile=u=>as(u,'select public.st_loyalty_profile() v');
let rev=0, entries=[];
async function save(next=entries,key='2026-12',revision=rev){const r=await as(user,'select public.st_save($1,$2,$3,$4) v',['months',key,revision,{entries:next,goals:[]}]);if(key==='2026-12'){rev=r.rev;entries=structuredClone(next);}return r;}
const entry=(id,income=1,expense=0)=>({id,day:1,income,expense,source:id});
check((await profile(user)).balance,0,'historical operations earn nothing');
for(const [i,points] of [5,1,1,0].entries())check((await save([...entries,entry('income'+i)])).loyalty.awarded,points,'income step '+i);
for(const [i,points] of [2,1,1,0].entries())check((await save([...entries,entry('expense'+i,0,1)])).loyalty.awarded,points,'expense step '+i);
check((await profile(user)).balance,11,'independent counters maximum 11');
await error(user,'select public.st_save($1,$2,$3,$4) v',['months','2026-12',rev-1,{entries,goals:[]}],'STALE_VERSION');
check((await save(entries.map(e=>({...e,income:100})))).loyalty.awarded,0,'edits do not earn');
await save(entries.filter(e=>e.id!=='income0'));
check((await profile(user)).balance,6,'delete reverses original points');
check((await save([...entries,entry('income0')])).loyalty.awarded,0,'restored ID cannot earn');
check((await save([...entries,entry('replacement')])).loyalty.awarded,0,'deletion does not release slot');
await as(user,'select public.st_loyalty_preferences($1,$2,$3) v',['Tester',true,'Pacific/Honolulu']);
check((await profile(user)).reward_zone,'Asia/Bishkek','timezone change cannot reset reward day');
const day=(await db.query('select day from st_loyalty.daily where owner=$1',[user])).rows[0].day;
await db.query("update st_loyalty.daily set day=day-1 where owner=$1",[user]);
check((await save([...entries,entry('new-day',1,1)])).loyalty.awarded,7,'new server day independent counters');
check((await save([...entries,entry('bulk1'),entry('bulk2')])).loyalty.awarded,0,'bulk import excluded');
check((await save([...entries,{...entry('transfer'),transferId:'own'}])).loyalty.awarded,0,'own transfer excluded');
check((await save([...entries,{...entry('new-day',1,1),id:'duplicate'}])).loyalty.awarded,0,'duplicate content excluded');
await error(other,'select * from st_loyalty.wallets',[],'permission denied');
await error(null,'select public.st_loyalty_profile() v',[],'permission denied');
await error(other,'select public.st_loyalty_confirm_payment($1) v',[{}],'FORBIDDEN');
await error(other,'select public.st_loyalty_block_access($1,true,$2) v',[user,'test block'],'FORBIDDEN');
await error(user,'select st_loyalty.st_save_before_loyalty($1,$2,$3,$4) v',['months','2026-12',rev,{entries,goals:[]}],'permission denied');
// Trusted fixture funding accelerates 100+ days of earning without faking RPC results.
await db.query('update st_loyalty.wallets set balance=500 where owner=$1',[user]);
await db.exec("update st_loyalty.config set launched_at=now()-interval '40 days'");
const start=new Date(Date.now()-86400000).toISOString();
const endDate=new Date(start);endDate.setUTCMonth(endDate.getUTCMonth()+1);const end=endDate.toISOString();
const rid=(await db.query("insert into st_regional.requests(owner,plan,method,status,confirmed_at,expires_at) values($1,'monthly','boosty','active',now(),now()+interval '2 years') returning id",[user])).rows[0].id;
const payment={request_id:rid,payment_id:'verified-001',evidence:'Receipt verified by administrator',starts_at:start,ends_at:end};
const confirm=p=>as(manager,'select public.st_loyalty_confirm_payment($1) v',[p]);
const pay=await confirm(payment);
check(pay.quota_days,5,'confirmed month quota is 5');
check((await confirm(payment)).replayed,true,'payment idempotency');
await error(manager,'select public.st_loyalty_confirm_payment($1) v',[{...payment,payment_id:'duplicate-period'}],'OVERLAPPING_PAYMENT');
const exchangeKey='10000000-0000-0000-0000-000000000001';
const exchange=(key=exchangeKey,n=1)=>as(user,'select public.st_loyalty_exchange($1,$2) v',[key,n]);
check((await exchange()).bonus_seconds,259200,'100 stars gives exactly 72 hours');
check((await exchange()).balance,400,'exchange retry does not spend twice');
check((await profile(user)).quota_days,2,'unused 2 day quota retained');
await error(user,'select public.st_loyalty_exchange($1,$2) v',['10000000-0000-0000-0000-000000000002',1],'INSUFFICIENT_QUOTA');
check((await profile(user)).place,1,'real opted-in ranking');
check((await profile(other)).place,null,'nonparticipant has no fake rank');
check((await profile(user)).ranking[0].points,13,'exchange does not reduce activity');
check(Object.keys((await profile(user)).ranking[0]).sort(),['nickname','place','points'],'ranking discloses no identity or finance');
await db.query('update st_loyalty.wallets set balance=0 where owner=$1',[user]);
await save(entries.filter(e=>e.id!=='new-day'));
check((await profile(user)).debt,7,'spent reward creates debt');
check((await profile(user)).bonus_seconds,259200,'reversal does not revoke access');
await as(manager,'select public.st_loyalty_payment_status($1,$2,$3) v',[pay.id,'refunded','Refund receipt verified']);
check((await profile(user)).quota_debt,3,'refund reduces future quota without revoking days');
// Advance the stored checkpoint to represent elapsed time; clock calculations run in SQL.
await db.query("update st_private.accounts set paid=false,paid_until=now()-interval '1 day' where owner=$1",[user]);
await db.query("update st_regional.requests set expires_at=now()-interval '1 hour' where id=$1",[rid]);
await db.query("insert into st_private.trials(owner,expires_at) values($1,now()-interval '1 day') on conflict(owner) do update set expires_at=excluded.expires_at",[user]);
await db.query("update st_loyalty.wallets set checked_at=now()-interval '1 hour',pause_until=now()-interval '1 hour' where owner=$1",[user]);
let p=await profile(user);check(Math.round(p.bonus_seconds),255600,'paid expiry starts continuous bonus consumption');check(p.bonus_active,true,'bonus active after confirmed expiry');
await db.query("update st_regional.requests set expires_at=now()+interval '1 month' where id=$1",[rid]);
await db.query("update st_loyalty.wallets set checked_at=now()-interval '1 hour' where owner=$1",[user]);
p=await profile(user);check(Math.round(p.bonus_seconds),255600,'new payment pauses bonus');check(p.waiting,true,'reserve waits during paid access');
await as(manager,'select public.st_loyalty_block_access($1,true,$2) v',[user,'Administrative security block']);
await db.query("update st_loyalty.wallets set checked_at=now()-interval '1 day',pause_until=now()-interval '1 day' where owner=$1",[user]);
p=await profile(user);check(Math.round(p.bonus_seconds),255600,'administrative block does not consume reserve');
check((await as(user,"select public.st_book('2026-12') v")).paid,false,'administrative block cannot grant paid or bonus access');
await as(manager,'select public.st_loyalty_block_access($1,false,$2) v',[user,'Administrative block resolved']);
await db.query("update st_regional.requests set method='patreon',status='revoked' where id=$1",[rid]);
await db.query("update st_loyalty.wallets set checked_at=now()-interval '1 day',pause_until=now()-interval '1 day' where owner=$1",[user]);
p=await profile(user);check(p.uncertain_access,true,'Patreon freeze is not confirmed paid end');check(Math.round(p.bonus_seconds),255600,'uncertain Patreon does not consume bonus');check(p.bonus_active,false,'uncertain Patreon does not activate bonus');
check((await as(user,"select public.st_book('2026-12') v")).paid,false,'uncertain Patreon grants no bonus access');
await db.query("update st_regional.requests set created_at=now()-interval '2 days' where id=$1",[rid]);
await as(manager,'select public.st_loyalty_confirm_end($1,$2,$3) v',[rid,new Date(Date.now()-3600000).toISOString(),'Patreon paid period ended: verified externally']);
p=await profile(user);check(p.uncertain_access,false,'verified Patreon end resolves uncertainty');check(p.bonus_active,true,'verified Patreon end starts bonus');
await db.query("update st_loyalty.wallets set checked_at=now()-interval '1 hour' where owner=$1",[user]);
p=await profile(user);check(Math.round(p.bonus_seconds),252000,'resolved Patreon consumes only time after resolution');
await db.query("update st_regional.requests set expires_at='infinity' where id=$1",[rid]);
await db.query("update st_loyalty.wallets set checked_at=now()-interval '2 days' where owner=$1",[user]);
p=await profile(user);check(Math.round(p.bonus_seconds),252000,'Patreon renewal preserves remaining bonus');
await db.query("update st_regional.requests set expires_at=now()-interval '1 hour' where id=$1",[rid]);
p=await profile(user);check(p.uncertain_access,true,'unverified finite Patreon end also holds reserve');
await as(manager,'select public.st_loyalty_block_access($1,true,$2) v',[user,'Block while paid period ends']);
await as(manager,'select public.st_loyalty_confirm_end($1,$2,$3) v',[rid,new Date(Date.now()-3600000).toISOString(),'Confirmed actual Patreon expiration']);
check((await profile(user)).bonus_active,false,'verified expiry cannot bypass administrative block');
await as(manager,'select public.st_loyalty_block_access($1,false,$2) v',[user,'Block removed after review']);
await db.query("update st_loyalty.wallets set checked_at=now()-interval '10 days',pause_until=now()-interval '10 days' where owner=$1",[user]);
check(Math.round((await profile(user)).bonus_seconds),0,'bonus exhaustion clamps to zero');
check((await as(user,"select public.st_book('2026-12') v")).paid,false,'exhaustion returns to existing access gate');
// Each term uses a fresh authenticated account and the unchanged catalog.
for(const [i,plan,months,quota] of [[4,'monthly',1,5],[5,'year1',12,60],[6,'year2',24,120],[7,'year3',36,180]]){
 const u=`00000000-0000-0000-0000-${String(i).padStart(12,'0')}`;
 await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[u,`term${i}@example.test`]);
 const id=(await db.query("insert into st_regional.requests(owner,plan,method,status,confirmed_at,expires_at) values($1,$2,'boosty','active',now(),now()+interval '4 years') returning id",[u,plan])).rows[0].id;
 const termEnd=new Date(start);termEnd.setUTCMonth(termEnd.getUTCMonth()+months);
 const paymentTerm={...payment,request_id:id,payment_id:'term-'+plan,ends_at:termEnd.toISOString()};
 const q=await confirm(paymentTerm);check(q.quota_days,quota,`${months} paid months open exactly ${quota} days`);
 await confirm(paymentTerm);check((await profile(u)).quota_days,quota,'repeat confirmation cannot stack '+plan);
 await as(manager,'select public.st_loyalty_payment_status($1,$2,$3) v',[q.id,'canceled','External auto-renewal canceled']);
 check((await profile(u)).quota_days,quota,'canceling renewal preserves paid term '+plan);
 await as(manager,'select public.st_loyalty_payment_status($1,$2,$3) v',[q.id,'refunded','Refund confirmed by provider']);
 check((await profile(u)).quota_days,0,'refund removes quota '+plan);
}
// Concurrent submissions are queued by PGlite; a separate multi-session PG run is still needed.
await db.query('update st_loyalty.wallets set balance=1000 where owner=$1',[other]);
await db.query('insert into st_loyalty.wallets(owner,balance) values($1,1000) on conflict(owner) do update set balance=1000',[other]);
const rr=(await db.query("insert into st_regional.requests(owner,plan,method,status,confirmed_at,expires_at) values($1,'year1','whatsapp','active',now(),now()+interval '2 years') returning id",[other])).rows[0].id;
const yr=new Date(start);yr.setUTCFullYear(yr.getUTCFullYear()+1);
await confirm({...payment,request_id:rr,payment_id:'local-annual',ends_at:yr.toISOString()});
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[other]);await db.exec('set role authenticated');
const burst=await Promise.all(Array.from({length:8},()=>db.query("select public.st_loyalty_exchange('20000000-0000-0000-0000-000000000001',1) v")));
await db.exec('reset role');
check(burst.every(r=>r.rows[0].v.balance===900),true,'eight simultaneous retries spend once');
check((await profile(other)).quota_days,57,'channel-independent cumulative quota');
check((await profile(other)).bonus_seconds,259200,'payment sync preserves granted seconds');
const sourceBefore=(await db.query('select price from st_regional.plans order by months')).rows;
check(sourceBefore.map(p=>p.price),[320,1999,3999,5997],'existing prices unchanged');
check((await db.query('select sections_enabled from st_loyalty.config')).rows[0].sections_enabled,false,'no invented completion reward');
// Boundary computations use explicit zones, not browser date or database session timezone.
check((await db.query("select ('2026-12-01 00:00:00+06'::timestamptz at time zone 'Asia/Bishkek')::date::text d")).rows[0].d,'2026-12-01','reward midnight boundary');
check((await db.query("select date_trunc('month','2026-12-01 00:00:00+06'::timestamptz at time zone 'UTC')::date::text d")).rows[0].d,'2026-11-01','rating uses common UTC month boundary');
await db.query("update st_loyalty.events set rating_month='2026-11-01' where owner=$1 and activity<>0",[user]);
check((await profile(user)).balance,0,'month rollover does not reset debt or balance');
check((await profile(user)).debt,7,'month rollover preserves correction debt');
check((await profile(other)).bonus_seconds,259200,'month rollover preserves bonus reserve');
// RLS and public execute grants are checked from catalogs in the real test database.
check((await db.query("select count(*)::int n from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='st_loyalty' and c.relkind='r' and not c.relrowsecurity")).rows[0].n,0,'RLS enabled on every loyalty table');
await error(other,'select public.st_loyalty_confirm_end($1,now(),$2) v',[rid,'Forged provider ending'],'FORBIDDEN');
console.log(`\n${checks} checks passed (isolated PGlite, no external payments).`);
await db.close();
