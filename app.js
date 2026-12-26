"use strict";
const F=Finance, config=window.SUPER_TABLE_CONFIG;
const $=selector=>document.querySelector(selector);
const main=$("#main"), accountBox=$("#account"), dialog=$("#editor"), body=$("#dialog-body");
dialog.addEventListener("close",Guide.closed);
const welcome=main.innerHTML;
const monthNames=(siteLocale==="kk"
 ? ["Қаңтар","Ақпан","Наурыз","Сәуір","Мамыр","Маусым","Шілде","Тамыз","Қыркүйек","Қазан","Қараша","Желтоқсан"]
 : Array.from({length:12},(_,i)=>new Intl.DateTimeFormat(siteLocale,{month:"long"}).format(new Date(2024,i,1)))).map(name=>name.charAt(0).toLocaleUpperCase(siteLocale)+name.slice(1));
const currency=new Intl.NumberFormat(siteLocale,{maximumFractionDigits:2});
const money=cents=>currencyCode === "KGS" ? currency.format(cents/100)+" "+currencyUnit : moneyFormat.format(cents/100);
const numberInput=cents=>cents ? String(cents/100) : "";
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// The mask only affects presentation. Financial values and calculations stay intact.
const amountPrivacy=(()=>{
 const strings={
  ru:['Скрыть суммы','Показать суммы','Скрывать суммы жестом','Быстро переверните телефон экраном вниз и обратно.','Нет доступа к датчику. Нажмите на сумму в шапке.'],
  en:['Hide amounts','Show amounts','Flip to hide amounts','Quickly turn your phone face down and back.','Sensor unavailable. Tap a total instead.'],
  ky:['Суммаларды жашыруу','Суммаларды көрсөтүү','Кыймыл менен жашыруу','Телефондун экранын тез ылдый каратып, кайра буруңуз.','Сенсор жеткиликсиз. Жогору жактагы сумманы басыңыз.'],
  kk:['Сомаларды жасыру','Сомаларды көрсету','Қимылмен жасыру','Телефон экранын төмен қаратып, тез кері бұрыңыз.','Сенсор қолжетімсіз. Жоғарғы соманы басыңыз.'],
  es:['Ocultar importes','Mostrar importes','Ocultar al girar','Gira el teléfono boca abajo y vuelve enseguida.','Sensor no disponible. Toca un total.'],
  fr:['Masquer les montants','Afficher les montants','Masquer par geste','Retournez vite le téléphone face vers le bas puis revenez.','Capteur indisponible. Touchez un total.'],
  de:['Beträge ausblenden','Beträge anzeigen','Per Geste ausblenden','Drehe das Display kurz nach unten und wieder zurück.','Sensor nicht verfügbar. Tippe auf eine Summe.'],
  'pt-BR':['Ocultar valores','Mostrar valores','Ocultar ao virar','Vire a tela para baixo e volte rapidamente.','Sensor indisponível. Toque em um total.'],
  tr:['Tutarları gizle','Tutarları göster','Hareketle gizle','Telefonu hızla yüzüstü çevirip geri döndürün.','Sensör kullanılamıyor. Toplama dokunun.'],
  id:['Sembunyikan nominal','Tampilkan nominal','Sembunyikan dengan gerakan','Balik layar ke bawah lalu segera kembalikan.','Sensor tidak tersedia. Ketuk total.'],
  ja:['金額を隠す','金額を表示','動作で金額を隠す','画面を下に向けてすぐに戻してください。','センサーが使えません。合計額をタップしてください。']
 };
 const [hide,show,gesture,help,unavailable]=strings[siteLocale]||strings.en;
 function read(k){try{return localStorage.getItem('st.privacy.'+k)==='1'}catch{return false}}
 function save(k,v){try{localStorage.setItem('st.privacy.'+k,v?'1':'0')}catch{}}
 let hidden=read('masked'),enabled=read('flip');
 const root=document.documentElement;
 // Rotate short bursts through visible amounts. No frame loop or per-row timers.
 const waiting=new Set(),moving=new Set();
 const motion=matchMedia('(prefers-reduced-motion: no-preference)');
 let observer=null;
 function fillSlots(){
  while(moving.size<12&&waiting.size){
   const cell=waiting.values().next().value;
   waiting.delete(cell);
   if(!cell.isConnected)continue;
   moving.add(cell);
   const dot=document.createElement('i');
   dot.className='amount-bubbles';
   dot.setAttribute('aria-hidden','true');
   dot.style.left=(22+Math.random()*56)+'%';
   cell.append(dot);
   const dx=Math.random()*6-3;
   const flight=dot.animate([
    {opacity:0,transform:'translate(0,2px) scale(.2)'},
    {opacity:.9,transform:'translate('+dx+'px,0) scale(1)',offset:.42},
    {opacity:.55,transform:'translate('+(-dx*.5)+'px,-1px) scale(1.25)',offset:.7},
    {opacity:0,transform:'translate('+dx+'px,-4px) scale(.35)'}
   ],{duration:950+Math.random()*900,easing:'ease-in-out'});
   flight.onfinish=()=>{
    if(dot.parentNode!==cell)return;
    dot.remove();
    moving.delete(cell);
    if(cell.isConnected)waiting.add(cell);
    fillSlots();
   };
  }
 }
 function syncMotion(){
  observer?.disconnect();
  observer=null;
  waiting.clear();
  for(const cell of moving)cell.querySelector('.amount-bubbles')?.remove();
  moving.clear();
  if(!hidden||document.hidden||!motion.matches||!window.IntersectionObserver||!window.Element?.prototype.animate)return;
  observer=new IntersectionObserver((entries,source)=>{
   if(source!==observer)return;
   for(const {target,isIntersecting,intersectionRatio} of entries){
    if(isIntersecting&&intersectionRatio>=.01){
     if(!moving.has(target))waiting.add(target);
    }else{
     waiting.delete(target);
     if(moving.delete(target))target.querySelector('.amount-bubbles')?.remove();
    }
   }
   fillSlots();
  },{threshold:.01});
  for(const cell of document.querySelectorAll('.private-value'))observer.observe(cell);
 }
 motion.addEventListener?.('change',syncMotion);
 document.addEventListener('visibilitychange',syncMotion);
 function sync(){
  root.classList.toggle('amounts-hidden',hidden);
  syncMotion();
  for(const b of document.querySelectorAll('.amount-toggle')){
   const title=hidden?show:hide;
   b.title=title;
   b.setAttribute('aria-label',b.closest('dd').previousElementSibling.textContent+' · '+title+(hidden?'':' · '+b.textContent));
  }
  for(const b of document.querySelectorAll('[data-private-label]'))
   b.setAttribute('aria-label',b.dataset.privateLabel+(hidden?'':b.dataset.amountSuffix));
 }
 function toggle(){hidden=!hidden;save('masked',hidden);sync()}
 document.addEventListener('click',e=>{
  if(e.target.closest('.amount-toggle')){e.preventDefault();toggle()}
 });
 // Compare gravity vectors to reject screen rotations and partial turns.
 let start=null,down=false,cooldown=0,watchdog,received=false;
 function reset(){start=null;down=false}
 function orientation(e){
  if(!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return;
  received=true;
  if(!enabled||!book||dialog.open||document.hidden||!document.body.classList.contains('workbook-open'))return reset();
  const now=performance.now(),rad=Math.PI/180,b=e.beta*rad,g=e.gamma*rad;
  const x=Math.cos(b)*Math.sin(g),y=Math.sin(b),z=Math.cos(b)*Math.cos(g);
  if(now<cooldown)return;
  if(start&&now-start.time>1150)reset();
  if(!start){
   if(z>=-.12)start={x,y,z,time:now};
   return;
  }
  const dot=x*start.x+y*start.y+z*start.z;
  if(!down){
   if(z<-.72&&dot<.35)down=true;
   else if(dot>.94&&z>=-.12)start={x,y,z,time:now};
  }else if(dot>.82&&z>-.15){
   if(now-start.time>=160){toggle();cooldown=now+950}
   reset();
  }
 }
 function listen(){
  reset();received=false;
  window.addEventListener('deviceorientation',orientation);
 }
 document.addEventListener('visibilitychange',reset);
 const sensor=window.DeviceOrientationEvent;
 if(enabled&&sensor)listen();
 function settings(panel){
  if(!sensor||!matchMedia('(any-pointer: coarse)').matches)return;
  const row=document.createElement('label'),check=document.createElement('input'),note=document.createElement('small');
  check.type='checkbox';check.role='switch';check.checked=enabled;
  row.className='flip-setting';note.textContent=help;note.setAttribute('role','status');
  const caption=document.createElement('span');caption.append(gesture,note);row.append(caption,check);
  panel.querySelector('.pin-actions').prepend(row);
  function disable(message){
   clearTimeout(watchdog);window.removeEventListener('deviceorientation',orientation);
   enabled=check.checked=false;save('flip',false);reset();note.textContent=message;
  }
  if(enabled&&!received){
   clearTimeout(watchdog);
   watchdog=setTimeout(()=>{if(!received&&!document.hidden&&check.isConnected)disable(unavailable)},3000);
  }
  check.onchange=async()=>{
   if(!check.checked)return disable(help);
   clearTimeout(watchdog);check.disabled=true;
   try{
    if(sensor.requestPermission && await sensor.requestPermission()!=='granted')return disable(unavailable);
    enabled=true;save('flip',true);listen();note.textContent=help;
    clearTimeout(watchdog);
    watchdog=setTimeout(()=>{if(!received&&!document.hidden)disable(unavailable)},3000);
   }catch{disable(unavailable)}finally{check.disabled=false}
  };
 }
 return {sync,settings,reset};
})();
const privateValue=value=>value===''?'':'<bdi class="private-value"><span>'+esc(value)+'</span></bdi>';
const privateMoney=cents=>privateValue(money(cents));
function privateLabel(label,suffix){
 return 'aria-label="'+esc(label)+'" data-private-label="'+esc(label)+'" data-amount-suffix="'+esc(suffix)+'"';
}
const monthName=(key,year=true)=>monthNames[Number(key.slice(5))-1]+(year?" "+key.slice(0,4):"");
const len=key=>new Date(F.dateOf(key).getFullYear(),F.dateOf(key).getMonth()+1,0).getDate();
const firstDay=key=>key===F.monthKey()?new Date().getDate():1;
const id=()=>crypto.randomUUID();
let book,month,view="month",year,compare,gate="start",busy=false,workspaceOpening=null,lastDate=F.dateKey();
let editKey,editItem,editRev,flashTimer;
const icons={
 bell:'<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 20a2 2 0 0 0 4 0"/>',
 trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/>',
 members:'<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2m0-15a3 3 0 0 1 0 6m3 3a6 6 0 0 1 3 6"/>',
 month:'<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M7 2v4m10-4v4M3 10h18m-13 5h3"/>',
 debts:'<path d="M4 6h14a2 2 0 0 1 2 2v12H5a2 2 0 0 1-2-2V7a3 3 0 0 1 3-3l11-2v4"/><path d="M15 11h6v5h-6a2.5 2.5 0 0 1 0-5Z"/>',
 year:'<path d="M4 3v17h17M8 16v-4m5 4V7m5 9v-7"/>',
 plus:'<path d="M12 5v14M5 12h14"/>', settings:'<path d="M4 7h5m5 0h6M4 17h9m5 0h2"/><circle cx="11.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
 logout:'<path d="M10 4H4v16h6m4-13 5 5-5 5m-5-5h10"/>',
 check:'<path d="m5 12 5 5L20 7"/>'
};
function icon(key){return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+icons[key]+'</svg>';}
function button(action,label,klass="",attrs=""){return '<button type="button" class="'+klass+'" data-action="'+action+'" '+attrs+'>'+label+'</button>';}
function field(label,input){return '<label class="field"><span>'+label+'</span>'+input+'</label>';}
function monthField(label,name,value,min,max="9999-12"){
 if(siteLocale!=="kk")return field(label,'<input required type="month" name="'+name+'" min="'+esc(min)+'" max="'+max+'" value="'+esc(value)+'">');
 const [yy,mm]=value.split("-");
 const options=monthNames.map((label,i)=>{
   const code=String(i+1).padStart(2,"0");
   return '<option value="'+code+'" '+(mm===code?"selected":"")+'>'+label+'</option>';
 }).join("");
 return '<fieldset class="kk-month"><legend>'+label+'</legend><div class="pair">'+
   field(tr("Месяц"),'<select required data-month-part><option value="">—</option>'+options+'</select>')+
   field(tr("Год"),'<input required type="number" data-month-part min="'+Number(min.slice(0,4))+'" max="9999" value="'+esc(yy)+'">')+
   '<input type="hidden" name="'+name+'" data-min="'+esc(min)+'" value="'+esc(value)+'"></div></fieldset>';
}
function syncMonthField(control){
 const group=control.closest(".kk-month");
 const month=group.querySelector("select"), year=group.querySelector('[type="number"]'), result=group.querySelector('[type="hidden"]');
 const key=year.value+"-"+month.value;
 const tooEarly=year.validity.valid && month.value && key<result.dataset.min;
 month.setCustomValidity(tooEarly ? "Көрсетілген ай алғашқы төлем айынан ерте." : "");
 result.value=month.validity.valid && year.validity.valid ? key : "";
 if(result.name==="period" && result.value && !editItem){
   const item=F.installments(book.debts[editKey].data,result.value,result.value)[0];
   control.form.elements.amount.value=numberInput(item?.amount);
 }
}
document.addEventListener("input",event=>{
 if(event.target.hasAttribute("data-month-part"))syncMonthField(event.target);
});
function cashField(name,label,value=0,required=false){return field(label,'<input type="number" inputmode="decimal" step="0.01" min="'+(required?'0.01':'0')+'" max="99999999999" name="'+name+'" value="'+numberInput(value)+'" '+(required?"required":"")+' placeholder="0">');}
function textField(name,label,value="",required=false){return field(label,'<input name="'+name+'" maxlength="180" value="'+esc(value)+'" '+(required?"required":"")+'>');}
function amount(form,name){return Math.round(Number(form.get(name)||0)*100);}
function notice(message){const node=$("#notice");node.textContent=message;node.classList.add("show");clearTimeout(flashTimer);flashTimer=setTimeout(()=>node.classList.remove("show"),4500);}
function hint(message){const node=dialog.open?body.querySelector(".error"):main.querySelector(".error");if(node)node.textContent=message;else notice(message);}
function modal(title,html){amountPrivacy.reset();dialog.classList.toggle("access-dialog",title===tr("Полный доступ"));$("#dialog-title").textContent=title;body.innerHTML=html;if(!dialog.open)dialog.showModal();}
function formWrap(name,content,label=tr("Сохранить"),extra=""){return '<form data-form="'+name+'">'+content+'<p class="error" role="alert"></p><div class="form-actions">'+extra+'<button class="primary" type="submit">'+label+'</button></div></form>';}
let gateEmail="";
const signupCopy={
 ru:["Ваш месяц начинается|с одной записи","Первый месяц бесплатно","Продолжить","Уже ведёте таблицу?"],
 en:["Your month starts|with one entry","Your first month is free","Continue","Already have a table?"],
 ky:["Айыңыз|бир жазуудан башталат","Биринчи ай акысыз","Улантуу","Таблицаңыз барбы?"],
 kk:["Айыңыз|бір жазбадан басталады","Алғашқы ай тегін","Жалғастыру","Кестеңіз бар ма?"],
 de:["Dein Monat beginnt|mit einem Eintrag","Dein erster Monat ist kostenlos","Weiter","Du hast schon eine Tabelle?"],
 es:["Tu mes empieza|con un registro","Tu primer mes es gratis","Continuar","¿Ya tienes una tabla?"],
 fr:["Votre mois commence|par une écriture","Votre premier mois est gratuit","Continuer","Vous avez déjà un tableau ?"],
 "pt-BR":["Seu mês começa|com um registro","O primeiro mês é grátis","Continuar","Já tem uma planilha?"],
 tr:["Ayınız|bir kayıtla başlar","İlk ay ücretsiz","Devam et","Zaten bir tablonuz var mı?"],
 id:["Bulan Anda dimulai|dengan satu catatan","Bulan pertama gratis","Lanjutkan","Sudah punya tabel?"],
 ja:["今月の家計は、|一件の記録から","最初の1か月は無料です","続ける","すでにアカウントをお持ちですか？"]
};
const signupAlternative={ru:"или продолжить с",en:"or continue with",ky:"же бул аркылуу улантыңыз",kk:"немесе мына арқылы жалғастыру",de:"oder weiter mit",es:"o continúa con",fr:"ou continuer avec","pt-BR":"ou continue com",tr:"veya şununla devam edin",id:"atau lanjutkan dengan",ja:"または次の方法で続ける"};
const mobileSignup = matchMedia("(max-width:740px), (max-height:500px) and (pointer:coarse)");
let signupScrollTimer;
function positionSignup(){
 clearTimeout(signupScrollTimer);
 const form=main.querySelector('form[data-form="signup-email"]');
 if(!form)return;
 const welcomePanel=form.closest(".welcome");
 const vp=window.visualViewport;
 // On iOS the keyboard can shrink only the visual viewport. Allow the page to scroll.
 const inset=vp && vp.scale===1 && mobileSignup.matches ? Math.max(0,window.innerHeight-vp.height) : 0;
 welcomePanel.style.marginBottom=inset>80 ? inset+"px" : "";
 if(!mobileSignup.matches || document.activeElement!==form.elements.email)return;
 signupScrollTimer=setTimeout(()=>{
   if(!form.isConnected || document.activeElement!==form.elements.email || (vp && vp.scale!==1))return;
   const height=vp?.height ?? window.innerHeight;
   const top=vp?.offsetTop ?? 0;
   const rect=form.getBoundingClientRect();
   const field=form.elements.email.getBoundingClientRect();
   if(rect.bottom<=top+height-20 && field.top>=top+12)return;
   const available=field.top-top-12;
   const shift=available<0 ? available : Math.min(available,rect.bottom-top-height+20);
   window.scrollBy({top:shift,behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"instant":"smooth"});
 },100);
}
window.visualViewport?.addEventListener("resize",positionSignup);
window.addEventListener("resize",positionSignup);
main.addEventListener("focusin",event=>{
 if(event.target.matches('form[data-form="signup-email"] input'))positionSignup();
});
function renderGate(step){
 gate=step;const box=$("#gate");
 main.querySelector(".welcome").style.marginBottom="";
 main.querySelector(".welcome").classList.toggle("auth-open",step!=="start");
 if(step==="start"){box.innerHTML=button("start",tr("Попробовать бесплатно"),"primary launch");return;}
 const preview=F.configured?"":button("local",tr("Открыть локальную таблицу"),"text-btn");
 if(step==="choice"){
   const [title,description,go,existing]=signupCopy[siteLocale]||signupCopy.en;
   box.innerHTML='<div class="auth-panel signup-intro"><img class="signup-mark" width="54" height="54" alt=""><h1>'+title.split('|').map(esc).join('<br>')+'</h1>'+
     formWrap("signup-email",field(tr("Электронная почта"),'<input type="email" name="email" autocomplete="email" placeholder="name@example.com" maxlength="254" aria-describedby="trial-caption" required>')+'<small id="trial-caption">'+esc(description)+'</small>',go)+
     '<div class="signup-divider">'+esc(signupAlternative[siteLocale]||signupAlternative.en)+'</div><button class="google-choice" type="button" data-action="google" '+(F.configured?"":"disabled")+'><img src="./assets/google-g.svg" width="18" height="18" alt="">Google</button>'+
     '<div class="signup-login">'+existing+' '+button("login",tr("Войти"),"text-btn")+'</div>'+preview+'<p class="signup-legal">'+signupLegalNote()+'</p></div>';
   box.querySelector(".signup-mark").src=document.querySelector(".brand img").src;
 }else if(step==="manual"){
   box.innerHTML='<div class="auth-panel"><p>'+esc(gateEmail)+'</p><div class="form-actions">'+
     button("register",tr("Зарегистрироваться"),"primary")+button("login",tr("Войти"),"secondary")+
     button("start",tr("Назад"),"text-btn")+'</div>'+preview+'</div>';
 }else if(step==="reset" || step==="new-password"){
   const resetting=step==="reset";
   const input=resetting?field(tr("Электронная почта"),'<input type="email" name="email" autocomplete="email" required>'):
     field(tr("Новый пароль"),'<input type="password" name="password" autocomplete="new-password" minlength="8" required>')+
     field(tr("Повторите пароль"),'<input type="password" name="confirm" autocomplete="new-password" minlength="8" required>');
   box.innerHTML='<div class="auth-panel"><h1>'+tr("Восстановление пароля")+'</h1>'+formWrap(step,input,
     tr(resetting?"Отправить ссылку":"Сохранить пароль"),resetting?button("login",tr("Назад"),"text-btn"):"")+'</div>';
 }else if(step==="reset-sent"){
   box.innerHTML='<div class="auth-panel"><p role="status">'+tr("Если аккаунт с такой почтой существует, на неё придёт ссылка для смены пароля.")+'</p>'+button("login",tr("Войти"),"secondary")+'</div>';
 }else{
   const login=step==="login";
   box.innerHTML='<div class="auth-panel fade"><h1>'+(login?tr("Вход"):tr("Регистрация"))+'</h1>'+formWrap("auth",
      field(tr("Электронная почта"),'<input name="email" type="email" required autocomplete="email" maxlength="254">')+
      field(tr("Пароль"),'<input name="password" type="password" required '+(login?"":'minlength="8"')+' autocomplete="'+(login?"current-password":"new-password")+'">')+
      (login?"":registrationNotice())+
      (!F.configured?("<p class=\"muted\">"+tr("Облачные аккаунты появятся после подключения")+" Supabase. "+tr("Сейчас таблицу можно попробовать в этом браузере")+".</p>"):""),
      login?tr("Войти"):tr("Зарегистрироваться"),button("start",tr("Назад"),"text-btn"))+(login && F.configured?button("reset",tr("Забыли пароль?"),"text-btn"):"")+(login?button("register",tr("Зарегистрироваться"),"secondary"):button("login",tr("Войти"),"text-btn"))+preview+"</div>";
 }
 box.querySelectorAll('input[type="password"]').forEach(input=>{
   const wrap=document.createElement('div');wrap.className='password-control';input.replaceWith(wrap);wrap.append(input);
   const toggle=document.createElement('button');toggle.type='button';toggle.className='password-toggle';toggle.setAttribute('aria-pressed','false');
   const paint=()=>{const visible=input.type==='text';toggle.setAttribute('aria-label',siteLocale==='ru'?(visible?'Скрыть пароль':'Показать пароль'):(visible?'Hide password':'Show password'));toggle.setAttribute('aria-pressed',String(visible));toggle.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'+(visible?'<path d="m3 3 18 18"/>':'')+'</svg>';};
   toggle.addEventListener('click',e=>{e.preventDefault();input.type=input.type==='password'?'text':'password';paint();});paint();wrap.append(toggle);
 });
 const email=box.querySelector('input[name="email"]');
 if(email)email.value=gateEmail;
 box.querySelector("input,button")?.focus({preventScroll:step!=="choice" || !mobileSignup.matches});
}
let storySession;
async function loadStories(userId){
 if(!userId || F.local)return;
 const {startStories}=await import("./stories.js?v=1");
 if(book && F.userId===userId && !F.local){
   storySession?.stop();
   storySession=startStories(userId);
 }
}
function home(){storySession?.stop();storySession=null;document.querySelector(".layout-picker")?.remove();gateEmail="";Guide.reset();document.body.classList.remove("month-open","workbook-open");memberPage=[];memberOffset=0;book=null;view="month";main.innerHTML=welcome;accountBox.innerHTML="";gate="start";if(dialog.open)dialog.close();}
async function workspace(local=false,earlyUnlock=null){
 if(workspaceOpening)return workspaceOpening;
 workspaceOpening=(async()=>{
   const unlocked=!local && F.userId && await (earlyUnlock || appLock.beforeOpen());
   if(unlocked)document.documentElement.classList.add('pin-wait');
   try{
   book=local?F.startLocal():await F.load();
   month=book.paid?F.monthKey():book.trial;
   if(!book.access_locked&&!book.months[month])await createMonth(month);
   view="month";year=month.slice(0,4);compare=month;render();
   loadStories(F.userId).catch(()=>{});
   if(book.access_locked)await upgrade();else if(!unlocked)showAccessWelcome();
   }finally{document.documentElement.classList.remove('pin-wait');}
 })();
 try{await workspaceOpening;}finally{workspaceOpening=null;}
}
async function createMonth(key){
 const existing=Object.keys(book.months).sort().reverse();
 const prior=existing.find(m=>m<key)||existing[0];
 const data=F.emptyMonth(prior?structuredClone(book.months[prior].data.goals):undefined);
 try {book.months[key]=await F.save("months",key,0,data);}
 catch(error){if(!String(error.message).includes("STALE_VERSION"))throw error;book=await F.load();if(!book.months[key])throw error;}
}
function heading(title,actions=""){return '<div class="section-top"><h1>'+esc(title)+'</h1><div class="actions">'+actions+'</div></div>';}
function stats(items){return '<div class="stats">'+items.map(([name,value])=>'<div><span>'+esc(name)+'</span><strong>'+value+'</strong></div>').join("")+'</div>';}
const monthSearchLabel={
 ru:"Поиск месяца",ky:"Айды издөө",en:"Search months",kk:"Айды іздеу",es:"Buscar mes",de:"Monat suchen",
 "pt-BR":"Buscar mês",fr:"Rechercher un mois",tr:"Ay ara",id:"Cari bulan",ja:"月を検索"
};
function addMonthButton(style){
 const label=esc(tr("Новая месячная вкладка"));
 const caption=style==="month-create"?'+<span class="mobile-tab-label"> '+esc(tr("Вкладка"))+'</span>':"+";
 return button("new-month",caption,style,'aria-label="'+label+'" title="'+label+'"');
}
function monthNavigation(){
 const keys=Object.keys(book.months).sort().reverse();
 const label=esc(monthSearchLabel[siteLocale]||monthSearchLabel.en);
 const search=keys.length>6?'<input type="search" aria-label="'+label+'" placeholder="'+label+'">':'';
 const rows=keys.map(key=>button("jump-month",'<span>'+esc(monthName(key,false))+'</span> <small>'+key.slice(0,4)+'</small>',"month-option",
   'data-key="'+esc(key)+'"'+(key===month?' aria-current="date"':''))).join("");
 const tab=view==="month"?
   '<button type="button" id="month-picker" class="nav-item active" aria-current="page">'+icon("month")+esc(tr("Месяц"))+'</button>':
   button("view",icon("month")+esc(tr("Месяц")),"nav-item",'id="month-picker" data-key="month"');
 return tab+
   '<div id="month-menu" popover="auto" role="group" aria-label="'+esc(tr("Месячная вкладка"))+'">'+search+
   addMonthButton("month-create")+'<div class="month-options">'+rows+'</div></div>';
}
const desktopMonthMenu=matchMedia("(min-width:1024px)");
const mobileMonthMenu=matchMedia("(max-width:740px)");
function syncMonthControls(){
 const bottom=$("#month-picker"),menu=$("#month-menu");
 if(!bottom||!menu)return;
 const add=menu.querySelector(".month-create");
 if(mobileMonthMenu.matches||view!=="month"){
   bottom.removeAttribute("popovertarget");
   menu.append(add);
 }else{
   bottom.setAttribute("popovertarget","month-menu");
   menu.querySelector(".month-options").before(add);
 }
 if(menu.matches(":popover-open"))menu.hidePopover();
 positionMonthMenu();
}
desktopMonthMenu.addEventListener("change",syncMonthControls);
mobileMonthMenu.addEventListener("change",syncMonthControls);
function positionMonthMenu(){
 const menu=$("#month-menu"),anchor=$(mobileMonthMenu.matches?"#summary-month-picker":"#month-picker");
 if(!menu||!anchor)return;
 const box=anchor.getBoundingClientRect(),vp=window.visualViewport;
 const left=vp?.offsetLeft||0,top=vp?.offsetTop||0,width=vp?.width||innerWidth;
 const menuWidth=parseFloat(getComputedStyle(menu).width);
 menu.style.left=Math.max(left+6,Math.min(box.left,left+width-menuWidth-6))+"px";
 if(mobileMonthMenu.matches){
   const start=Math.max(top+5,box.bottom+5);
   menu.style.top=start+"px";
   menu.style.maxHeight=Math.max(0,top+(vp?.height||innerHeight)-start-6)+"px";
   return;
 }
 const bottom=Math.min(box.top-5,top+(vp?.height||innerHeight)-5);
 menu.style.top=bottom+"px";
 menu.style.maxHeight=Math.max(0,bottom-top-5)+"px";
}
for(const source of [window,window.visualViewport].filter(Boolean)){
 source.addEventListener("resize",positionMonthMenu);
}
window.visualViewport?.addEventListener("scroll",positionMonthMenu);
function animateMonthMenu(menu,opening){
 if(!mobileMonthMenu.matches||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 const collapsed={opacity:0,transform:"translateY(-5px) scale(.20)"};
 const expanded={opacity:1,transform:"none"};
 const style=getComputedStyle(menu);
 const start=opening?collapsed:{opacity:style.opacity,transform:style.transform};
 for(const animation of menu.getAnimations())animation.cancel();
 return menu.animate([start,opening?expanded:collapsed],{
   duration:opening?240:165,easing:opening?"cubic-bezier(.2,.85,.25,1)":"ease-in",fill:"backwards"
 });
}
async function closeMobileMonthMenu(menu){
 const animation=animateMonthMenu(menu,false);
 if(animation){
   try{await animation.finished;}catch{return;}
 }
 if(menu.isConnected&&menu.matches(":popover-open"))menu.hidePopover();
}
function bindMonthMenu(){
 const menu=$("#month-menu");
 if(!menu)return;
 syncMonthControls();
 const search=menu.querySelector("input");
 const rows=[...menu.querySelectorAll(".month-option")];
 const bottom=$("#month-picker");
 let closeTimer;
 function cancelClose(){clearTimeout(closeTimer);}
 function queueClose(event){
   if(event.pointerType==="mouse"&&desktopMonthMenu.matches)
     closeTimer=setTimeout(()=>{if(menu.isConnected&&!menu.contains(document.activeElement))menu.hidePopover();},180);
 }
 bottom.addEventListener("pointerenter",event=>{
   cancelClose();
   if(event.pointerType==="mouse"&&desktopMonthMenu.matches&&!menu.matches(":popover-open"))menu.showPopover();
 });
 bottom.addEventListener("pointerleave",queueClose);
 menu.addEventListener("pointerenter",cancelClose);
 menu.addEventListener("pointerleave",queueClose);
 const trigger=$("#summary-month-picker");
 trigger?.addEventListener("click",event=>{
   if(menu.matches(":popover-open")){
     event.preventDefault();
     void closeMobileMonthMenu(menu);
   }
 });
 const nativeSelect=$("#desktop-month-select");
 if(nativeSelect)nativeSelect.onchange=()=>{month=nativeSelect.value;render();$("#desktop-month-select")?.focus();};
 function filter(){
   const query=(search?.value||"").trim().toLocaleLowerCase(siteLocale);
   const current=F.monthKey();
   const available=rows.filter(row=>!desktopMonthMenu.matches||row.dataset.key<=current);
   if(search)search.hidden=available.length<=6;
   for(const row of rows)row.hidden=(desktopMonthMenu.matches&&row.dataset.key>current)||!(row.textContent+" "+row.dataset.key).toLocaleLowerCase(siteLocale).includes(query);
   menu.querySelector(".month-options").scrollTo(0,0);
 }
 if(search)search.oninput=filter;
 menu.addEventListener("beforetoggle",event=>{
   if(event.newState!=="open")return;
   if(search)search.value="";
   filter();positionMonthMenu();
 });
 menu.addEventListener("toggle",event=>{
   if(event.newState!=="open")return;
   animateMonthMenu(menu,true);
   menu.querySelector('[aria-current="date"]')?.scrollIntoView({block:"nearest",inline:"nearest"});
 });
}
function render(){
 document.body.classList.toggle("month-open",view==="month");
 document.body.classList.add("workbook-open");
 accountBox.innerHTML='<span class="account-label">'+(F.local?tr("На этом устройстве"):esc(F.email))+'</span>'+button("leave",icon("logout"),"icon-btn",("aria-label=\""+tr("Выйти")+"\" title=\""+tr("Выйти")+"\""));
 if(!F.local)appLock.attachMenu(accountBox.firstElementChild);
 if(view==="month"&&!book.access_locked){
   const label=esc(tr("Распределение дохода"));
   accountBox.querySelector('[data-action="leave"]').insertAdjacentHTML("beforebegin",button("goals",'<img src="./assets/allocation-bag.svg?v=mark" width="25" height="25" alt=""><img class="bag-mark" src="'+brandImage+'" alt="">',"allocation-button",'aria-label="'+label+'" title="'+label+'"'));
 }
 Stars.attach();
 const tabs=[["month",tr("Месяц")],["debts",tr("Долги")],["year",tr("Годы")]];
 if(book.manager)tabs.push(["members",tr("Участники")]);
 const nav=tabs.map(([key,name])=>key==="month"&&!book.access_locked?monthNavigation():button("view",icon(key)+name,"nav-item "+(view===key?"active":""),'data-key="'+key+'" '+(view===key?'aria-current="page"':""))).join("");
 const plan=button("subscription",tr(book.trial_active?"Бесплатный доступ":book.paid?"Полный доступ":"Выбрать тариф"),"plan-label");
 const section={month:monthView,debts:debtView,year:yearView,members:membersView}[view];
 main.innerHTML=("<div class=\"desk\"><nav class=\"tabs\" aria-label=\""+tr("Разделы таблицы")+"\">")+nav+plan+'</nav><section class="content">'+(book.access_locked&&view!=='members'?'<section class="panel content"><h2>'+tr('Доступ закончился')+'</h2><p>'+tr('Для продолжения выберите подписку. Ваши данные сохранены.')+'</p>'+button('upgrade',tr('Выбрать тариф'),'primary')+'</section>':section())+'</section></div>';
 amountPrivacy.sync();
 bindMonthMenu();
 layoutPicker();
 Guide.sync();
}
const weekdays=Array.from({length:7},(_,i)=>new Intl.DateTimeFormat(siteLocale,{weekday:"short"}).format(new Date(2024,0,1+i)));
const shortSum = new Intl.NumberFormat(siteLocale, {notation:"compact", maximumFractionDigits:1});

function monthReminders(){
 const days = new Map();
 if(!F.fullAccess(book))return days;
 for(const [key,{data}] of Object.entries(book.debts)){
   for(const item of F.calendarPayments(data,month)){
     const day=Number(item.reminder.slice(-2));
     if(!days.has(day)) days.set(day,[]);
     days.get(day).push({...item,key,name:data.name});
   }
 }
 return days;
}
const displayDate = date => new Date(date+"T12:00:00").toLocaleDateString(siteLocale,{day:"2-digit",month:"2-digit",year:"numeric"});
const calendarPaymentsLabel = ({
 ru:"Платежи и напоминания", ky:"Төлөмдөр жана эскертмелер", kk:"Төлемдер мен еске салғыштар",
 en:"Payments and reminders", es:"Pagos y recordatorios", de:"Zahlungen und Erinnerungen",
 "pt-BR":"Pagamentos e lembretes", fr:"Paiements et rappels", tr:"Ödemeler ve hatırlatmalar",
 id:"Pembayaran dan pengingat", ja:"支払いとリマインダー"
})[siteLocale] || "Payments and reminders";
function sheetDay(day, entries, weekday, today, reminders) {
 const {income, expense, net} = F.totals({entries});
 const completed = entries.filter(entry => entry.done).length;
 const first = entries[0];
 const count = entries.length;
 const names = reminders.map(item=>item.name+(item.done?(" "+tr("· внесено")):"")).join(", ");
 const badges = reminders.map(r=>'<span class="payment-badge'+(r.done?' paid':'')+'">'+esc(r.name)+'</span>').join(" ");
 const label = [day, monthName(month), weekdays[weekday], today ? tr("Сегодня") : "", names && ((calendarPaymentsLabel+":")+" ")+names,
   count ? (tr("Записей:")+" ")+count : tr("Добавить запись")].filter(Boolean).join(" · ");
 const value = cents => cents ? privateValue(currency.format(cents / 100)) : "";
 const status = count ? completed+" / "+count : "";
 const description = [first?.source, first?.purpose].filter(Boolean).join(" · ");
 const mobileNote = [description, count>1 ? "+"+(count-1) : ""].filter(Boolean).join(" · ");
 const summary = count ? (Math.abs(net)<100000 ? currency.format(net/100) : shortSum.format(net/100)) : "";
 const classes = ["sheet-day",today && "is-today",count && completed===count && "finished"].filter(Boolean).join(" ");
 return button("day",'<span class="sheet-date"><b>'+day+'</b><small>'+weekdays[weekday]+'</small></span>'+
   '<span class="sheet-text">'+esc(first?.source || "")+(count>1?' <em>+'+(count-1)+'</em>':"")+'</span>'+
   '<span class="sheet-text">'+esc(first?.purpose || "")+'</span><span class="sheet-number">'+value(income)+'</span>'+
   '<span class="sheet-number">'+value(expense)+'</span><span class="sheet-number">'+(count?privateValue(currency.format(net/100)):"")+'</span>'+
   '<span class="sheet-status">'+status+'</span><span class="sheet-reminder" title="'+esc(names)+'">'+badges+'</span>'+
   '<span class="mobile-day-info"><span class="mobile-day-note">'+esc(mobileNote)+'</span><span class="mobile-day-payment">'+badges+'</span></span>'+
   '<span class="mobile-day-net">'+privateValue(summary)+'</span>',
   classes,'data-day="'+day+'" '+privateLabel(label,count?tr(". Итог:")+" "+money(net):"")+(today?' aria-current="date"':""));
}

const compactModeKey="supertable.month.compact";
let monthColumnsCollapsed=false;
try { monthColumnsCollapsed=localStorage.getItem(compactModeKey)==="1"; } catch {}
function layoutPicker(){
 const labels={
  ru:["Включить минимализм","Раскрыть таблицу"],en:["Enable minimalist view","Disable minimalist view"],
  ky:["Жөнөкөй көрүнүштү күйгүзүү","Толук көрүнүшкө кайтуу"],kk:["Ықшам көріністі қосу","Толық көрініске оралу"],
  es:["Activar vista minimalista","Volver a la vista completa"],de:["Minimalansicht aktivieren","Vollansicht anzeigen"],
  fr:["Activer la vue minimaliste","Revenir à la vue complète"],"pt-BR":["Ativar visualização minimalista","Voltar à visualização completa"],
  tr:["Sade görünümü aç","Tam görünüme dön"],id:["Aktifkan tampilan minimalis","Kembali ke tampilan lengkap"],ja:["シンプル表示に切り替える","通常表示に戻す"]
 };
 let picker=document.querySelector(".layout-picker");
 if(view!=="month"||book.access_locked){picker?.remove();return;}
 const names=labels[siteLocale]||labels.en;
 const windowIcon=compact=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="5" width="18" height="14" rx="2"/>'+(compact?"":'<path d="M3 10h18M10 10v9"/>')+'</svg>';
 if(!picker){
   picker=document.createElement("button");
   picker.type="button";
   picker.className="layout-picker";
   picker.dataset.action="month-layout";
   picker.setAttribute("role","switch");
   settingsSlot.before(picker);

 }
 picker.setAttribute("aria-checked",String(monthColumnsCollapsed));
 picker.setAttribute("aria-label",names[0]);
 picker.title=names[Number(monthColumnsCollapsed)];
 picker.innerHTML=windowIcon(monthColumnsCollapsed);
}
function monthView(){
 const data=book.months[month].data, sums=F.totals(data), days=len(month);
 const start=(F.dateOf(month).getDay()+6)%7;
 const grouped=Array.from({length:days+1},()=>[]);
 for(const entry of data.entries){
   grouped[entry.day].push(entry);
   for(let day=entry.day+1;day<=Math.min(entry.endDay||entry.day,days);day++)
     grouped[day].push({...entry,income:0,expense:0});
 }
 const reminders=monthReminders();
 const cells=grouped.slice(1).map((entries,i)=>sheetDay(i+1,entries,(start+i)%7,month===F.monthKey() && i+1===firstDay(month),reminders.get(i+1)||[])).join("");
 const amounts=[[tr("Доходы"),sums.income],[tr("Расходы"),sums.expense],[tr("Итог месяца"),sums.net]].map(([label,n])=>
   '<div><dt>'+label+'</dt><dd><button class="amount-toggle" type="button">'+privateMoney(n)+'</button></dd></div>').join("");
 const options=Object.keys(book.months).sort().reverse().map(key=>'<option value="'+esc(key)+'"'+(key===month?' selected':'')+'>'+esc(monthName(key))+'</option>').join("");
 const nativeSelect='<select id="desktop-month-select" aria-label="'+esc(tr("Месячная вкладка"))+'">'+options+'</select>';
 const dateLabel='<time datetime="'+esc(month)+'">'+esc(monthName(month))+'</time>';
 return '<div class="month-summary"><dl class="sheet-totals"><div class="totals-month"><dt>'+esc(tr("Месяц"))+'</dt><dd>'+nativeSelect+dateLabel+'<button id="summary-month-picker" type="button" popovertarget="month-menu">'+dateLabel+'</button></dd></div>'+amounts+'</dl>'+
   addMonthButton("summary-new-month")+
   button('goals',icon('settings')+esc(tr('Распределение')),'summary-allocation')+'</div>'+
   '<section class="month-sheet'+(monthColumnsCollapsed?" compact-columns":"")+ (reminders.size?" has-reminders":"")+'" aria-label="'+monthName(month)+'" style="--days:'+days+'">'+
   '<div class="sheet-labels">'+[tr("День"),tr("Откуда"),tr("На что"),tr("Доход"),tr("Расход"),tr("Итог дня"),tr("Готово"),...(reminders.size?[calendarPaymentsLabel]:[])].map(label=>'<span>'+label+'</span>').join("")+'</div>'+
   ("<div class=\"mobile-sheet-labels\"><span>"+tr("День")+"</span><span>"+tr("Записи и платежи")+"</span><span>"+tr("Итог, сом")+"</span></div><div class=\"sheet-body\">")+cells+'</div></section>';
}

// Touch keeps native scrolling until a stationary long press starts selection.
(()=>{
 let gesture=null,ignoreClickUntil=0;
 const rowAt=(x,y)=>document.elementFromPoint(x,y)?.closest('.sheet-day');
 function paint(){
   const {first,last,sheet}=gesture;
   for(const row of sheet.querySelectorAll('.sheet-day')){
     const day=Number(row.dataset.day);
     row.classList.toggle('range-selected',day>=Math.min(first,last)&&day<=Math.max(first,last));
   }
 }
 function stop(commit){
   if(!gesture)return;
   const {first,last,active,sheet,timer}=gesture;
   clearTimeout(timer);gesture=null;
   sheet.querySelectorAll('.range-selected').forEach(row=>row.classList.remove('range-selected'));
   if(active){ignoreClickUntil=performance.now()+450;if(commit&&sheet.isConnected)run(()=>entryEditor(Math.min(first,last),null,Math.max(first,last)));}
 }
 function start(row,x,y,touch){
   stop(false);if(!row||busy||dialog.open)return;
   const day=Number(row.dataset.day);
   gesture={sheet:row.closest('.month-sheet'),first:day,last:day,x,y,touch,active:false};
   if(touch)gesture.timer=setTimeout(()=>{gesture.active=true;paint();},320);
 }
 function move(x,y){
   if(!gesture)return;
   if(gesture.touch&&!gesture.active){if(Math.hypot(x-gesture.x,y-gesture.y)>8)stop(false);return;}
   const row=rowAt(x,y);if(!row||!gesture.sheet.contains(row))return;
   gesture.last=Number(row.dataset.day);gesture.active||=gesture.last!==gesture.first;
   if(gesture.active)paint();
 }
 document.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'&&e.button===0)start(e.target.closest('.sheet-day'),e.clientX,e.clientY,false);});
 window.addEventListener('pointermove',e=>{if(gesture&&!gesture.touch)move(e.clientX,e.clientY);});
 window.addEventListener('pointerup',()=>{if(gesture&&!gesture.touch)stop(true);});
 document.addEventListener('touchstart',e=>{const t=e.touches[0];start(e.touches.length===1&&e.target.closest('.sheet-day'),t.clientX,t.clientY,true);},{passive:true});
 main.addEventListener('touchmove',e=>{if(!gesture?.touch)return;if(gesture.active)e.preventDefault();move(e.touches[0].clientX,e.touches[0].clientY);},{passive:false});
 window.addEventListener('touchend',()=>{if(gesture?.touch)stop(true);});
 window.addEventListener('touchcancel',()=>stop(false));window.addEventListener('blur',()=>stop(false));
 document.addEventListener('contextmenu',e=>{if(gesture?.touch&&e.target.closest('.sheet-day'))e.preventDefault();});
 document.addEventListener('click',e=>{if(performance.now()<ignoreClickUntil&&e.target.closest('.sheet-day')){e.preventDefault();e.stopImmediatePropagation();}},true);
})();
function dayDetail(day){
 const entries=book.months[month].data.entries.filter(entry=>entry.day<=day && day<=(entry.endDay||entry.day));
 const reminders=monthReminders().get(day)||[];
 if(!entries.length && !reminders.length){entryEditor(day);return;}
 const date=F.dateOf(month);date.setDate(day);
 const rows=entries.map(entry=>{
   const key='data-id="'+esc(entry.id)+'"';
   return '<li class="'+(entry.done?'finished':'')+'">'+button("toggle-entry",entry.done?icon("check"):"","check",key+(" aria-label=\""+tr("Выполнено")+"\" aria-pressed=\"")+Boolean(entry.done)+'"')+
     button("entry",'<strong>'+esc(entry.source || entry.purpose || tr("Запись"))+'</strong>'+
      (entry.source && entry.purpose?'<span>'+esc(entry.purpose)+'</span>':"")+
      (entry.project?("<small>"+tr("Проект")+" · ")+esc(entry.project)+'</small>':"")+
      ("<small>"+tr("Доход")+" ")+money(entry.income)+(" "+tr("· Расход")+" ")+money(entry.expense)+'</small>',"day-entry",key)+'</li>';
 }).join("");
 modal(siteLocale==="kk" ? date.getFullYear()+" жылғы "+day+" "+monthNames[date.getMonth()].toLowerCase() : date.toLocaleDateString(siteLocale,{day:"numeric",month:"long",year:"numeric"}),
   (reminders.length?("<h3>"+tr("Долги и платежи")+"</h3><ul class=\"day-payments\">")+reminders.map(r=>{
     if(book.debts[r.key].data.eventOnly)return '<li>'+button('debt-detail',esc(r.name)+' · '+displayDate(r.dueDate),'day-payment-row','data-key="'+esc(r.key)+'"')+'</li>';
     const token=r.period||r.payments[0].id;
     const unpaidAmount=r.amount || (!r.done?r.payments.reduce((sum,p)=>sum+(p.done?0:p.amount),0):0);
     const caption=[r.dueDate?(tr("К")+" ")+displayDate(r.dueDate):"",r.paid?(tr("Внесено")+" ")+money(r.paid):"",
       unpaidAmount?(tr("К оплате")+" ")+money(unpaidAmount):""].filter(Boolean).join(" · ");
     const attrs='data-key="'+esc(r.key)+'" data-day="'+day+'" data-token="'+esc(token)+'" aria-pressed="'+r.done+
       '" title="'+(r.done?tr("Снять отметку об оплате"):tr("Отметить оплату"))+'"';
     return '<li>'+button("check-installment",'<span class="check" aria-hidden="true">'+(r.done?icon("check"):"")+'</span>'+
       '<span><strong>'+esc(r.name)+'</strong><small>'+esc(caption)+'</small></span>',
       "day-payment-row",attrs)+'</li>';
   }).join("")+'</ul>':"")+
   '<ul class="day-entries">'+rows+'</ul><div class="form-actions">'+button("entry",icon("plus")+tr("Добавить запись"),"primary",'data-day="'+day+'"')+'</div>');
}
async function checkInstallment(key,day,token){
 const row=(monthReminders().get(day)||[]).find(r=>r.key===key && (r.period||r.payments[0]?.id)===token);
 if(!row)return;
 const rec=book.debts[key],d=structuredClone(rec.data);
 const ids=new Set(row.payments.map(p=>p.id));
 const payments=d.payments.filter(p=>ids.has(p.id));
 if(row.done){
   const applied=payments.filter(p=>p.done);
   const latest=applied.reduce((last,p)=>(p.markedAt||p.date)>=(last.markedAt||last.date)?p:last);
   latest.done=false;
   if(d.closed)d.closed=false;
 }else{
   const planned=payments.filter(p=>!p.done);
   const payment=planned.find(p=>p.amount===row.amount) || (!row.amount?planned[0]:null);
   if(payment){
     payment.done=true;
     payment.markedAt=new Date().toISOString();
   }else if(row.period && row.amount>0){
     d.payments.push({id:id(),period:row.period,date:F.dateKey(),dueDate:row.dueDate,
       periodAmount:row.paid+row.amount,amount:row.amount,done:true,note:"",markedAt:new Date().toISOString()});
   }else return;
 }
 await persist("debts",key,rec.rev,d,()=>dayDetail(day));
}
function cleanProject(name){return (name||"").normalize("NFC").trim().replace(/\s+/g," ");}
function projectCatalog(){
 const names=new Map();
 for(const {data} of Object.values(book.months)){
   for(const name of data.projectNames||[]){
     const key=name.toLowerCase();
     if(!names.has(key))names.set(key,name);
   }
 }
 return names;
}
function sourceField(entry){
 const current=entry.project;
 const names=[...projectCatalog().values()];
 if(current && !names.some(name=>name.toLowerCase()===current.toLowerCase()))names.push(current);
 const options=names.sort((a,b)=>a.localeCompare(b,siteLocale)).map(name=>'<option value="p:'+esc(name)+'" '+
   (name.toLowerCase()===current?.toLowerCase()?"selected":"")+'>'+esc(name)+'</option>');
 return ("<div class=\"field entry-source\"><label for=\"entry-source-name\">"+tr("Откуда поступили деньги")+"</label>")+
   '<div class="source-control"><input id="entry-source-name" name="source" maxlength="180" value="'+esc(entry.source)+'">'+
   ("<div class=\"source-project\"><select name=\"projectChoice\" aria-label=\""+tr("Проект")+"\"><option value=\"\">"+tr("проект")+"</option>")+
   options.join("")+("<option value=\"+\">＋ "+tr("Новый проект")+"…</option></select>")+
   ("<input name=\"project\" aria-label=\""+tr("Название нового проекта")+"\" maxlength=\"180\" placeholder=\""+tr("Название")+"\" hidden disabled>")+
   '</div></div></div>';
}
function entryEditor(day,entryId,lastDay){
 const rec=book.months[month];const entry=rec.data.entries.find(e=>e.id===entryId)||{day:day||firstDay(month)};
 editKey=month;editRev=rec.rev;editItem=entry.id;
 const date=editKey+"-"+String(entry.day).padStart(2,"0");
 const allocation = rec.data.goals.length ? '<div class="daily-goals" aria-live="polite"></div>' : "";
 modal(entry.id?tr("Изменить запись"):tr("Новая запись"),formWrap("entry",
   '<div class="field order-date"><label for="order-date-button">'+tr("Дата")+'</label>'+
   '<button type="button" id="order-date-button" aria-expanded="false" aria-controls="order-calendar"></button>'+
   '<input type="hidden" name="date" value="'+date+'"><input type="hidden" name="endDate">'+
   '<div id="order-calendar" hidden></div></div>'+
   '<div class="pair">'+cashField("income",tr("Доход, сом"),entry.income)+cashField("expense",tr("Расход, сом"),entry.expense)+'</div>'+
   sourceField(entry)+
   textField("purpose",tr("На что запланирован расход"),entry.purpose)+allocation+
   '<label class="tick"><input type="checkbox" name="done" '+(entry.done?"checked":"")+("> "+tr("Выполнено")+"</label>")+
   ("<p class=\"muted\">"+tr("Итог дня равен доходу за вычетом расхода. Отметка «Выполнено» выделяет запись зелёным")+".</p>"),
   tr("Сохранить"),entry.id?button("remove-entry",tr("Удалить"),"text-btn danger"):""));
 setupOrderCalendar(editKey,entry.day,lastDay||entry.endDay);
 Guide.editor();
 entryGoals();
}
function setupOrderCalendar(key,startDay,endDay){
 const field=body.querySelector('.order-date');
 const trigger=field.querySelector('button');
 const calendar=field.querySelector('#order-calendar');
 const iso=day=>key+'-'+String(day).padStart(2,'0');
 const formatDate=day=>new Date(iso(day)+'T12:00:00').toLocaleDateString(siteLocale,{day:'numeric',month:'short',year:'numeric'});
 let range=false,first=null;
 function commit(start,end){
   startDay=start;endDay=end;
   field.querySelector('[name=date]').value=iso(start);
   field.querySelector('[name=endDate]').value=end?iso(end):'';
   trigger.textContent=formatDate(start)+(end?' — '+formatDate(end):'');
 }
 function close(){calendar.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.focus();}
 function draw(){
   const offset=(F.dateOf(key).getDay()+6)%7;
   const cells=Array.from({length:len(key)},(_,i)=>{
     const day=i+1;
     const selected=first!==null?day===first:day>=startDay&&day<=(endDay||startDay);
     return '<button type="button" data-pick="'+day+'" aria-label="'+esc(formatDate(day))+'" aria-pressed="'+selected+'"'+(i===0?' style="grid-column-start:'+(offset+1)+'"':'')+'>'+day+'</button>';
   }).join('');
   calendar.innerHTML='<strong>'+esc(monthName(key))+'</strong><div class="order-days">'+weekdays.map(d=>'<small>'+esc(d)+'</small>').join('')+cells+'</div>'+
     '<div class="order-period"><label><input type="checkbox" '+(range?'checked':'')+'> Период</label>'+
     (range?'<small aria-live="polite">'+(first===null?'Выберите первый день':'Выберите второй день')+'</small>':'')+'</div>';
 }
 commit(startDay,endDay);
 trigger.onclick=()=>{
   if(!calendar.hidden){close();return;}
   first=null;range=Boolean(endDay);draw();calendar.hidden=false;trigger.setAttribute('aria-expanded','true');
 };
 calendar.onchange=e=>{
   range=e.target.checked;first=null;
   if(!range){commit(startDay,null);close();return;}
   draw();calendar.querySelector('input').focus();
 };
 calendar.onclick=e=>{
   const day=Number(e.target.closest('[data-pick]')?.dataset.pick);if(!day)return;
   if(range&&first===null){first=day;draw();calendar.querySelector('[data-pick="'+day+'"]').focus();return;}
   if(range)commit(Math.min(first,day),Math.max(first,day));else commit(day,null);
   close();
 };
 field.onkeydown=e=>{if(e.key==='Escape'&&!calendar.hidden){e.preventDefault();e.stopPropagation();close();}};
}
function entryGoals(){
 const output=body.querySelector(".daily-goals");
 if(!output)return;
 const form=new FormData(output.closest("form"));
 const net=Math.max(0,amount(form,"income")-amount(form,"expense"));
 const allocations=book.months[editKey].data.goals.map(goal=>goal.name+" "+money(F.allocated(net,goal.rate)));
 output.textContent=tr("Отложить с заказа ·")+" "+allocations.join(" · ");
}
document.addEventListener("input",e=>{
 if(e.target.matches('[data-form="entry"] input:is([name="income"],[name="expense"])'))entryGoals();
});
function goalRow(g={name:"",rate:""}){return '<div class="goal-row">'+textField("goalName",tr("Цель"),g.name,true)+field(tr("Доля, %"),'<input type="number" name="rate" min="0" max="100" step="0.01" required value="'+esc(g.rate)+'">')+button("drop-goal","×","icon-btn",("aria-label=\""+tr("Убрать цель")+"\""))+'</div>';}
function goalsEditor(){const data=book.months[month].data,net=F.totals(data).net;
 const allocations=data.goals.map(g=>esc(g.name)+" · "+money(F.allocated(net,g.rate))).join("<br>");
 editKey=month;editRev=book.months[month].rev;modal(tr("Распределение дохода"),formWrap("goals",("<p class=\"muted\">"+tr("Доли считаются от итога месяца и сохраняются для этой вкладки")+".</p><p class=\"allocation-preview\">")+allocations+'</p><div id="goal-rows">'+book.months[month].data.goals.map(goalRow).join("")+'</div>'+button("add-goal",tr("＋ Ещё цель"),"text-btn")));}
function projectChart(months,total){
 const heading=("<section class=\"panel\"><div class=\"panel-head\"><h2>"+tr("Доходы по проектам")+"</h2></div>");
 if(!total)return heading+("<p class=\"project-empty muted\">"+tr("За этот год пока нет доходов")+".</p></section>");
 const groups=new Map();
 for(const key of months){
   for(const entry of book.months[key].data.entries){
     if(!entry.income)continue;
     const name=cleanProject(entry.project),id=name.toLowerCase();
     if(!groups.has(id))groups.set(id,{name,amount:0});
     groups.get(id).amount+=entry.income;
   }
 }
 const palette=["#396750","#c18346","#55759c","#92719b","#8b924d","#ad655e"];
 const stops=[],rows=[];
 let cumulative=0,assigned=0;
 for(const {name,amount} of [...groups.values()].sort((a,b)=>b.amount-a.amount || a.name.localeCompare(b.name,siteLocale))){
   let color="#a5aba6";
   if(name){
     color=palette[assigned] || 'hsl('+Math.round(assigned*137.508%360)+' 43% 43%)';
     assigned++;
   }
   const start=100*cumulative/total;
   cumulative+=amount;
   stops.push(color+' '+start+'% '+100*cumulative/total+'%');
   const pct=100*amount/total;
   const share=pct<0.1?'&lt;0,1':currency.format(Math.round(pct*10)/10);
   rows.push('<li><i aria-hidden="true" style="background:'+color+'"></i><span>'+esc(name||tr("Без проекта"))+
     '</span><b>'+privateMoney(amount)+'</b><small>'+share+'%</small></li>');
 }
 const fill=stops.length===1?(assigned?palette[0]:"#a5aba6"):'conic-gradient('+stops.join(",")+')';
 return heading+'<div class="project-breakdown"><div class="project-pie" aria-hidden="true" style="background:'+
   fill+'"></div><ul>'+rows.join("")+'</ul></div></section>';
}
function yearView(){
 const keys=Object.keys(book.months).sort(), years=[...new Set(keys.map(k=>k.slice(0,4)))].reverse();
 const inYear=keys.filter(k=>k.startsWith(year+"-"));
 const sums=inYear.map(k=>F.totals(book.months[k].data));
 const annual=sums.reduce((a,b)=>({income:a.income+b.income,expense:a.expense+b.expense,net:a.net+b.net}),{income:0,expense:0,net:0});
 const select=("<select id=\"years\" aria-label=\""+tr("Год")+"\">")+years.map(y=>'<option '+(y===year?"selected":"")+'>'+y+'</option>').join("")+'</select>';
 const monthly=Array.from({length:12},(_,i)=>year+"-"+String(i+1).padStart(2,"0"));
 if(!inYear.includes(compare)) compare=inYear.at(-1);
 const before=F.nextMonth(compare,-1),prev=book.months[before],curr=F.totals(book.months[compare].data);
 const max=Math.max(1,...sums.map(s=>Math.abs(s.net)));
 return heading(tr("Сводка по годам"),select)+stats([[tr("Доходы за год"),privateMoney(annual.income)],[tr("Расходы за год"),privateMoney(annual.expense)],[tr("Итог за год"),privateMoney(annual.net)]])+
 projectChart(inYear,annual.income)+
 ("<div class=\"panel\"><div class=\"panel-head\"><h2>"+tr("Итоги по месяцам")+"</h2></div><div class=\"table-wrap\"><table><thead><tr><th>"+tr("Месяц")+"</th><th>"+tr("Доход")+"</th><th>"+tr("Расход")+"</th><th>"+tr("Прибыль")+"</th></tr></thead><tbody>")+monthly.map(k=>{
  const d=book.months[k],s=d?F.totals(d.data):null;
  return '<tr><th scope="row">'+(d?button("jump-month",monthName(k,false),"entry-link",'data-key="'+k+'"'):monthName(k,false))+'</th><td>'+(s?privateMoney(s.income):"—")+'</td><td>'+(s?privateMoney(s.expense):"—")+'</td><td>'+(s?'<div class="net-figure">'+privateMoney(s.net)+'<i style="width:'+Math.abs(s.net)/max*100+'%"></i></div>':"—")+'</td></tr>';}).join("")+
 ("</tbody></table></div></div><div class=\"panel\"><div class=\"panel-head\"><h2>"+tr("Сравнение месяцев")+"</h2><select id=\"comparison\" aria-label=\""+tr("Месяц для сравнения")+"\">")+inYear.map(k=>'<option value="'+k+'" '+(k===compare?'selected':'')+'>'+monthName(k)+'</option>').join("")+'</select></div>'+
 stats([[monthName(before),prev?privateMoney(F.totals(prev.data).net):esc(tr("Нет данных"))],[monthName(compare),privateMoney(curr.net)],[tr("Изменение прибыли"),prev?privateMoney(curr.net-F.totals(prev.data).net):"—"]])+'</div>';
}
function debtView(){
 if(!F.fullAccess(book))return heading(tr("Долги и платежи"))+
   ("<section class=\"panel\"><div class=\"panel-head\"><p>"+tr("Учёт долгов, регулярные платежи и напоминания доступны по подписке")+".</p>")+
   button("upgrade",tr("Получить полный доступ"),"primary")+'</div></section>';
 const all=Object.entries(book.debts);
 const records=all.filter(([,r])=>r.data.type!=="recurring"),active=records.filter(([,r])=>!r.data.closed);
 const regular=all.filter(([,r])=>r.data.type==="recurring");
 const remaining=active.reduce((sum,[,r])=>sum+F.balance(r.data),0);
 function lane(closed){
   const cards=records.filter(([,r])=>Boolean(r.data.closed)===closed);
   return '<section class="lane" data-lane="'+(closed?"closed":"active")+'"><h2>'+ (closed?tr("Выполнено"):tr("Активные долги"))+' <small>'+cards.length+'</small></h2>'+cards.map(([key,rec])=>{
     const d=rec.data,b=F.balance(d),total=d.principal+d.interest;
     const attrs='data-key="'+esc(key)+'"';
     const next=F.installments(d)[0];
     return '<article class="debt-card '+(closed?"done-card":"")+'" draggable="true" data-debt="'+esc(key)+'" data-open-debt="'+esc(key)+'" tabindex="0">'+deleteCorner(key,d.name)+'<h3>'+button("debt-detail",esc(d.name),"entry-link",attrs)+("</h3><span class=\"muted\">"+tr("Осталось")+"</span><strong>")+money(b)+'</strong><div class="meter"><i style="width:'+Math.min(100,(1-b/total)*100)+("%\"></i></div><div class=\"card-foot\"><span>"+tr("Внесено")+" ")+money(total-b)+(" "+tr("из")+" ")+money(total)+'</span>'+button("move-debt",closed?tr("Вернуть"):tr("Завершить"),"text-btn",attrs)+'</div>'+
       (next?("<p class=\"debt-next\">"+tr("Платить до")+" ")+displayDate(next.dueDate)+' · '+money(next.amount)+'</p>':"")+
       '</article>';
   }).join("")+(cards.length?"":'<div class="lane-empty">'+(closed?tr("Сюда можно перенести погашенный долг."):tr("Добавьте долг, чтобы вести график платежей."))+'</div>')+'</section>';
 }
 const recurringCards=regular.map(([key,{data}])=>{
   const attrs='data-key="'+esc(key)+'"';
   const next=data.eventOnly?F.installments(data,F.monthKey()).find(item=>item.dueDate>=F.dateKey()):F.installments(data)[0];
   return '<article class="debt-card recurring-card" data-open-debt="'+esc(key)+'" tabindex="0">'+deleteCorner(key,data.name)+'<h3>'+button("debt-detail",esc(data.name),"entry-link",attrs)+'</h3>'+
     (data.eventOnly?'':'<strong>'+money(data.schedule.amount)+'</strong>')+'<span class="muted">'+frequencyLabel(data.schedule.intervalMonths??1)+'</span>'+
     (next?'<p class="debt-next">'+(data.eventOnly?'':tr("Платить до")+' ')+displayDate(next.dueDate)+(data.eventOnly?'':' · '+money(next.amount))+'</p>':"")+
      '</article>';
 }).join("");
 const addMenu='<details class="debt-add"><summary aria-label="'+tr('Добавить')+'">'+icon('plus')+'</summary><div>'+button('new-debt',icon('debts')+tr('Долг'))+button('new-recurring',icon('month')+tr('Регулярный платёж'))+button('new-event',icon('bell')+tr('Напоминание'))+'</div></details>';
 return heading(tr("Долги и платежи"),addMenu+button("payment-history",tr("История платежей"),"text-btn"))+
 stats([[tr("Сумма активных долгов"),privateMoney(active.reduce((s,[,r])=>s+r.data.principal+(r.data.interest||0),0))],[tr("Осталось погасить"),privateMoney(remaining)]])+
 (regular.length?("<section class=\"lane recurring-lane\"><h2>"+tr("Регулярные платежи")+" <small>")+regular.length+'</small></h2><div class="recurring-grid">'+recurringCards+'</div></section>':"")+
 '<div class="board">'+lane(false)+lane(true)+'</div>';
}
function deleteCorner(key,name){
 const label=esc(tr("Удалить «")+name+"»");
 return button("delete-debt",icon("trash"),"delete-corner",'data-key="'+esc(key)+'" title="'+label+'" aria-label="'+label+'"');
}
function reminderOption(d){
 return '<label class="tick"><input type="checkbox" name="remindOnDueDate" '+(d?.remindOnDueDate?'checked':'')+'> '+tr('Я хочу напоминания день в день')+'</label>';
}
function frequencyLabel(n){
 if(n===0)return tr('Один раз');
 if(siteLocale==='ru')return ({1:'Раз в месяц',2:'Раз в два месяца',3:'Раз в квартал',6:'Раз в полгода',12:'Раз в год'})[n]||'Раз в '+n+' мес.';
 return new Intl.NumberFormat(siteLocale,{style:'unit',unit:'month',unitDisplay:'long'}).format(n);
}
function recurringEditor(key,eventMode=false){
 const rec=book.debts[key], d=rec?.data;
 editKey=key||id();editRev=rec?.rev||0;
 modal(rec?tr("Изменить регулярный платёж"):tr("Новый регулярный платёж"),formWrap("recurring",
   (rec?'':field(tr('Тип'),'<select name="recordKind"><option value="payment">'+tr('Регулярный платёж')+'</option><option value="event">'+tr('Напоминание')+'</option></select>'))+
   textField("name",tr("Название"),d?.name,true)+field(tr('Повтор'),'<select name="intervalMonths">'+Array.from({length:12},(_,i)=>i+1).map(n=>'<option value="'+n+'" '+(n===(d?.schedule.intervalMonths??1)?'selected':'')+'>'+frequencyLabel(n)+'</option>').join('')+'</select>')+
   (d?.eventOnly?'':cashField("monthly",tr("Сумма, сом"),d?.schedule.amount,true))+
   field(tr(d?.eventOnly?"Дата":"Дата первого платежа"),'<input type="date" required name="firstDate" min="1000-01-01" max="9999-12-31" value="'+esc(d?.schedule.firstDate||F.dateKey())+'">')+
   reminderOption(d)+'<p class="muted">'+tr('Без отметки напоминание появится за 4 дня до даты события')+'.</p>'));
 const repeat=body.querySelector('[name=intervalMonths]');
 const once=new Option(frequencyLabel(0),'0');
 repeat.prepend(once);
 once.hidden=once.disabled=!d?.eventOnly;
 if(d?.eventOnly&&d.schedule.intervalMonths===0)repeat.value='0';
 const kind=body.querySelector('[name=recordKind]');
 if(kind)kind.onchange=()=>{
   const cash=kind.form.elements.monthly;
   cash.disabled=kind.value==='event';
   once.hidden=once.disabled=!cash.disabled;
   if(cash.disabled)repeat.value='0';else if(repeat.value==='0')repeat.value='1';
   cash.closest('label').style.display=cash.disabled?'none':'';
   kind.form.elements.firstDate.labels[0].querySelector('span').textContent=tr(cash.disabled?'Дата':'Дата первого платежа');
 };
 if(eventMode&&kind){kind.value='event';kind.onchange();}
}
function debtEditor(key){
 const rec=book.debts[key],d=rec?.data||{};
 editKey=key||id();editRev=rec?.rev||0;
 modal(rec?tr("Изменить долг"):tr("Новый долг"),formWrap("debt",textField("name",tr("Название или кредитор"),d.name,true)+
 cashField("principal",tr("Сумма долга, сом"),rec?d.principal+(d.interest||0):undefined,true)+
 (!rec?cashField("already",tr("Уже погашено, сом")):"")+
 ("<fieldset class=\"debt-schedule\"><legend>"+tr("Ежемесячный платёж")+"</legend><p class=\"muted\">"+tr("Для напоминаний укажите первый платёж по графику и количество платежей начиная с этой даты")+".</p>")+
 field(tr("Дата первого платежа"),'<input type="date" name="firstDate" min="1000-01-01" max="9999-12-31" value="'+esc(d.schedule?.firstDate)+'">')+
 '<div class="pair">'+cashField("monthly",tr("Платёж в месяц, сом"),d.schedule?.amount)+field(tr("Срок, мес."),'<input type="number" name="term" min="1" max="1200" step="1" value="'+esc(d.schedule?.months)+'">')+'</div>'+reminderOption(d)+'<p class="muted">'+tr('Без отметки напоминание появится за 4 дня до оплаты')+'.</p></fieldset>'));
}
function paymentCheck(payment,attrs){
 const label=payment.done?tr("Снять отметку «Внесено»"):tr("Отметить как внесённый");
 return button("toggle-payment",payment.done?icon("check"):"","check",attrs+' data-id="'+esc(payment.id)+
   '" aria-label="'+label+' · '+displayDate(payment.date)+' · '+money(payment.amount)+'" title="'+label+
   '" aria-pressed="'+Boolean(payment.done)+'"');
}
function paymentHistory(){
 const rows=[];
 for(const [key,{data}] of Object.entries(book.debts)){
   for(const p of data.payments)if(p.done)rows.push({key,name:data.name,p});
 }
 rows.sort((a,b)=>b.p.date.localeCompare(a.p.date));
 modal(tr("История платежей"),rows.length?'<ul class="payments">'+rows.map(({key,name,p})=>
   '<li class="paid">'+paymentCheck(p,'data-key="'+esc(key)+'" data-history="1"')+
   '<span>'+esc(name)+'<small>'+displayDate(p.date)+(p.period?(" "+tr("· за")+" ")+esc(monthName(p.period)):'')+
   '</small></span><b>'+money(p.amount)+'</b></li>').join("")+'</ul>':("<p class=\"muted\">"+tr("Пока нет внесённых платежей")+".</p>"));
}
function nextDebtPayment(d){
 if(d.closed)return null;
 const pending=d.payments.filter(p=>!p.done).sort((a,b)=>a.date.localeCompare(b.date))[0];
 const scheduled=F.installments(d)[0];
 if(pending&&(!scheduled||pending.period===scheduled.period||pending.date<=scheduled.dueDate))return pending;
 return scheduled;
}
function detail(key){
 const rec=book.debts[key],d=rec.data; editKey=key;editRev=rec.rev;
 const regular=d.type==="recurring";
 if(d.eventOnly){
   const next=F.installments(d,F.monthKey()).find(item=>item.dueDate>=F.dateKey());
   modal(d.name,'<p>'+frequencyLabel(d.schedule.intervalMonths??1)+(next?' · '+displayDate(next.dueDate):'')+'</p>'+button('edit-debt',tr('Изменить'),'secondary'));
   return;
 }
 const previous=[...d.payments].reverse().filter(p=>p.done).sort((a,b)=>b.date.localeCompare(a.date))[0];
 const next=nextDebtPayment(d);
 modal(d.name,(regular?("<p class=\"muted\">"+frequencyLabel(d.schedule.intervalMonths||1)+"</p><p class=\"big-money\">")+money(d.schedule.amount)+'</p>':
 ("<p class=\"muted\">"+tr("Остаток долга")+"</p><p class=\"big-money\">")+money(F.balance(d))+("</p><p class=\"muted\">"+tr("Сумма долга")+" ")+money(d.principal+(d.interest||0))+'</p>')+
 ("<div class=\"panel-head\"><h3>"+tr("История платежей")+"</h3>")+(!d.closed?button("payment",tr("＋ Внести платеж"),"secondary small"):"")+'</div>'+
 '<ul class="payments">'+(previous?'<li class="paid"><span class="payment-done-mark" aria-hidden="true">'+icon('check')+'</span><span>'+tr('Предыдущий платёж')+'<small>'+esc(displayDate(previous.date))+'</small></span><b>'+money(previous.amount)+'</b>'+button('payment',tr('Изменить'),'text-btn','data-id="'+esc(previous.id)+'"')+'</li>':'')+(next?'<li>'+button('complete-next','','check','data-key="'+esc(key)+'" aria-label="'+tr('Отметить как внесённый')+'" aria-pressed="false"')+'<span>'+tr('Запланирован')+'<small>'+esc(displayDate(next.date||next.dueDate))+'</small></span><b>'+money(next.amount)+'</b></li>':'')+'</ul>'+(!previous&&!next?'<p class="muted">'+tr('Пока нет платежей')+'</p>':'')+
 '<p class="error" role="alert"></p><div class="form-actions">'+button("edit-debt",regular?tr("Изменить регулярный платёж"):tr("Изменить долг"),"text-btn")+(regular?"":button("move-debt",d.closed?tr("Вернуть в активные"):tr("Перенести в выполнено"),"secondary",'data-key="'+key+'"'))+'</div>');
}
function paymentEditor(paymentId,period,day){
 const debt=book.debts[editKey].data, payment=debt.payments.find(p=>p.id===paymentId);
 const regular=debt.type==="recurring";
 const items=regular && period?F.installments(debt,period,period):F.installments(debt);
 const selected=payment?(payment.period||""):(period||items[0]?.period||"");
 const options=new Map(items.map(item=>[item.period,item.amount]));
 if(selected && !options.has(selected))options.set(selected,0);
 const periods=regular?monthField(tr("За какой месяц"),"period",selected,payment?.period && payment.period<debt.schedule.firstDate.slice(0,7)?payment.period:debt.schedule.firstDate.slice(0,7)):options.size?field(tr("За какой платёж"),("<select name=\"period\"><option value=\"\">"+tr("Вне графика")+"</option>")+
   [...options].map(([key,amount])=>'<option value="'+esc(key)+'" data-amount="'+amount+'" '+(key===selected?"selected":"")+'>'+esc(monthName(key))+'</option>').join("")+'</select>'):"";
 editItem=payment?.id;editRev=book.debts[editKey].rev;
 modal(payment?tr("Изменить платёж"):tr("Новый платёж"),formWrap("payment",field(tr("Дата платежа"),'<input required type="date" name="date" value="'+esc(payment?.date||F.dateKey())+'">')+
 (day?'<input type="hidden" name="returnDay" value="'+Number(day)+'">':"")+periods+cashField("amount",tr("Сумма, сом"),payment?.amount??options.get(selected),true)+textField("note",tr("Примечание"),payment?.note)+
 '<label class="tick"><input name="done" type="checkbox" '+(!payment||payment.done?"checked":"")+("> "+tr("Платёж внесён")+"</label>"),
 tr("Сохранить"),payment?button("remove-payment",tr("Удалить"),"text-btn danger"):""));
}
async function persist(kind,key,rev,data,after){
 if(kind==="debts" && data.type!=="recurring" && F.balance(data)<0){hint(tr("Внесённые платежи превышают сумму долга с переплатой."));return false;}
 const rewardOrigin=document.activeElement?.getBoundingClientRect();
 book[kind][key]=await F.save(kind,key,rev,data);
 render();
 Stars.reward(book[kind][key].loyalty,rewardOrigin);
 if(after)after();else if(dialog.open)dialog.close();
 return true;
}
async function showAccessWelcome(){
 const current=book;
 if(F.local || current.trial_active || !F.fullAccess(current))return;
 try{
   if(await F.claimAccessNotice() && book===current){
     const box=$("#access-welcome");
     box.textContent=tr("Поздравляем! Теперь вам открыт полный доступ.");
     box.classList.add("visible");
     setTimeout(()=>box.classList.remove("visible"),4500);
   }
 }catch(error){console.warn(tr("Не удалось проверить уведомление о подписке"),error);}
}
function subscription(){return RP.offers();}
function upgrade(){return RP.offers().catch(()=>hint(tr("Действие не завершено. Проверьте подключение и настройки доступа, затем повторите попытку.")));}
async function moveDebt(key,closing){
 const rec=book.debts[key],d=structuredClone(rec.data);
 if(Boolean(d.closed)===closing)return;
 editKey=key;editRev=rec.rev;
 if(closing && F.balance(d)>0){
  modal(tr("Завершить долг"),formWrap("settle",("<p class=\"intro\">"+tr("Записать последний платёж на")+" <b>")+money(F.balance(d))+("</b> "+tr("и перенести")+" «")+esc(d.name)+("» "+tr("в выполнено")+"?</p><p class=\"muted\">"+tr("Будущие платежи останутся в истории как запланированные")+".</p>"),tr("Погасить и завершить"),button("close",tr("Отмена"),"text-btn")));return;
 }
 d.closed=closing;await persist("debts",key,rec.rev,d);
}
const memberPageSize=25;
let memberPage=[],memberOffset=0;

function accessDate(value){
 return new Date(value).toLocaleDateString(siteLocale,{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"Asia/Bishkek"});
}
function memberStatus(member){
 if(member.active)return member.paid_until?(tr("До")+" ")+accessDate(member.paid_until):tr("Бессрочный");
 return member.paid_until?(tr("Истёк")+" ")+accessDate(member.paid_until):tr("Бесплатный");
}
async function loadMembers(offset){
 const ownerBook=book;
 if(!ownerBook?.manager || F.local)return;
 const page=await F.members(offset);
 if(book!==ownerBook)return;
 memberOffset=offset;memberPage=page;view="members";render();
}
function membersView(){
 const [entriesLabel,rankLabel] = {
  "ru": [
    "Записей",
    "Место за месяц"
  ],
  "ky": [
    "Жазуулар",
    "Айдагы орун"
  ],
  "en": [
    "Entries",
    "Monthly rank"
  ],
  "kk": [
    "Жазбалар",
    "Айдағы орын"
  ],
  "es": [
    "Registros",
    "Puesto mensual"
  ],
  "de": [
    "Einträge",
    "Monatsrang"
  ],
  "pt-BR": [
    "Registros",
    "Posição no mês"
  ],
  "fr": [
    "Écritures",
    "Rang du mois"
  ],
  "tr": [
    "Kayıtlar",
    "Aylık sıra"
  ],
  "id": [
    "Catatan",
    "Peringkat bulanan"
  ],
  "ja": [
    "記録数",
    "月間順位"
  ]
}[siteLocale];

 const rows=memberPage.slice(0,memberPageSize).map(m=>{
   const grant=m.self || (m.active && !m.paid_until) ? "—" :
     button("grant-dialog",tr("Выдать доступ"),"secondary small",'data-key="'+esc(m.id)+'"');
   return '<tr><th scope="row">'+esc(m.email)+'<br><small class="muted">'+entriesLabel+' · '+Number(m.entry_count)+'　'+rankLabel+' · '+(m.monthly_rank==null?'—':'#'+Number(m.monthly_rank))+'</small></th><td>'+accessDate(m.joined)+'</td><td>'+esc(memberStatus(m))+'</td><td>'+grant+'</td></tr>';
 }).join("");
 const prev=button("members-prev",tr("Назад"),"secondary small",memberOffset?"":"disabled");
 const next=button("members-next",tr("Далее"),"secondary small",memberPage.length>memberPageSize?"":"disabled");
 return heading(tr("Участники"))+button("stories",siteLocale==="ru"?"Истории":"Stories","secondary")+" "+button("regional-admin",tr("Платежи и подписки"),"secondary")+ ("<div class=\"panel member-panel\"><div class=\"table-wrap\"><table><thead><tr><th>"+tr("Почта")+"</th><th>"+tr("Регистрация")+"</th><th>"+tr("Полный доступ")+"</th><th>"+tr("Действие")+"</th></tr></thead><tbody>")+rows+'</tbody></table></div>'+
   (memberPage.length?"":("<p class=\"muted\">"+tr("Нет зарегистрированных пользователей")+".</p>"))+
   (memberOffset || memberPage.length>memberPageSize?'<div class="member-pages">'+prev+("<span>"+tr("Страница")+" ")+(memberOffset/memberPageSize+1)+'</span>'+next+'</div>':"")+'</div>';
}
function grantDialog(member){
 editKey=member.id;
 modal(tr("Выдать полный доступ"),formWrap("grant-member",
   '<p class="intro"><b>'+esc(member.email)+("</b><br>"+tr("Сейчас")+": ")+esc(memberStatus(member))+'</p>'+
   field(tr("Срок доступа"),("<select name=\"years\"><option value=\"1\">1 "+tr("год")+"</option><option value=\"3\">3 "+tr("года")+"</option><option value=\"5\">5 "+tr("лет")+"</option></select>"))+
   ("<p class=\"muted\">"+tr("При действующей подписке срок добавится к дате её окончания")+".</p>"),tr("Выдать доступ"),button("close",tr("Отмена"),"text-btn")));
}

async function handleAction(el){
 const action=el.dataset.action,key=el.dataset.key,item=el.dataset.id;
 if(action==="stories" && book?.manager){
   if(!storySession)await loadStories(F.userId);
   return storySession?.manage();
 }
 if(action.startsWith("stars-")){await Stars.action(el);return;}
 if(action.startsWith("regional-")){await RP.action(el);return;}
 if(action==="google"){await F.signInWithGoogle();return;}
 if(action==="close"){dialog.close();return;}
 if(["start","login","register","reset"].includes(action))gateEmail=main.querySelector('input[name="email"]')?.value.trim()??gateEmail;
 if(action==="start"){renderGate("choice");return;}
 if(action==="login"||action==="register"||action==="reset"){renderGate(action);return;}
 if(action==="local"){await workspace(true);sessionStorage.setItem("st-preview-open","1");return;}
 if(action==="leave"){modal(tr('Выйти из аккаунта?'),'<p>'+tr('Вы действительно хотите выйти?')+'</p><div class="form-actions">'+button('close',tr('Отмена'),'secondary')+button('leave-confirm',tr('Выйти'),'primary')+'</div>');return;}
 if(action==="leave-confirm"){await F.leave();sessionStorage.removeItem("st-preview-open");home();return;}
 if(action==="retry-cloud"){await startApp();return;}
 if(action==="view" && key==="members"){await loadMembers(0);return;}
 if(action==="members-next"){await loadMembers(memberOffset+memberPageSize);return;}
 if(action==="members-prev"){await loadMembers(Math.max(0,memberOffset-memberPageSize));return;}
 if(action==="grant-dialog" && book.manager){const m=memberPage.find(member=>member.id===key);if(m)grantDialog(m);return;}
 if(action==="view"){view=key;if(view==="year"){year=month.slice(0,4);compare=month;}render();return;}
 if((action==="jump-month"||action==="new-month")&&mobileMonthMenu.matches){
   const menu=el.closest("#month-menu");
   if(menu?.matches(":popover-open")){
     await closeMobileMonthMenu(menu);
     if(!menu.isConnected)return;
   }
 }
 if(action==="jump-month"){month=key;view="month";render();return;}
 if(action==="new-month"){
  $("#month-menu")?.hidePopover();
  if(!book.paid){upgrade();return;}
  let suggestedMonth = F.nextMonth(month, 1);
  while (book.months[suggestedMonth]) {
    suggestedMonth = F.nextMonth(suggestedMonth, 1);
  }
  modal(tr("Новая месячная вкладка"),formWrap("month",monthField(tr("Месяц"),"month",suggestedMonth,"1000-01"),tr("Создать вкладку")));return;
 }
 if(action==="subscription" || action==="renew"){await subscription(action==="renew");return;}
 if(action==="upgrade"){await upgrade();return;}
 if(action==="refresh-plan"){book=await F.load();render();if(book.paid){dialog.close();showAccessWelcome();}else hint(tr("Оплата пока ожидает подтверждения"));return;}
 if(action==="month-layout"){
   monthColumnsCollapsed=!monthColumnsCollapsed;
   try { localStorage.setItem(compactModeKey,monthColumnsCollapsed?"1":"0"); } catch {}
   render();
   if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
     main.querySelector(".content")?.animate([{opacity:.2,transform:"translateY(5px)"},{opacity:1,transform:"translateY(0)"}],{duration:230,easing:"ease-out"});
   }
   return;
 }
 if(action==="day"){dayDetail(Number(el.dataset.day));return;}
 if(action==="entry"){entryEditor(Number(el.dataset.day),item);return;}
 if(action==="toggle-entry"){
  const rec=book.months[month],data=structuredClone(rec.data),entry=data.entries.find(e=>e.id===item);
  entry.done=!entry.done;await persist("months",month,rec.rev,data,()=>dayDetail(entry.day));return;
 }
 if(action==="goals"){goalsEditor();return;}
 if(action==="add-goal"){$("#goal-rows").insertAdjacentHTML("beforeend",goalRow());return;}
 if(action==="drop-goal"){el.closest(".goal-row").remove();return;}
 if(action==="remove-entry"||action==="remove-payment"){
   const what=action==="remove-entry"?tr("запись"):tr("платёж");
   modal((tr("Удалить")+" ")+what+"?",formWrap(action,("<p>"+tr("Это действие удалит")+" ")+what+(" "+tr("и пересчитает итог")+".</p>"),tr("Удалить"),button("close",tr("Отмена"),"text-btn")));return;
 }
 if(action==="new-debt"){el.closest('details')?.removeAttribute('open');debtEditor();return;}
 if(action==="new-recurring"||action==="new-event"){el.closest("details")?.removeAttribute("open");recurringEditor(undefined,action==="new-event");return;}
 if(action==="delete-debt"){
   const rec=book.debts[key];
   editKey=key;editRev=rec.rev;
   modal(rec.data.type==="recurring"?tr("Удалить регулярный платёж?"):tr("Удалить долг?"),formWrap("delete-debt",
     '<p>«'+esc(rec.data.name)+("», "+tr("история оплат и напоминания будут удалены")+".</p>"),tr("Удалить"),button("close",tr("Отмена"),"text-btn")));
   return;
 }
 if(action==="payment-history"){paymentHistory();return;}
 if(action==="debt-detail"){detail(key);return;}
 if(action==="edit-debt"){
   const target=key||editKey;
   if(book.debts[target].data.type==="recurring")recurringEditor(target);else debtEditor(target);
   return;
 }
 if(action==="check-installment"){await checkInstallment(key,Number(el.dataset.day),el.dataset.token);return;}
 if(action==="record-payment"){editKey=key;paymentEditor(undefined,el.dataset.period,el.dataset.day);return;}
 if(action==="payment"){paymentEditor(item);return;}
 if(action==="move-debt"){await moveDebt(key,!book.debts[key].data.closed);return;}
 if(action==="complete-next"){
  const rec=book.debts[key],d=structuredClone(rec.data),next=nextDebtPayment(d);
  if(!next)return;
  if(next.id){const p=d.payments.find(p=>p.id===next.id);p.done=true;p.date=F.dateKey();}
  else d.payments.push({id:id(),date:F.dateKey(),amount:next.amount,period:next.period,dueDate:next.dueDate,periodAmount:d.schedule.amount,note:'',done:true});
  await persist('debts',key,rec.rev,d,()=>detail(key));return;
 }
 if(action==="toggle-payment"){
  const target=key||editKey,rec=book.debts[target],d=structuredClone(rec.data);
  const p=d.payments.find(payment=>payment.id===item);
  p.done=!p.done;
  if(d.closed && !p.done)d.closed=false;
  await persist("debts",target,rec.rev,d,()=>{
    if(el.dataset.day)dayDetail(Number(el.dataset.day));
    else if(el.dataset.history)paymentHistory();
    else detail(target);
  });
 }
}
async function submit(form){
 const f=new FormData(form),type=form.dataset.form;
 if(type==="signup-email"){
   const email=f.get("email").trim();
   const route=await F.signupRoute?.(email);
   if(!form.isConnected || gate!=="choice" || form.elements.email.value.trim()!==email)return;
   gateEmail=email;
   renderGate(route==="login"||route==="register"?route:"manual");
   document.querySelector('#gate input[name="password"]')?.focus();
   return;
 }
 if(type.startsWith("stars-")){await Stars.submit(form);return;}
 if(type.startsWith("regional-")){await RP.submit(form);return;}
 if(type==="delete-debt"){
   await F.deleteDebt(editKey,editRev);
   delete book.debts[editKey];
   dialog.close();render();notice(tr("Запись удалена"));return;
 }
 if(type==="grant-member"){
   const ownerBook=book;
   if(!ownerBook?.manager)return;
   const member=memberPage.find(m=>m.id===editKey);
   if(!member)return;
   const expiry=await F.grantMember(member.id,Number(f.get("years")));
   if(book!==ownerBook)return;
   member.paid_until=expiry;member.active=true;dialog.close();render();
   notice((tr("Полный доступ до")+" ")+accessDate(expiry));return;
 }
 if(type==="reset"){
   await F.requestReset(f.get("email").trim());renderGate("reset-sent");return;
 }
 if(type==="new-password" && gate==="new-password"){
   if(f.get("password")!==f.get("confirm")){hint(tr("Пароли не совпадают."));return;}
   await F.updatePassword(f.get("password"));await workspace();notice(tr("Пароль изменён."));return;
 }
 if(type==="auth"){
  if(gate==="register" && !f.has("legalAccept")){form.reportValidity();return;}
  if(!F.configured){hint(tr("Пока доступен локальный режим. Кнопка находится под формой."));return;}
  const started=await F.authenticate(gate,f.get("email").trim(),f.get("password"));
  if(started){await workspace();}else{renderGate("login");hint(tr("Проверьте почту и подтвердите регистрацию по ссылке."));}return;
 }
 if(type==="month"){const key=f.get("month");if(!book.months[key])await createMonth(key);month=key;dialog.close();render();return;}
 if(["entry","goals","remove-entry"].includes(type)){
  const d=structuredClone(book.months[editKey].data);
  if(type==="goals"){
    const rates=f.getAll("rate");d.goals=f.getAll("goalName").map((name,i)=>({name:name.trim(),rate:Number(rates[i])}));
    if(d.goals.some(g=>!g.name) || d.goals.reduce((s,g)=>s+Math.round(g.rate*100),0)>10000){hint(tr("Введите названия целей. Сумма долей должна быть не больше 100%."));return;}
  }else if(type==="remove-entry"){d.entries=d.entries.filter(e=>e.id!==editItem);}
  else{
    const entry={id:editItem||id(),day:Number(f.get("date").slice(-2)),income:amount(f,"income"),expense:amount(f,"expense"),source:f.get("source").trim(),purpose:f.get("purpose").trim(),done:f.has("done")};
    if(!(entry.income||entry.expense||entry.source||entry.purpose)){hint(tr("Введите сумму или описание записи."));return;}
    const endDate=f.get("endDate");
    if(endDate){
      if(!endDate.startsWith(editKey+'-')||endDate<f.get("date")||Number(endDate.slice(-2))>len(editKey)){hint('Проверьте дату окончания.');return;}
      entry.endDay=Number(endDate.slice(-2));
    }
    const choice=f.get("projectChoice");
    const name=cleanProject(choice?.startsWith("p:")?choice.slice(2):f.get("project"));
    if(choice==="+" && !name){hint(tr("Введите название проекта."));return;}
    if(name){
      entry.project=projectCatalog().get(name.toLowerCase())||name;
      d.projectNames ||= [];
      if(!d.projectNames.some(saved=>saved.toLowerCase()===entry.project.toLowerCase()))d.projectNames.push(entry.project);
    }
    const index=d.entries.findIndex(e=>e.id===entry.id);if(index<0)d.entries.push(entry);else d.entries[index]=entry;
  }
  await persist("months",editKey,editRev,d);return;
 }
 const rec=book.debts[editKey],d=structuredClone(rec?.data||{closed:false,payments:[]});
 if(type==="debt" || type==="recurring"){
  d.remindOnDueDate=f.has("remindOnDueDate");
  for(const p of d.payments){
   if(p.period && !p.dueDate && d.schedule)p.dueDate=F.dueForPeriod(d.schedule,p.period);
   if(p.period && !p.periodAmount && d.schedule)p.periodAmount=d.schedule.amount;
  }
 }
 if(type==="recurring"){
  d.name=f.get("name").trim();
  const firstDate=f.get("firstDate"),monthly=amount(f,"monthly");
  d.eventOnly=rec?Boolean(d.eventOnly):f.get('recordKind')==='event';
  const intervalMonths=Number(f.get('intervalMonths'));
  if(!d.name || !firstDate || !Number.isInteger(intervalMonths)||intervalMonths<(d.eventOnly?0:1)||intervalMonths>12||(!d.eventOnly&&(!Number.isSafeInteger(monthly)||monthly<=0))){hint(tr("Укажите название, сумму и дату первого платежа."));return;}
  d.type="recurring";d.schedule={firstDate,amount:d.eventOnly?0:monthly,intervalMonths};
  const period=firstDate.slice(0,7);
  const reminderPeriod=F.reminderDate(firstDate,d.remindOnDueDate).slice(0,7);
  for(const target of new Set([period,reminderPeriod]))if(!book.months[target])await createMonth(target);
 }else if(type==="debt"){
  d.name=f.get("name").trim();d.principal=amount(f,"principal");d.interest=0;
  if(!d.name){hint(tr("Введите название долга."));return;}
  const firstDate=f.get("firstDate"),monthly=amount(f,"monthly"),term=Number(f.get("term"));
  if(firstDate || monthly || term){
    if(!firstDate || monthly<=0 || !Number.isInteger(term) || term<1 || term>1200){hint(tr("Для графика заполните дату, сумму ежемесячного платежа и срок в месяцах."));return;}
    d.schedule={firstDate,amount:monthly,months:term};
  }else delete d.schedule;
  if(d.closed && F.balance(d)>0){hint(tr("Чтобы увеличить сумму завершённого долга, сначала верните его в активные."));return;}
  if(amount(f,"already"))d.payments.push({id:id(),date:F.dateKey(),openingBalance:true,note:"Погашено до начала учёта",amount:amount(f,"already"),done:true});
 }else if(type==="payment"){
  const p={id:editItem||id(),date:f.get("date"),note:f.get("note").trim(),amount:amount(f,"amount"),done:f.has("done")};
  if(f.get("period")){
    p.period=f.get("period");
    const prior=d.payments.find(old=>old.period===p.period && old.dueDate);
    p.dueDate=prior?.dueDate||F.dueForPeriod(d.schedule,p.period);
    p.periodAmount=prior?.periodAmount||d.schedule?.amount;
  }
  const index=d.payments.findIndex(v=>v.id===p.id);if(index<0)d.payments.push(p);else d.payments[index]=p;
 }else if(type==="remove-payment"){d.payments=d.payments.filter(p=>p.id!==editItem);}
 else if(type==="settle"){d.payments.push({id:id(),date:F.dateKey(),note:tr("Окончательное погашение"),amount:F.balance(d),done:true});d.closed=true;}
 const returnDay=Number(f.get("returnDay"));
 await persist("debts",editKey,editRev,d,type==="settle"?null:()=>returnDay?dayDetail(returnDay):detail(editKey));
}
function lockSubscription(){
 book.paid=false;
 book.trial_active=false;book.access_locked=true;book.months={};
 book.debts={};
 month=book.trial;
 if(dialog.open)dialog.close();
 render();
}
function checkExpiry(){
 if(!book?.paid || F.fullAccess(book))return false;
 lockSubscription();
 notice(tr("Срок подписки закончился"));upgrade();
 return true;
}
async function run(task){
 if(busy)return;busy=true;document.body.classList.add("working");
 try{if(!checkExpiry())await task();}catch(error){
  const message=String(error.message||error);
  if(RP.error(message)){hint(tr(RP.error(message)));}
  else if(message.includes("STALE_VERSION")){
    try{book=await F.load();if(dialog.open)dialog.close();render();notice(tr("Данные изменились в другом окне. Загружена свежая версия. Повторите изменение."));}catch{hint(tr("Не удалось обновить таблицу. Проверьте подключение."));}
  }else if(message.includes("MONTH_LIMIT") || message.includes("SUBSCRIPTION_REQUIRED")){
    lockSubscription();upgrade();
  }else if(message.includes("FORBIDDEN"))hint(tr("У этого аккаунта нет прав на управление участниками."));
  else if(message.includes("st_delete_debt") && /not find|not exist|schema cache/i.test(message))hint(tr("Удаление ещё не подключено. Владельцу сайта нужно выполнить обновлённый setup.sql в Supabase."));
  else if(message.includes("ACCOUNT_UNAVAILABLE"))hint(tr("Доступ к аккаунту изменился. Откройте вкладку «Участники» заново."));
  else if(/invalid login/i.test(message))hint(tr("Проверьте адрес почты и пароль."));
  else if(/email not confirmed/i.test(message))hint(tr("Подтвердите почту по ссылке из письма."));
  else if(/rate limit/i.test(message))hint(tr("Слишком много попыток. Попробуйте ещё раз позже."));
  else hint(tr("Действие не завершено. Проверьте подключение и настройки доступа, затем повторите попытку."));
 }finally{busy=false;document.body.classList.remove("working");}
}
document.addEventListener("click",e=>{
 const date=e.target.closest('input[type="date"][name="firstDate"]');
 if(date&&typeof date.showPicker==='function'){try{date.showPicker();}catch{}return;}
 const el=e.target.closest('[data-action]');if(el){run(()=>handleAction(el));return;}
 const card=e.target.closest('[data-open-debt]');if(card&&!e.target.closest('button,a,input,select,textarea'))run(()=>detail(card.dataset.openDebt));
});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-open-debt]')){e.preventDefault();run(()=>detail(e.target.dataset.openDebt));}});
document.addEventListener("submit",e=>{if(e.target.dataset.form){e.preventDefault();run(()=>submit(e.target));}});
document.addEventListener("change",e=>{
 if(!book||busy)return;
 if(e.target.name==="projectChoice"){
   const input=e.target.form.elements.project;
   const adding=e.target.value==="+";
   input.hidden=input.disabled=!adding;
   input.required=adding;
   if(adding)input.focus();
   return;
 }
 if(e.target.name==="period" && !editItem){
   if(e.target.type==="select-one"){
     const suggested=Number(e.target.selectedOptions[0].dataset.amount);
     if(suggested)e.target.form.elements.amount.value=numberInput(suggested);
   }else if(e.target.value && e.target.validity.valid){
     const period=e.target.value;
     const item=F.installments(book.debts[editKey].data,period,period)[0];
     e.target.form.elements.amount.value=numberInput(item?.amount);
   }
   return;
 }
 if(e.target.id==="years")year=e.target.value;
 else if(e.target.id==="comparison")compare=e.target.value;
 else return;
 render();
});
let dragged=null;
document.addEventListener("dragstart",e=>{const card=e.target.closest("[data-debt]");if(card){dragged=card.dataset.debt;e.dataTransfer.setData("text/plain",dragged);e.dataTransfer.effectAllowed="move";}});
document.addEventListener("dragover",e=>{const lane=e.target.closest("[data-lane]");if(lane&&dragged){e.preventDefault();lane.classList.add("over");}});
document.addEventListener("dragleave",e=>{const lane=e.target.closest("[data-lane]");if(lane && !lane.contains(e.relatedTarget))lane.classList.remove("over");});
document.addEventListener("drop",e=>{const lane=e.target.closest("[data-lane]"),key=dragged;if(lane&&key){e.preventDefault();lane.classList.remove("over");dragged=null;run(()=>moveDebt(key,lane.dataset.lane==="closed"));}});
document.addEventListener("dragend",()=>{dragged=null;document.querySelectorAll(".over").forEach(l=>l.classList.remove("over"));});
function rollover(){
 if(!busy && checkExpiry())return;
 const today=F.dateKey();if(today===lastDate || !book || busy || dialog.open)return;
 const previous=lastDate;
 run(async()=>{if(book.paid && F.monthKey()!==previous.slice(0,7) && month===previous.slice(0,7)){
  if(!book.months[F.monthKey()])await createMonth(F.monthKey());month=F.monthKey();
 }lastDate=today;render();});
}
setInterval(rollover,60000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)rollover();});
async function init(){
 if(!F.configured){document.documentElement.classList.remove('pin-start');try{if(sessionStorage.getItem("st-preview-open")==="1")await workspace(true);}catch{home();}return;}
 try{
   if(siteLocale!==pageLanguage)return;
   const fragment=new URLSearchParams(location.hash.slice(1));
   const recovery=fragment.get("type")==="recovery";
   const failed=fragment.has("error") || new URLSearchParams(location.search).has("error");
   const token=recovery?fragment.get("access_token"):null;
   const candidate=window.pinStartupAccount;
   window.pinStartupAccount=null;
   const early=startupUnlock;
   startupUnlock=null;
   const signedIn=await F.openSession(token);
   if(early && signedIn?.id!==candidate)appLock.cancelStartup();
   if(failed && sessionStorage.getItem("st-google-pending")){
     sessionStorage.removeItem("st-google-pending");home();renderGate("choice");history.replaceState(null,"",location.pathname);notice(tr("Действие не завершено. Проверьте подключение и настройки доступа, затем повторите попытку."));
   }else if(recovery || failed){
     home();
     if(recovery && token && signedIn && !failed)renderGate("new-password");
     else {renderGate("reset");hint(tr("Ссылка недействительна или устарела. Запросите новую."));}
   }else if(signedIn){sessionStorage.removeItem("st-google-pending");await workspace(false,signedIn.id===candidate?early:null);}
   F.observeSession(user=>{if(book && !F.local){home();if(user)run(()=>workspace());}});
 }catch{appLock.cancelStartup();home();$("#gate").insertAdjacentHTML("beforeend",("<p class=\"error\" role=\"alert\">"+tr("Не удалось подключиться к облачной таблице")+".</p>")+button("retry-cloud",tr("Повторить подключение"),"text-btn"));}
 finally{document.documentElement.classList.remove('pin-start','pin-wait');}
}
async function startApp(){
 const root=document.documentElement;
 root.classList.add('session-loading');
 main.setAttribute('aria-busy','true');
 try{await init();}
 finally{
   root.classList.remove('session-loading');
   main.removeAttribute('aria-busy');
 }
}
startApp();

let currencyIsChanging=false;
document.addEventListener('currency-changing',()=>{currencyIsChanging=!!book;if(currencyIsChanging)document.body.classList.add('currency-transition');});
document.addEventListener('currency-changed',()=>{if(!book)return;const delay=currencyIsChanging && !matchMedia('(prefers-reduced-motion: reduce)').matches?220:0;setTimeout(()=>{document.body.classList.remove('currency-transition');render();if(delay){document.body.classList.add('currency-updated');setTimeout(()=>document.body.classList.remove('currency-updated'),340);}currencyIsChanging=false;},delay);});

 document.addEventListener('pointerdown',()=>document.documentElement.classList.add('pointer-navigation'),true);
 document.addEventListener('keydown',e=>{if(e.key==='Tab'||e.key.startsWith('Arrow'))document.documentElement.classList.remove('pointer-navigation');},true);
