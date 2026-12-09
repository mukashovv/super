"use strict";
const Guide = (() => {
 const labels = {
 ru:"Как пользоваться таблицей|Показать|Пропустить|Дальше|Понятно|Это ваша таблица на месяц. Показать, как ей пользоваться?|Нажмите на выделенный день, чтобы открыть записи.|Здесь укажите доход или расход за день.|Из какого проекта пришли деньги? Выберите проект или добавьте новый.|Здесь видны доходы, расходы и итог месяца.|Нажмите плюс, чтобы добавить долг, регулярный платёж или напоминание.|Здесь видно, сколько осталось погасить.|Здесь хранится история платежей.|В этом разделе можно вести долги и регулярные платежи с полным доступом.|Выберите год, чтобы посмотреть его итоги.|Нажмите на месяц в таблице, чтобы открыть его записи.|Здесь можно сравнить выбранный месяц с предыдущим.",
 en:"Table guide|Show me|Skip|Next|Got it|This is your monthly sheet. Take a quick tour?|Tap the highlighted day to open its entries.|Enter income or expenses for the day here.|Which project paid you? Choose a project or add a new one.|See your income, expenses and monthly balance here.|Use the plus to add a debt, recurring payment or reminder.|See how much you still owe here.|Find your payment history here.|Track debts and recurring payments here with full access.|Select a year to see its totals.|Tap a month in the table to open its entries.|Compare the selected month with the previous one here.",
 ky:"Таблицаны колдонуу|Көрсөтүү|Өткөрүү|Кийинки|Түшүнүктүү|Бул сиздин айлык таблицаңыз. Кантип колдонууну көрсөтөлүбү?|Жазууларды ачуу үчүн белгиленген күндү басыңыз.|Бул жерге күндүн кирешесин же чыгашасын жазыңыз.|Акча кайсы долбоордон түштү? Долбоорду тандаңыз же жаңысын кошуңуз.|Бул жерден айдын кирешесин, чыгашасын жана жыйынтыгын көрөсүз.|Карыз, үзгүлтүксүз төлөм же эскертме кошуу үчүн плюсту басыңыз.|Бул жерде төлөй турган калдыгыңыз көрсөтүлөт.|Төлөмдөрдүн тарыхы ушул жерде.|Толук мүмкүнчүлүк менен бул жерде карыздарды жана үзгүлтүксүз төлөмдөрдү көзөмөлдөй аласыз.|Жыйынтыгын көрүү үчүн жылды тандаңыз.|Жазууларды ачуу үчүн айды басыңыз.|Тандалган айды мурунку ай менен салыштырыңыз.",
 kk:"Кестені қолдану|Көрсету|Өткізу|Келесі|Түсінікті|Бұл сіздің айлық кестеңіз. Қалай қолдану керегін көрсетейік пе?|Жазбаларды ашу үшін белгіленген күнді басыңыз.|Күннің кірісін немесе шығысын осында енгізіңіз.|Ақша қай жобадан түсті? Жобаны таңдаңыз немесе жаңасын қосыңыз.|Мұнда айдың кірісі, шығысы және қорытындысы көрсетіледі.|Қарыз, тұрақты төлем немесе еске салғыш қосу үшін плюсті басыңыз.|Мұнда қанша қарыз қалғанын көресіз.|Төлемдер тарихы осында.|Толық қолжетімділікпен мұнда қарыздар мен тұрақты төлемдерді бақылай аласыз.|Қорытындысын көру үшін жылды таңдаңыз.|Жазбаларды ашу үшін айды басыңыз.|Таңдалған айды алдыңғы аймен салыстырыңыз.",
 es:"Guía de la tabla|Mostrar|Omitir|Siguiente|Entendido|Esta es tu hoja mensual. ¿Quieres una visita guiada?|Toca el día resaltado para abrir sus registros.|Introduce aquí los ingresos o gastos del día.|¿De qué proyecto vino el dinero? Elige uno o añade otro.|Aquí ves los ingresos, gastos y saldo del mes.|Pulsa el signo más para añadir una deuda, un pago periódico o un recordatorio.|Aquí ves cuánto queda por pagar.|Consulta aquí el historial de pagos.|Con acceso completo puedes gestionar deudas y pagos periódicos aquí.|Selecciona un año para ver sus totales.|Pulsa un mes de la tabla para abrir sus registros.|Compara el mes seleccionado con el anterior.",
 de:"Tabellenführung|Anzeigen|Überspringen|Weiter|Verstanden|Das ist dein Monatsblatt. Möchtest du eine kurze Einführung?|Tippe auf den markierten Tag, um seine Einträge zu öffnen.|Trage hier Einnahmen oder Ausgaben für den Tag ein.|Aus welchem Projekt stammt das Geld? Wähle ein Projekt oder lege ein neues an.|Hier siehst du Einnahmen, Ausgaben und Monatssaldo.|Über das Plus erfasst du Schulden, regelmäßige Zahlungen oder Erinnerungen.|Hier siehst du den offenen Betrag.|Hier findest du deinen Zahlungsverlauf.|Mit Vollzugriff verwaltest du hier Schulden und regelmäßige Zahlungen.|Wähle ein Jahr für die Jahresübersicht.|Tippe in der Tabelle auf einen Monat, um seine Einträge zu öffnen.|Vergleiche den gewählten Monat mit dem Vormonat.",
 "pt-BR":"Guia da tabela|Mostrar|Pular|Avançar|Entendi|Esta é sua planilha mensal. Quer fazer um tour rápido?|Toque no dia destacado para abrir os lançamentos.|Registre aqui as receitas ou despesas do dia.|De qual projeto veio o dinheiro? Escolha um projeto ou crie outro.|Veja aqui receitas, despesas e saldo do mês.|Use o sinal de mais para adicionar uma dívida, um pagamento recorrente ou um lembrete.|Veja aqui quanto falta pagar.|Consulte aqui o histórico de pagamentos.|Com acesso completo, você acompanha dívidas e pagamentos recorrentes aqui.|Escolha um ano para ver os totais.|Toque em um mês na tabela para abrir os lançamentos.|Compare o mês selecionado com o anterior.",
 fr:"Guide du tableau|Voir|Passer|Suivant|Compris|Voici votre feuille mensuelle. Voulez-vous une visite guidée ?|Touchez le jour en surbrillance pour ouvrir ses écritures.|Saisissez ici les revenus ou les dépenses du jour.|De quel projet vient cet argent ? Choisissez un projet ou ajoutez-en un.|Retrouvez ici les revenus, les dépenses et le solde du mois.|Utilisez le plus pour ajouter une dette, un paiement récurrent ou un rappel.|Consultez ici le montant restant à rembourser.|Retrouvez ici votre historique de paiements.|Avec l’accès complet, vous pouvez suivre ici vos dettes et paiements récurrents.|Sélectionnez une année pour consulter son bilan.|Touchez un mois du tableau pour ouvrir ses écritures.|Comparez le mois choisi au mois précédent.",
 tr:"Tablo rehberi|Göster|Atla|İleri|Anladım|Bu sizin aylık tablonuz. Kısa bir tur ister misiniz?|Kayıtları açmak için vurgulanan güne dokunun.|Günün gelir veya giderini buraya girin.|Para hangi projeden geldi? Bir proje seçin veya yenisini ekleyin.|Ayın gelirini, giderini ve bakiyesini burada görün.|Borç, düzenli ödeme veya hatırlatıcı eklemek için artıya dokunun.|Kalan borcu burada görebilirsiniz.|Ödeme geçmişiniz burada.|Tam erişimle borçlarınızı ve düzenli ödemelerinizi burada takip edebilirsiniz.|Toplamları görmek için bir yıl seçin.|Kayıtları açmak için tabloda bir aya dokunun.|Seçili ayı önceki ayla karşılaştırın.",
 id:"Panduan tabel|Tampilkan|Lewati|Lanjut|Mengerti|Ini lembar bulanan Anda. Mau melihat panduan singkat?|Ketuk hari yang disorot untuk membuka catatannya.|Masukkan pemasukan atau pengeluaran hari itu di sini.|Dari proyek mana uang ini berasal? Pilih proyek atau tambahkan yang baru.|Lihat pemasukan, pengeluaran, dan saldo bulanan di sini.|Ketuk tanda tambah untuk menambahkan utang, pembayaran rutin, atau pengingat.|Lihat sisa utang di sini.|Lihat riwayat pembayaran di sini.|Dengan akses penuh, Anda bisa melacak utang dan pembayaran rutin di sini.|Pilih tahun untuk melihat totalnya.|Ketuk bulan pada tabel untuk membuka catatannya.|Bandingkan bulan terpilih dengan bulan sebelumnya.",
 ja:"使い方ガイド|見る|スキップ|次へ|完了|こちらは月ごとの表です。使い方を見てみますか？|強調表示された日をタップすると、その日の記録が開きます。|ここにその日の収入や支出を入力します。|どのプロジェクトからの収入ですか？一覧から選ぶか、新しく追加してください。|ここで月の収入・支出・収支を確認できます。|プラスを押すと、借入・定期支払い・リマインダーを追加できます。|ここで返済残高を確認できます。|ここで支払い履歴を確認できます。|フルアクセスでは借入と定期支払いをここで管理できます。|年を選ぶと年間の合計を確認できます。|表の月をタップすると、その月の記録が開きます。|選択した月と前月を比較できます。"
 };
 const t=(labels[siteLocale]||labels.en).split('|');
 const steps={
  welcome:['#month-picker',5,'wave'],day:['.sheet-day.is-today, .sheet-day[data-guide-day]',6,'point'],
  amount:['[data-form="entry"] .pair',7,'point'],project:['.source-project',8,'point'],
  totals:['.sheet-totals',9,'happy'],debt:['.debt-add summary',10,'wave'],
  balance:['.stats',11,'point'],history:['[data-action="payment-history"]',12,'happy'],
  locked:['.content .panel p',13,'wave'],year:['#years',14,'wave'],
  months:['[data-action="jump-month"]',15,'point'],compare:['#comparison',16,'happy']
 };
 let section='',step='',target,card;
 const seen=new Set();
 const key=()=> 'supertable.guide.1.'+(F.local?'local':F.userId)+'.'+section;
 function visited(){try{return seen.has(key())||localStorage.getItem(key())==='1';}catch{return seen.has(key());}}
 function remember(){seen.add(key());try{localStorage.setItem(key(),'1');}catch{}}
 function clear(){target?.classList.remove('guide-target');card?.remove();target=card=null;}
 function stop(){clear();step='';}
 function reset(){stop();section='';}
 function position(){
  if(!card||dialog.contains(card))return;
  const r=target.getBoundingClientRect(),w=card.offsetWidth,h=card.offsetHeight;
  const left=Math.max(10,Math.min(innerWidth-w-10,r.left));
  const navTop=main.querySelector('.tabs')?.getBoundingClientRect().top;
  const mobileBottom=navTop>innerHeight/2?Math.min(navTop,innerHeight):innerHeight;
  const y=innerWidth<620?mobileBottom-h-10:r.bottom+h+18<innerHeight?r.bottom+8:r.top-h-8;
  card.style.left=left+'px';card.style.top=Math.max(8,Math.min(innerHeight-h-8,y))+'px';
 }
 function show(name,focus=false){
  clear();step=name;
  if(name==='waiting'){body.querySelector('[name=projectChoice]')?.focus({preventScroll:true});return;}
  if(name==='day'&&!main.querySelector('.is-today'))main.querySelector('.sheet-day')?.setAttribute('data-guide-day','');
  const [selector,msg,emotion]=steps[name];
  const inside=name==='amount'||name==='project';
  target=(inside?body:main).querySelector(selector);
  if(!target){stop();return;}
  target.classList.add('guide-target');
  card=document.createElement('aside');card.className='guide-tip guide-'+emotion;
  card.setAttribute('aria-label',t[0]);
  const p=document.createElement('p');p.setAttribute('role','status');p.textContent=t[msg];card.append(p);
  const add=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=t[label];b.onclick=fn;card.append(b);};
  const next={welcome:'day',amount:'project',project:'waiting',debt:'balance',balance:'history',year:'months',months:'compare'}[name];
  if(next)add(name==='welcome'?1:name==='project'?4:3,()=>show(next,true));
  add(next||name==='day'?2:4,()=>{remember();stop();});
  if(inside){
   const field=target.closest('.entry-source')||target;
   field.after(card);
  }else document.body.append(card);
  if(name!=='welcome')target.scrollIntoView({block:'center',behavior:'instant'});
  position();
  if(focus)(name==='day'?target:card?.querySelector('button'))?.focus({preventScroll:true});
 }
 function begin(force=false){
  if(!force&&visited())return;
  if(!force && section==='month'&&Object.values(book.months).some(r=>r.data.entries.length)){remember();return;}
  remember();show(section==='month'?'welcome':section==='year'?'year':F.fullAccess(book)?'debt':'locked');
 }
 function sync(){
  if(!book||book.access_locked||!['month','year','debts'].includes(view)){reset();return;}
  if(view!==section){stop();section=view;begin();}
  else if(step&&!dialog.open)show(step);
 }
 function replay(){if(!book||book.access_locked)return;if(view==='members'){view='month';render();}section=view;begin(true);}
 function editor(){if(step==='day')show('amount');}
 function closed(){if(!dialog.open&&['amount','project','waiting'].includes(step))show('totals');}
 window.addEventListener('resize',position);
 window.addEventListener('scroll',position,true);
 return {sync,reset,replay,editor,closed,label:t[0]};
})();
