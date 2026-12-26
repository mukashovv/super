"use strict";
const Finance = (() => {
  const config = window.SUPER_TABLE_CONFIG;
  const localKey = "super-table.preview.v1";
  let client, account, local;
  const pad = n => String(n).padStart(2, "0");
  function monthKey(date = new Date()) { return date.getFullYear() + "-" + pad(date.getMonth() + 1); }
  function dateKey(date = new Date()) { return monthKey(date) + "-" + pad(date.getDate()); }
  function dateOf(key) { const [y,m] = key.split("-").map(Number); return new Date(y,m-1,1,12); }
  function nextMonth(key, offset) { const d=dateOf(key); d.setMonth(d.getMonth()+offset); return monthKey(d); }
  function emptyMonth(goals) {
    return { entries: [], goals: goals || [{name:tr("Подушка"), rate:20}] };
  }
  function totals(data) {
    const sums = {income:0,expense:0,net:0};
    for (const entry of data.entries) { sums.income += entry.income; sums.expense += entry.expense; }
    sums.net = sums.income - sums.expense;
    return sums;
  }
  function allocated(net,rate) { return Math.round(net * rate / 100); }
  function balance(debt) {
    return debt.principal + debt.interest - debt.payments.reduce((sum,p) => sum + (p.done ? p.amount : 0),0);
  }
  function dueForPeriod(plan, period) {
    if (!plan || !period) return "";
    const date = dateOf(period);
    date.setMonth(date.getMonth()+1,0);
    date.setDate(Math.min(date.getDate(), Number(plan.firstDate.slice(-2))));
    return dateKey(date);
  }
  function reminderDate(dueDate, sameDay=false) {
    if(sameDay)return dueDate;
    const date = dateOf(dueDate);
    date.setDate(Number(dueDate.slice(-2))-4);
    return dateKey(date);
  }
  function installments(debt, from, through) {
    const plan = debt.schedule;
    const recurring = debt.type === "recurring";
    let remaining = recurring ? Infinity : balance(debt);
    if (!plan || debt.closed || remaining <= 0) return [];
    const paid = new Map();
    const periodAmounts = new Map();
    for (const payment of debt.payments) {
      if (payment.done && payment.period) paid.set(payment.period, (paid.get(payment.period) || 0) + payment.amount);
      if (payment.period && payment.periodAmount) periodAmounts.set(payment.period,payment.periodAmount);
    }
    const firstPeriod = plan.firstDate.slice(0,7);
    if(debt.eventOnly && plan.intervalMonths===0){
      if((from && firstPeriod<from)||(through && firstPeriod>through))return [];
      return [{period:firstPeriod,dueDate:plan.firstDate,reminder:reminderDate(plan.firstDate,debt.remindOnDueDate),amount:0}];
    }
    const interval = recurring && Number.isInteger(plan.intervalMonths) && plan.intervalMonths>=1 && plan.intervalMonths<=12 ? plan.intervalMonths : 1;
    const start = dateOf(firstPeriod);
    if (recurring && from && from > firstPeriod) {
      const target = dateOf(from);
      const distance = (target.getFullYear()-start.getFullYear())*12 + target.getMonth()-start.getMonth();
      start.setMonth(start.getMonth()+Math.ceil(distance/interval)*interval);
    }
    if (recurring && !through) {
      let latest = monthKey();
      for (const period of paid.keys()) if (period > latest) latest = period;
      through = nextMonth(latest > firstPeriod ? latest : firstPeriod, interval);
    }
    const items = [];
    for (let i = 0; (recurring || i < plan.months) && remaining > 0; i++) {
      const due = new Date(start.getFullYear(), start.getMonth() + i*interval, 1, 12);
      const period = monthKey(due);
      if (recurring && (due.getFullYear() > 9999 || period > through)) break;
      const amount = Math.min(remaining, (periodAmounts.get(period) || plan.amount) - (paid.get(period) || 0));
      if (amount <= 0 && !debt.eventOnly) continue;
      const dueDate = dueForPeriod(plan,period);
      items.push({period, dueDate, reminder:reminderDate(dueDate,debt.remindOnDueDate), amount});
      remaining -= amount;
    }
    return items;
  }
  function calendarPayments(debt, month) {
    const items = new Map();
    for (const item of installments(debt,month,nextMonth(month,1))) {
      items.set(item.period,{...item,payments:[],paid:0});
    }
    for (const payment of debt.payments) {
      // Off-schedule transactions belong to the ledger, not to a second calendar day.
      if (!payment.period && (debt.schedule || payment.openingBalance || payment.note==="Погашено до начала учёта")) continue;
      const key = payment.period || payment.id;
      const dueDate = payment.dueDate || dueForPeriod(debt.schedule,payment.period);
      const reminder = dueDate ? reminderDate(dueDate,debt.remindOnDueDate) : payment.date;
      let item = items.get(key);
      if (!item) {
        if (!reminder.startsWith(month+"-")) continue;
        item = {period:payment.period,dueDate,reminder,amount:0,payments:[],paid:0};
        items.set(key,item);
      }
      if (!item.payments.length) {
        item.dueDate = dueDate;
        item.reminder = reminder;
      }
      item.payments.push(payment);
      if (payment.done) item.paid += payment.amount;
    }
    return [...items.values()].filter(item=>item.reminder.startsWith(month+"-"))
      .map(item=>({...item,done:item.amount===0 && item.paid>0}));
  }
  function readLocal() { const raw=localStorage.getItem(localKey); return raw ? JSON.parse(raw) : null; }
  function fullAccess(book) {
    return Boolean(book?.paid && (!book.paid_until || Date.parse(book.paid_until)>Date.now()));
  }
  function visibleBook(book) {
    return book && !fullAccess(book) ? {...book,paid:false,trial_active:false,access_locked:true,months:{},debts:{}} : book;
  }
  function startLocal() {
    local = true; account = null;
    let book = readLocal();
    if (!book) {
      book = {paid:false,trial:monthKey(),months:{},debts:{}};
      book.months[book.trial]={rev:1,data:emptyMonth()};
      localStorage.setItem(localKey,JSON.stringify(book));
    }
    if(!book.trial_until){const end=new Date();
      const day=end.getUTCDate();
      end.setUTCMonth(end.getUTCMonth()+2,0);
      end.setUTCDate(Math.min(day,end.getUTCDate()));
      book.trial_until=end.toISOString();book.paid_until=book.trial_until;book.paid=true;book.trial_active=true;localStorage.setItem(localKey,JSON.stringify(book));}
    return visibleBook(book);
  }
  const configured = Boolean(config.supabaseUrl && config.supabasePublishableKey);
  let connecting;
  function connect() {
    if (!connecting) connecting = createConnection().catch(error => {
      connecting = null;
      throw error;
    });
    return connecting;
  }
  // Start restoring auth while the remaining deferred UI scripts load.
  if (configured && siteLocale === pageLanguage) {
    const link = document.createElement("link");
    link.rel = "preconnect";
    link.crossOrigin = "anonymous";
    link.href = config.supabaseUrl;
    document.head.append(link);
    connect().catch(() => {});
  }
  async function createConnection() {
    if (!client) {
      const {createClient}=await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/+esm");
      client=createClient(config.supabaseUrl, config.supabasePublishableKey, {auth:{storageKey:"super-table.auth.v1"}});
    }
    return client;
  }
  async function rpc(name, params) {
    const {data,error}=await client.rpc(name,params);
    if(error) throw new Error(error.message);
    return data;
  }
  async function load() { return visibleBook(local ? readLocal() : await rpc("st_book",{p_month:monthKey()})); }
  async function openSession(recoveryToken) {
    await connect();
    const {data,error}=await client.auth.getSession();
    if(error) throw error;
    account=data.session?.user || null;
    local=false;
    if(recoveryToken && data.session?.access_token!==recoveryToken)return null;
    return account;
  }
  function observeSession(fn) { client.auth.onAuthStateChange((event,session)=>{
    const changed = account?.id !== session?.user?.id;
    account=session?.user || null;
    if(changed && !local) setTimeout(()=>fn(account),0);
  }); }
  async function signupRoute(email) {
    if(!configured)return "manual";
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),5000);
    try {
      const api=await connect();
      const {data,error}=await api.rpc("st_signup_route",{p_email:email}).abortSignal(controller.signal);
      return error?"manual":data;
    } catch { return "manual"; }
    finally { clearTimeout(timeout); }
  }
  async function authenticate(mode,email,password) {
    await connect();
    const result=mode==="login" ? await client.auth.signInWithPassword({email,password}) :
      await client.auth.signUp({email,password,options:{data:{legal_version:"2026-11-23",legal_language:legalLocale},emailRedirectTo:new URL("./",location.href).href}});
    if(result.error) throw result.error;
    account=result.data.session?.user || null; local=false;
    return Boolean(account);
  }
  async function signInWithGoogle() {
    const api=await connect();
    const redirectTo=new URL(location.pathname,location.origin).href;
    sessionStorage.setItem("st-google-pending","1");
    const {error}=await api.auth.signInWithOAuth({provider:"google",options:{redirectTo}});
    if(error){sessionStorage.removeItem("st-google-pending");throw error;}
  }
  async function requestReset(email) {
    const api=await connect();
    const {error}=await api.auth.resetPasswordForEmail(email,{redirectTo:new URL("./",location.href).href});
    if(error)throw error;
  }
  async function updatePassword(password) {
    const {error}=await client.auth.updateUser({password});
    if(error)throw error;
  }
  async function leave() {
    if (!local && client) { const {error}=await client.auth.signOut({scope:"local"}); if(error) throw error; }
    local=false; account=null;
  }
  async function save(kind,key,rev,data) {
    if(!local) return rpc("st_save",{p_kind:kind,p_key:key,p_revision:rev,p_data:data});
    const write = () => {
      const b=readLocal();
      if(kind==="debts" && !fullAccess(b)) throw new Error("SUBSCRIPTION_REQUIRED");
      if(!fullAccess(b)) throw new Error("SUBSCRIPTION_REQUIRED");
      if((b[kind][key]?.rev || 0)!==rev) throw new Error("STALE_VERSION");
      const record={rev:rev+1,data};
      b[kind][key]=record;
      localStorage.setItem(localKey,JSON.stringify(b));
      return record;
    };
    return navigator.locks ? navigator.locks.request(localKey,write) : write();
  }
  async function members(offset){return rpc("st_members_activity",{p_offset:offset});}
  async function deleteDebt(key, rev) {
    if (!local) return rpc("st_delete_debt", {p_key:key, p_revision:rev});
    const write = () => {
      const b = readLocal();
      if (!fullAccess(b)) throw new Error("SUBSCRIPTION_REQUIRED");
      if (b.debts[key]?.rev !== rev) throw new Error("STALE_VERSION");
      delete b.debts[key];
      localStorage.setItem(localKey, JSON.stringify(b));
    };
    return navigator.locks ? navigator.locks.request(localKey, write) : write();
  }
  async function grantMember(member,years){return rpc("st_grant_member",{p_member:member,p_years:years});}
  async function finikCheckout(months,lang) {
    const api=await connect();
    const {data,error}=await api.functions.invoke("finik-checkout",{body:{months,lang}});
    if(error || !data?.url) throw Error("FINIK_UNAVAILABLE");
    return data.url;
  }
  return {signupRoute,stories:(op,payload={})=>rpc("st_stories",{op,payload}),finikCheckout,loyalty:async(name,args={})=>{await connect();return rpc("st_loyalty_"+name,args);}, regional:async(name,args={})=>{await connect();return rpc("st_regional_"+name,args);}, claimAccessNotice:()=>rpc("st_claim_access_notice",{}), configured, requestReset, updatePassword, fullAccess, members, grantMember, startLocal, load, openSession, observeSession, authenticate, signInWithGoogle, leave, save, deleteDebt,
    monthKey,dateKey,dateOf,nextMonth,emptyMonth,totals,allocated,balance,installments,calendarPayments,dueForPeriod,reminderDate,
    get local(){return local;},get userId(){return account?.id;},get email(){return account?.email || "";}};
})();
