"use strict";
const languages = {ru:"Русский",ky:"Кыргызча",en:"English",kk:"Қазақша",es:"Español",de:"Deutsch","pt-BR":"Português (Brasil)",fr:"Français",tr:"Türkçe",id:"Bahasa Indonesia",ja:"日本語"};
function supportedLocale(tag) {
  const base = String(tag || "").toLowerCase().split("-")[0];
  return Object.keys(languages).find(key => key.split("-")[0] === base);
}
const currentUrl = new URL(location.href);
let savedLanguage;
try { savedLanguage = localStorage.getItem("supertable.language"); } catch {}
const pageLanguage = document.documentElement.lang;
// The Russian root is also the neutral entry point. Explicit links still win.
const requestedLanguage=supportedLocale(currentUrl.searchParams.get("lang"));
const linkedLanguage=/\/index-[a-z-]+\.html$/i.test(currentUrl.pathname) ? supportedLocale(pageLanguage) : undefined;
const browserLanguage=[...(navigator.languages || []),navigator.language].map(supportedLocale).find(Boolean);
const siteLocale=requestedLanguage || linkedLanguage || supportedLocale(savedLanguage) || browserLanguage || "ru";
if(siteLocale!==savedLanguage){
  try { localStorage.setItem("supertable.language",siteLocale); } catch {}
}

function languageUrl(tag) {
  const url = new URL(location.href);
  const page = tag === "ru" ? "index.html" : "index-"+tag+".html";
  url.pathname = new URL(page,url).pathname;
  url.searchParams.set("lang",tag);
  return url;
}
if (siteLocale !== pageLanguage) location.replace(languageUrl(siteLocale).href);
