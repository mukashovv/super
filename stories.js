// Loaded after the workbook is usable. Only the active account owns the viewer.
const labels={
 ru:["Истории","Закрыть","Назад","Далее"],ky:["Окуялар","Жабуу","Артка","Кийинки"],
 kk:["Оқиғалар","Жабу","Артқа","Келесі"],es:["Historias","Cerrar","Anterior","Siguiente"],
 fr:["Stories","Fermer","Précédent","Suivant"],de:["Storys","Schließen","Zurück","Weiter"],
 "pt-BR":["Stories","Fechar","Anterior","Próximo"],tr:["Hikâyeler","Kapat","Önceki","Sonraki"],
 id:["Cerita","Tutup","Sebelumnya","Berikutnya"],ja:["ストーリー","閉じる","前へ","次へ"],
 en:["Stories","Close","Previous","Next"]
};
const [title,closeLabel,prevLabel,nextLabel]=labels[siteLocale]||labels.en;
const themes={graphite:"Graphite",lime:"Lime",glass:"Liquid Glass",editorial:"Editorial",number:"Big Number",paper:"Paper",aurora:"Aurora",statement:"Statement"};
const states={draft:"Черновик",scheduled:"Запланировано",live:"В эфире",expired:"Архив",removed:"Снято"};
const sheet=document.createElement("link");
sheet.rel="stylesheet";
sheet.href="./stories.css?v=3";
document.head.append(sheet);
function node(tag,cls,text){
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(text!=null)el.textContent=text;
 return el;
}
function btn(label,fn,cls="secondary"){
 const b=node("button",cls,label);b.type="button";b.onclick=fn;return b;
}
function popup(cls,name){
 const d=node("dialog",cls);
 d.setAttribute("aria-label",name);
 d.addEventListener("close",()=>d.remove(),{once:true});
 document.body.append(d);
 return d;
}
function cross(d){
 const b=btn("×",()=>d.close(),"st-cross");b.setAttribute("aria-label",closeLabel);return b;
}
function paint(card,item,preview=false){
 card.className="st-card st-"+(Object.hasOwn(themes,item.theme)?item.theme:"graphite");
 const content=node("div","st-copy");
 if(item.kicker)content.append(node("small","",item.kicker));
 const h=node("h2"),words=item.headline.trim().split(/\s+/);
 const selection=item.theme==="statement" && item.headline.match(/\*\*([^*]+)\*\*/);
 const number=item.theme==="number" && item.headline.match(/\d+(?:[.,]\d+)?%?/);
 if(selection){
   const start=selection.index;
   h.append(item.headline.slice(0,start),node("em","",selection[1]),item.headline.slice(start+selection[0].length));
 }else if(number){
   const digits=node("em","st-figure",number[0]);
   digits.style.fontSize=Math.min(5.4,10.3/number[0].length)+"em";
   h.append(item.headline.slice(0,number.index).trim(),digits,item.headline.slice(number.index+number[0].length).trim());
 }else{
   const accent=words.pop();
   h.append(words.length?words.join(" ")+" ":"",node("em","",accent));
 }
 if(item.headline.length>30)h.className="st-long";
 content.append(h);
 if(item.copy)content.append(node("p","",item.copy));
 if(!number){
   const motif=node("div","st-motif");
   motif.setAttribute("aria-hidden","true");
   const cells=node("div","st-cells");
   for(const height of [2,3,2,4,3,5,6]){
     const column=node("span");
     column.style.setProperty("--steps",height);
     cells.append(column);
   }
   motif.append(cells);content.append(motif);
 }
 if(item.caption && item.href){
   const link=node(preview?"span":"a","st-cta",item.caption+" ↗");
   if(!preview && /^https:\/\//i.test(item.href)){
     link.href=item.href;link.target="_blank";link.rel="noopener noreferrer";
   }
   content.append(link);
 }
 card.replaceChildren(content);

}
function fit(card){
 const copy=card.firstElementChild;
 if(!copy||!card.clientHeight)return;
 const heading=copy.querySelector("h2");
 heading.style.overflowWrap="normal";
 copy.classList.remove("st-tight");
 copy.style.fontSize="";
 if(copy.scrollHeight>copy.clientHeight+1)copy.classList.add("st-tight");
 let size=parseFloat(getComputedStyle(copy).fontSize);
 while((copy.scrollHeight>copy.clientHeight+1 || copy.scrollWidth>copy.clientWidth+1 || heading.scrollWidth>heading.clientWidth+1) && size>card.clientWidth*.05){
   size-=2;copy.style.fontSize=size+"px";
 }
 heading.style.overflowWrap="";
}
export function startStories(user){
 let items=[],offset=0,stopped=false,seq=0,viewer,editor,timer;
 const brand=document.querySelector(".mast .brand"),img=brand.querySelector("img");
 const trigger=node("button","st-ring");trigger.type="button";trigger.setAttribute("aria-label",title);
 // Keep the original home link on the name and the original image in the header.
 const wrap=node("div","st-brand");
 const active=()=>!stopped && Finance.userId===user && !Finance.local;
 const locked=()=>document.documentElement.classList.contains("pin-locked");
 const now=()=>Date.now()+offset;
 const api=(op,data)=>Finance.stories(op,data);
 function restore(){
   if(wrap.isConnected){brand.prepend(img);wrap.replaceWith(brand);}
 }
 function update(){
   items=items.filter(i=>Date.parse(i.expires)>now());
   if(!items.length){restore();return;}
   if(!wrap.isConnected){
     brand.replaceWith(wrap);trigger.append(img);wrap.append(trigger,brand);
   }
   trigger.classList.toggle("st-read",items.every(i=>i.seen));
 }
 async function refresh(){
   clearTimeout(timer);timer=null;
   if(!active()||document.hidden||locked())return;
   const request=++seq;
   try{
     const feed=await api("feed",{locale:siteLocale});
     if(!active()||request!==seq)return;
     offset=Date.parse(feed.clock)-Date.now();
     items=feed.items;
   }catch{/* A network error must not block the table. */}
   if(!active()||request!==seq)return;
   update();
   const delay=Math.min(300000,...items.map(i=>Date.parse(i.expires)-now()));
   timer=setTimeout(()=>{update();refresh();},Math.max(500,delay));
 }
 function openStory(preview){
   if(!active()||locked()||viewer?.open)return;
   update();
   const queue=preview?[preview]:items.slice();
   if(!queue.length)return;
   const d=viewer=popup("st-view",title);
   const card=node("div"),bars=node("div","st-bars");
   for(const i of queue)bars.append(node("span"));
   let index=preview?0:Math.max(0,queue.findIndex(i=>!i.seen)),frame,last,elapsed,duration,held;
   const prev=btn("",()=>go(-1),"st-prev"),next=btn("",()=>go(1),"st-next");
   prev.setAttribute("aria-label",prevLabel);next.setAttribute("aria-label",nextLabel);
   d.append(card,bars,prev,next,cross(d));
   function go(dir){
     if(index===0&&dir<0)dir=0;
     index+=dir;
     while(index<queue.length && !preview && Date.parse(queue[index].expires)<=now())index++;
     if(index>=queue.length){d.close();return;}
     const item=queue[index];
     elapsed=0;last=performance.now();
     duration=Math.max(6500,(item.headline.length+item.copy.length)*90);
     paint(card,item,!!preview);fit(card);
     Array.from(bars.children).forEach((bar,n)=>bar.style.setProperty("--fill",n<index?"100%":"0%"));
     if(!preview && !item.seen){
       item.seen=true;update();
       api("seen",{id:item.id,locale:siteLocale}).catch(()=>{item.seen=false;if(active())update();});
     }
   }
   function tick(t){
     if(!d.open)return;
     if(!preview){
       if(!held&&!document.hidden&&document.hasFocus())elapsed+=Math.max(0,Math.min(t-last,150));
       bars.children[index].style.setProperty("--fill",Math.min(100,elapsed/duration*100)+"%");
       if(elapsed>=duration||Date.parse(queue[index].expires)<=now())go(1);
     }
     last=t;if(d.open)frame=requestAnimationFrame(tick);
   }
   for(const b of [prev,next]){
     b.onpointerdown=e=>{held=performance.now();b.setPointerCapture(e.pointerId);};
     b.onpointerup=()=>{const long=performance.now()-held>220;held=0;b.dataset.pause=long?"1":"";};
     b.onpointercancel=()=>{held=0;};
     b.addEventListener("click",e=>{if(e.detail&&b.dataset.pause)e.stopImmediatePropagation();b.dataset.pause="";},true);
     b.oncontextmenu=e=>e.preventDefault();
   }
   d.onkeydown=e=>{
     if(e.key==="ArrowRight")go(1);
     if(e.key==="ArrowLeft")go(-1);
   };
   d.onclick=e=>{if(e.target===d)d.close();};
   const observer=new ResizeObserver(()=>fit(card));
   d.addEventListener("close",()=>{cancelAnimationFrame(frame);observer.disconnect();});
   d.showModal();go(0);observer.observe(card);
   if(!preview && d.open)frame=requestAnimationFrame(tick);
 }
 trigger.onclick=()=>openStory(null);
 function manage(){
   if(!active()||locked()||editor?.open)return;
   const d=editor=popup("st-editor","Истории");
   const header=node("div","st-head"),area=node("div"),error=node("p","error");
   error.setAttribute("role","alert");
   header.append(node("h2","","Истории"),cross(d));d.append(header,error,area);d.showModal();
   let pending=false;
   async function perform(fn){
     if(pending||!active()||locked())return;
     pending=true;error.textContent="";area.inert=true;
     try{await fn();}
     catch(e){error.textContent=e.message.includes("STALE")?"История уже изменилась. Откройте её заново.":"Не удалось выполнить действие. Проверьте соединение, ссылку и дату.";d.scrollTop=0;}
     finally{pending=false;area.inert=false;}
   }
   async function list(){
     const rows=await api("list");
     if(!active()||!d.open)return;
     area.replaceChildren(btn("+ Создать историю",()=>edit({}),"primary"));
     area.append(node("p","muted","Публикация видна 24 часа. Просмотры считаются по уникальным аккаунтам."));
     for(const item of rows){
       const row=node("div","st-row"),actions=node("div","st-actions");
       const date=item.starts_at?" · "+new Date(item.starts_at).toLocaleString():"";
       row.append(node("small","muted",states[item.state]+" · "+(languages[item.locale]||"Все языки")+date+" · "+item.views+" просм."),node("strong","",item.headline));
       actions.append(btn("Просмотр",()=>openStory(item)));
       const editable=["scheduled","draft"].includes(item.state);
       actions.append(btn(editable?"Изменить":"Повторить",()=>edit(editable?item:{...item,id:null,starts_at:null})));
       if(!["removed","expired"].includes(item.state))actions.append(btn(item.state==="live"?"Снять":"В архив",()=>{
         if(confirm("Убрать историю в архив?"))perform(async()=>{await api("withdraw",{id:item.id});refresh();await list();});
       }));
       row.append(actions);area.append(row);
     }
     d.scrollTop=0;
   }
   function edit(item){
     error.textContent="";
     const form=node("form","st-form"),card=node("div"),box=node("div","st-preview"),fields=node("div","st-fields");
     box.append(card);form.append(box,fields);
     function field(name,label,max,options){
       const input=node(options?"select":name==="copy"?"textarea":"input");
       input.name=name;
       if(options)for(const [k,v] of Object.entries(options))input.add(new Option(v,k));
       if(max)input.maxLength=max;
       if(item[name])input.value=item[name];
       const l=node("label","",label);l.append(input);fields.append(l);return input;
     }
     const lang=field("locale","Язык",0,{...languages,"*":"Все языки"});
     lang.value=item.locale||siteLocale;
     const palette=node("fieldset","st-palette");
     palette.append(node("legend","","Оформление"));
     const selected=Object.hasOwn(themes,item.theme)?item.theme:"graphite";
     for(const [key,name] of Object.entries(themes)){
       const choice=node("label"),radio=node("input"),sample=node("span","st-"+key,key==="number"?"365":"Аа");
       radio.type="radio";radio.name="theme";radio.value=key;radio.checked=key===selected;
       sample.setAttribute("aria-hidden","true");
       choice.append(radio,sample,name);palette.append(choice);
     }
     fields.append(palette);
     field("kicker","Рубрика",26);
     const headline=field("headline","Заголовок",60);
     headline.required=true;
     const hint=node("small","st-hint");
     hint.id="st-heading-hint";headline.setAttribute("aria-describedby",hint.id);headline.parentElement.after(hint);
     field("copy","Текст",150);
     const caption=field("caption","Подпись кнопки",28);
     const href=field("href","Ссылка кнопки (https://)",500);href.type="url";
     const date=field("start","Отложить до (местное время)");date.type="datetime-local";
     if(item.starts_at){
       const t=new Date(item.starts_at);
       date.value=new Date(+t-t.getTimezoneOffset()*60000).toISOString().slice(0,16);
     }
     function read(){
       const data={id:item.id,updated_at:item.updated_at};
       for(const [key,value] of new FormData(form))data[key]=value.trim();
       return data;
     }
     function draw(){
       const data=read();data.headline||="Заголовок";
       hint.textContent=data.theme==="statement"?"Выделите слово двойными звёздочками, например «Ты заслуживаешь **больше.**». По умолчанию выделено последнее слово.":data.theme==="number"?"Первое число станет крупным. Например, «365 дней. 365 возможностей.»":"";
       hint.hidden=!hint.textContent;
       paint(card,data,true);fit(card);
       caption.required=!!data.href;href.required=!!data.caption;
       form.elements.headline.setCustomValidity(form.elements.headline.value.trim()?"":"Введите заголовок");
       date.setCustomValidity("");
       publish.textContent=date.value?"Запланировать":"Опубликовать";
     }
     function save(draft){
       draw();
       if(!form.reportValidity())return;
       const data=read();
       if(data.start&&!draft){
         if(!(Date.parse(data.start)>Date.now())){date.setCustomValidity("Выберите будущее время");date.reportValidity();return;}
         data.start=new Date(data.start).toISOString();
       }
       if(!draft && !confirm((data.start?"Запланировать":"Опубликовать")+" историю на 24 часа? "+(languages[data.locale]||"Все языки")))return;
       perform(async()=>{await api(draft?"draft":data.start?"schedule":"publish",data);refresh();await list();});
     }
     const publish=btn("",()=>save(false),"primary"),actions=node("div","st-actions");
     actions.append(btn("Назад",()=>perform(list)),btn("Просмотр",()=>openStory(read())),btn("В черновики",()=>save(true)),publish);
     form.onsubmit=e=>e.preventDefault();form.oninput=draw;
     area.replaceChildren(form,actions);d.scrollTop=0;draw();
   }
   perform(list);
 }
 function close(){viewer?.close();editor?.close();}
 function resume(){if(!document.hidden)refresh();}
 let wasLocked=locked();
 const lockObserver=new MutationObserver(()=>{
   if(locked()===wasLocked)return;
   wasLocked=locked();
   if(wasLocked)close();else refresh();
 });
 lockObserver.observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
 document.addEventListener("visibilitychange",resume);
 refresh();
 return {manage,stop(){
   stopped=true;clearTimeout(timer);lockObserver.disconnect();document.removeEventListener("visibilitychange",resume);close();restore();
 }};
}
