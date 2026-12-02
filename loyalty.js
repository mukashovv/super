/* Rewards and balances always come from authenticated server results. */
const Stars=(()=>{
 const h=v=>esc(v??'');
 let current=null,owner=null,exchangeIntent=null,pending=0,timer=null,origin=null;
 let summaryRequest=null,summaryAt=0;
 const call=(name,args={})=>F.loyalty(name,args);
 function refreshSummary(){
  if(summaryRequest)return summaryRequest;
  const requestedOwner=F.userId;
  const request=call('profile').then(p=>{if(F.userId===requestedOwner){current=p;owner=requestedOwner;summaryAt=Date.now();}return p;}).finally(()=>{if(summaryRequest===request)summaryRequest=null;});
  summaryRequest=request;return request;
 }
 const labels={earned:'Начисление',reversal:'Отмена награды',exchange:'Обмен на дни',bonus_consumed:'Использовано бонусное время',bonus_started:'Начало бонусного доступа',bonus_ended:'Бонусное время закончилось',bonus_restored:'Возврат времени после подтверждения оплаты',daily_limit:'Дневной лимит достигнут',profile_viewed:'Просмотр профиля',access_changed:'Изменение доступа',admin_blocked:'Доступ приостановлен',admin_unblocked:'Доступ возобновлён',payment_refunded:'Возврат оплаты',payment_canceled:'Автопродление отменено'};
 const num=n=>new Intl.NumberFormat(siteLocale,{maximumFractionDigits:2}).format(n);
 const date=d=>d?new Date(d).toLocaleString(siteLocale,{timeZone:current?.display_zone||'Asia/Bishkek',dateStyle:'medium',timeStyle:'short'}):'Нет подтверждённого периода';
 function reset(){summaryRequest=null;summaryAt=0;current=null;owner=F.userId;exchangeIntent=null;pending=0;clearTimeout(timer);}
 function attach(){
  if(owner!==F.userId)reset();
  if(F.local)return;
  if(Date.now()-summaryAt>30000)refreshSummary().catch(()=>{});
 }
 async function summary(container){
  const requestedOwner=F.userId;
  const draw=p=>{
   container.innerHTML='<div class="account-stars-balance"><img src="./assets/star.svg" alt=""><strong>'+num(p.balance)+'</strong></div><div class="account-summary-row"><span>Бонусный запас</span><b>'+num(p.bonus_seconds/p.day_seconds)+' дн.</b></div><div class="account-summary-row"><span>Месячный рейтинг</span><b>'+(p.place?'№ '+p.place:'Не участвуете')+'</b></div>';
  };
  const cached=owner===requestedOwner&&current&&Number.isFinite(current.bonus_seconds);
  if(cached)draw(current);
  if(cached&&Date.now()-summaryAt<30000)return;
  try{const p=await refreshSummary();if(F.userId===requestedOwner&&container.isConnected)draw(p);}
  catch{if(!cached&&container.isConnected)container.textContent='Не удалось загрузить звёзды';}
 }
 async function open(){
  if(F.local)return;
  const requestedOwner=F.userId;
  try{const result=await call('profile');if(F.userId!==requestedOwner)return;current=result;owner=requestedOwner;show();updateCounter();}
  catch(e){modal('Мои звёзды','<p class="stars-error">'+h(error(e.message))+'</p><p>Финансовые записи и оплата продолжают работать независимо от этого раздела.</p>');}
 }
 function updateCounter(){const el=document.querySelector('.stars-trigger span');if(el&&current)el.textContent=num(current.balance);}
 function show(){
  const p=current,paused=p.admin_blocked||p.uncertain_access;
  const state=p.admin_blocked?'Доступ приостановлен администратором. Бонусный запас сохранён.':p.uncertain_access?'Ожидается подтверждение статуса оплаты. Бонусный запас сохранён и не расходуется.':p.bonus_active?'Сейчас используется бонусное время. Оно идёт непрерывно, даже когда вы не входите в приложение.':p.waiting?'Бонусный запас ждёт окончания действующего доступа.':'Бонусное время пока не используется.';
  modal('Мои звёзды','<section class="stars-profile"><div class="stars-hero"><img src="./assets/star.svg" alt="Золотая звезда"><div><strong>'+num(p.balance)+' ★</strong><p>Ваш доступный баланс</p></div></div>'+
   (p.debt?'<p class="stars-state">Корректировка: '+num(p.debt)+' ★. Будущие награды сначала погасят её. Уже предоставленные дни сохраняются.</p>':'')+
   '<dl class="stars-grid"><div><dt>Можно обменять сейчас</dt><dd>'+num(paused?0:p.exchange_days)+' дней</dd></div><div><dt>Бонусный запас</dt><dd>'+num(p.bonus_seconds/p.day_seconds)+' дней · '+num(p.bonus_seconds/3600)+' ч</dd></div><div><dt>Подтверждённый оплаченный период до</dt><dd>'+h(date(p.paid_until))+'</dd></div><div><dt>Остаток лимита обмена</dt><dd>'+num(p.quota_days)+' дней</dd></div></dl><p class="stars-state">'+h(state)+'</p>'+
   '<form data-form="stars-exchange" class="stars-exchange"><strong>'+p.package_stars+' ★ = '+p.package_days+' дня доступа</strong><label>Количество пакетов <input name="packages" type="number" min="1" max="'+Math.floor(p.exchange_days/p.package_days)+'" value="1" step="1" required '+(p.exchange_days<p.package_days||paused?'disabled':'')+'></label><button class="primary" '+(p.exchange_days<p.package_days||paused?'disabled':'')+'>Обменять звёзды</button><p class="stars-note">Бонусы действуют только в SuperTable. Они не отменяют автоплатежи Boosty или Patreon. При непрерывном продлении запас будет ждать.</p></form>'+
   '<details><summary>Месячный рейтинг · '+(p.place?'место '+p.place+' из '+p.participants:'вы не участвуете')+'</summary><p class="stars-note">Месяц: '+h(p.month)+'. Границы рейтинга: '+h(p.ranking_zone)+'. Равные очки — одинаковое место.</p><table><thead><tr><th>Место</th><th>Псевдоним</th><th>Очки</th></tr></thead><tbody>'+p.ranking.map(r=>'<tr><td>'+r.place+'</td><td>'+h(r.nickname)+'</td><td>'+r.points+'</td></tr>').join('')+'</tbody></table>'+(!p.participants?'<p>Пока нет участников.</p>':'')+
   '<form data-form="stars-preferences">'+field('Псевдоним','<input name="nickname" maxlength="40" value="'+h(p.nickname)+'" placeholder="Без почты и личных данных">')+'<label class="tick"><input type="checkbox" name="public" '+(p.public_rating?'checked':'')+'> Участвовать публично</label>'+field('Часовой пояс отображения','<input name="zone" required value="'+h(p.display_zone)+'" list="stars-zones"><datalist id="stars-zones"><option>Asia/Bishkek</option><option>Europe/Moscow</option><option>UTC</option></datalist>')+'<p class="stars-note">День наград закреплён в '+h(p.reward_zone)+', чтобы смена часового пояса не давала повторные начисления.</p><button class="secondary">Сохранить</button></form></details>'+
   '<details><summary>История</summary><ul class="stars-history">'+p.history.map(e=>'<li><span>'+h(labels[e.kind]||e.kind)+'<br><small>'+h(date(e.at))+'</small></span><b>'+(e.stars?(e.stars>0?'+':'')+e.stars+' ★':e.seconds?num(e.seconds/3600)+' ч':'')+'</b></li>').join('')+'</ul><p class="stars-note">Последние 50 событий.</p></details>'+
   '<details><summary>Как это работает</summary><p>Первый доход за день: +5 ★, второй и третий: по +1 ★. Первый расход: +2 ★, второй и третий: по +1 ★. Всего до 11 ★ за день. Сумма операции не влияет на награду.</p><p>Повторы, редактирование, импорт и переводы между своими счетами не награждаются. Удаление отменяет награду и очки рейтинга, но не освобождает дневной слот.</p><p>Подтверждённая оплата открывает лимит: 1 месяц — 5 дней, 12 — 60, 24 — 120, 36 — 180. Сама оплата не выдаёт бонусы. Остатки баланса и лимита сохраняются. Обмен не уменьшает рейтинг.</p><p>Один день — ровно 24 часа. Оплаченный доступ и бонусное время не расходуются одновременно. Возврат оплаты уменьшает лимит будущих обменов.</p><p>Награда за завершение разделов пока выключена: в приложении нет подтверждения полноты месяца.</p></details></section>');
 }
 async function submit(form){
  const f=new FormData(form);
  if(form.dataset.form==='stars-preferences'){current=await call('preferences',{p_nickname:f.get('nickname'),p_public:f.has('public'),p_zone:f.get('zone')});show();return;}
  if(form.dataset.form==='stars-exchange'){
   const n=Number(f.get('packages'));if(!Number.isInteger(n)||n<1||n*current.package_days>current.exchange_days)return;
   exchangeIntent={key:crypto.randomUUID(),packages:n};
   modal('Подтвердить обмен','<section class="stars-profile"><h3>Обменять '+n*current.package_stars+' ★ на '+n*current.package_days+' дней доступа?</h3><p>Дни сохранятся в аккаунте и будут использованы после окончания оплаченного доступа. Обмен не отменяет автоплатежи Boosty или Patreon.</p><div class="form-actions">'+button('stars-confirm','Подтвердить обмен','primary')+button('stars-profile','Отмена','secondary')+'</div><p role="status" id="stars-result"></p></section>');return;
  }
  if(form.dataset.form==='stars-payment'){
   await call('confirm_payment',{p:{request_id:f.get('request_id'),payment_id:f.get('payment_id'),evidence:f.get('evidence'),starts_at:new Date(f.get('starts_at')+'Z').toISOString(),ends_at:new Date(f.get('ends_at')+'Z').toISOString()}});
   notice('Подтверждённый платёж учтён в лимите обмена.');return;
  }
  if(form.dataset.form==='stars-payment-status'){
   await call('payment_status',{p_id:f.get('payment_id'),p_status:f.get('status'),p_reason:f.get('reason')});notice('Статус платежа обновлён.');return;
  }
  if(form.dataset.form==='stars-confirm-end'){
   await call('confirm_end',{p_request:f.get('request_id'),p_end:new Date(f.get('end')+'Z').toISOString(),p_evidence:f.get('evidence')});
   notice('Окончание оплаченного периода подтверждено.');return;
  }
  if(form.dataset.form==='stars-block'){
   await call('block_access',{p_owner:f.get('owner'),p_blocked:f.get('blocked')==='true',p_reason:f.get('reason')});notice('Состояние доступа обновлено.');return;
  }
 }
 async function action(el){
  if(el.dataset.action==='stars-profile'){exchangeIntent=null;return open();}
  if(el.dataset.action==='stars-confirm'&&exchangeIntent){
   el.disabled=true;
   try{current=await call('exchange',{p_key:exchangeIntent.key,p_packages:exchangeIntent.packages});exchangeIntent=null;book=await F.load();render();show();notice('Звёзды обменены. Бонусные дни сохранены.');}
   catch(e){const status=document.querySelector('#stars-result');if(status)status.textContent=error(e.message);el.disabled=false;}
  }
 }
 function reward(result,rect){
  if(!result)return;
  if(!current)current={balance:result.balance};else current.balance=result.balance;
  updateCounter();
  if(!result.awarded){notice('Записано');return;}
  pending+=result.awarded;origin=rect||origin;clearTimeout(timer);
  timer=setTimeout(()=>{
   const n=pending;pending=0;notice('+'+n+' ★');
   if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   const target=document.querySelector('.email-menu .account-label')?.getBoundingClientRect();if(!target)return;
   const start=origin||target,fly=document.createElement('span');fly.className='stars-fly';fly.textContent='+'+n+' ★';fly.setAttribute('aria-hidden','true');
   fly.style.left=Math.min(innerWidth-90,Math.max(8,start.left))+'px';fly.style.top=Math.min(innerHeight-50,Math.max(8,start.top))+'px';document.body.append(fly);
   const bounds=fly.getBoundingClientRect();fly.animate([{transform:'translate(0,0)',opacity:1},{transform:`translate(${target.left-bounds.left}px,${target.top-bounds.top}px) scale(.4)`,opacity:0}],{duration:550,easing:'ease-in-out'}).finished.finally(()=>fly.remove());
  },180);
 }
 async function admin(r){
  let payments;
  try{payments=await call('admin_payments',{p_request:r.id});}catch{return '<p class="stars-note">Учёт звёзд недоступен. Действующее управление оплатой доступно выше.</p>';}
  return '<section class="stars-admin"><h3>Подтверждённые оплаты · Мои звёзды</h3><p class="stars-note">Отдельный учёт доказательств оплаты. Не выдаёт оплаченный доступ и не меняет тариф. Укажите фактический период, а не дату заявки. Даты ниже в UTC.</p>'+formWrap('stars-payment','<input type="hidden" name="request_id" value="'+h(r.id)+'">'+field('Уникальный номер платежа','<input name="payment_id" required maxlength="180">')+field('Начало оплаченного периода (UTC)','<input name="starts_at" type="datetime-local" required>')+field('Окончание оплаченного периода (UTC)','<input name="ends_at" type="datetime-local" required>')+field('Источник подтверждения','<input name="evidence" required minlength="5" maxlength="2000" placeholder="Проверенная квитанция или ID транзакции">'),'Подтвердить для лимита')+
   payments.map(p=>'<p>'+h(p.payment_id)+' · '+h(p.status)+' · '+p.quota_days+' дней лимита</p>'+formWrap('stars-payment-status','<input name="payment_id" type="hidden" value="'+h(p.id)+'">'+field('Изменить статус','<select name="status"><option value="refunded">Возврат денег: убрать лимит</option><option value="canceled">Отменено продление: оплаченный период сохранён</option></select>')+field('Основание','<input name="reason" required minlength="5" maxlength="2000">'),'Записать статус')).join('')+
   formWrap('stars-block','<input name="owner" type="hidden" value="'+h(r.owner)+'">'+field('Административная блокировка','<select name="blocked"><option value="true">Приостановить доступ и расходование бонусов</option><option value="false">Снять административную блокировку</option></select>')+field('Причина','<input name="reason" required minlength="5" maxlength="2000">'),'Подтвердить изменение')+
   '<details><summary>Подтвердить фактическое окончание оплаты</summary><p>Только после проверки платёжного источника. Это завершит текущий оплаченный доступ по этой заявке и разрешит использование бонусного запаса. Административная блокировка останется в силе.</p>'+formWrap('stars-confirm-end','<input name="request_id" type="hidden" value="'+h(r.id)+'">'+field('Подтверждённое окончание (UTC)','<input name="end" type="datetime-local" required>')+field('Источник подтверждения','<input name="evidence" required minlength="5" maxlength="2000">'),'Подтвердить окончание')+'</details></section>';
 }
 function error(message){const map={INSUFFICIENT_STARS:'Недостаточно звёзд. Обновите профиль.',INSUFFICIENT_QUOTA:'Недостаточно подтверждённого лимита обмена.',ACCESS_ON_HOLD:'Доступ приостановлен. Бонусный запас сохранён.',OVERLAPPING_PAYMENT:'Этот оплаченный период уже учтён.',PAYMENT_TERM_MISMATCH:'Период не соответствует подтверждённому сроку тарифа.',PAYMENT_PERIOD_REVIEW_REQUIRED:'Период требует проверки: исторические оплаты автоматически не учитываются.',CONFIRMED_ACCESS_REQUIRED:'Сначала подтвердите оплату в действующей админке.',BAD_PROFILE:'Проверьте псевдоним и часовой пояс.'};return Object.entries(map).find(([k])=>message.includes(k))?.[1]||'Не удалось загрузить или сохранить данные звёзд. Проверьте соединение и готовность серверной миграции.';}
 return {attach,summary,open,action,submit,reward,admin,error};
})();
