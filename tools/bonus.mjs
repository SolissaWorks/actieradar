// Haalt elke dag de aanbiedingen op van de winkels met een openbare, leesbare aanbiedingenpagina.
// Zonder AI. Schrijft app/bonus-auto.json in hetzelfde formaat als app/bonus.json.
import fs from 'node:fs';
const UA='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36';
const DEBUG=process.argv.includes('--debug');
const NU=new Date();
const NOGO=/\b(bier|bieren|pils|radler|wijn|wijnen|prosecco|cava|champagne|whisky|whiskey|wodka|vodka|rum|gin|likeur|jenever|port|sherry|cider|alcohol|sigaret|sigaretten|tabak|shag|sigaren|vape|e-sigaret|nix18|sauvignon|cabernet|merlot|chardonnay|rosé)\b/i;
async function haal(u,soort='text'){const r=await fetch(u,{headers:{'User-Agent':UA,'Accept-Language':'nl-NL','Accept':soort==='json'?'application/json':'text/html'}});if(!r.ok)throw new Error(u+' status '+r.status);return soort==='json'?r.json():r.text()}
function devalue(arr){const memo=new Map();const h=i=>{if(typeof i!=='number')return i;if(i<0)return undefined;if(memo.has(i))return memo.get(i);const v=arr[i];
 if(v===null||typeof v!=='object'){memo.set(i,v);return v}
 if(Array.isArray(v)){if(typeof v[0]==='string'&&['Reactive','ShallowReactive','Ref','ShallowRef','EmptyRef','NuxtError','Date','Set','Map'].includes(v[0])){const r=h(v[1]);memo.set(i,r);return r}
  const o=[];memo.set(i,o);for(const x of v)o.push(h(x));return o}
 const o={};memo.set(i,o);for(const k in v)o[k]=h(v[k]);return o};return h(0)}
const nuxt=t=>{const m=t.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);return m?devalue(JSON.parse(m[1])):null};
const next=t=>{const m=t.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);return m?JSON.parse(m[1]):null};
const geld=s=>{const m=String(s).replace(/\s/g,'').match(/(\d+)[,.](\d{1,2})|(\d+)(?=[,.]?-)|^(\d+)$/);return m?(m[1]?+(m[1]+'.'+m[2].padEnd(2,'0')):+(m[3]||m[4])):null};
// effectieve prijs per stuk uit de actietekst en (als bekend) de normale prijs
function actiePrijs(t,normaal){t=String(t||'').toLowerCase().replace(/\s+/g,' ');let m;
 if((m=t.match(/(\d+)\s*\+\s*(\d+)\s*gratis/))&&normaal)return normaal*(+m[1])/(+m[1]+ +m[2]);
 if((m=t.match(/(\d+)\s*(?:voor|halen)\s*(?:€\s*)?(\d+(?:[,.]\d{1,2})?)/)))return geld(m[2])/+m[1];
 if(/2e\s*halve\s*prijs/.test(t)&&normaal)return normaal*0.75;
 if((m=t.match(/(\d+)\s*%\s*korting/))&&normaal)return normaal*(1-m[1]/100);
 if((m=t.match(/(?:voor|nu)\s*(?:€\s*)?(\d+[,.]\d{1,2})/)))return geld(m[1]);
 return null}
const WOORD=s=>[...new Set(String(s).toLowerCase().replace(/<[^>]+>/g,' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').split(/[^a-z0-9]+/).filter(w=>w.length>2&&!/^\d+$/.test(w)&&!['van','met','alle','per','gram','stuks','zak','zakken','pak','fles','flessen','schaal','bak','pot','nbsp','voor','het','een','des','the','and'].includes(w)))];
const UIT=[],TEL={};
function voeg(c,naam,inhoud,tekst,prijs,normaal,extra=''){naam=String(naam||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();if(!naam||NOGO.test(naam+' '+(extra||'')+' '+(inhoud||'')))return;
 if(typeof prijs!=='number'||!(prijs>0)||prijs>500)return;
 UIT.push([naam.slice(0,80),String(inhoud||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().slice(0,60),WOORD(naam+' '+(extra||'')).join(' '),typeof normaal==='number'&&normaal>prijs?+normaal.toFixed(2):null,[[c,String(tekst).slice(0,40),+prijs.toFixed(2),0]]]);TEL[c]=(TEL[c]||0)+1}
const geldig=(a,b)=>{const s=a?new Date(a):null,e=b?new Date(b):null;return(!s||s<=NU)&&(!e||e>=NU)};
const WINKELS={
 async jumbo(){const d=nuxt(await haal('https://www.jumbo.com/aanbiedingen/nu'));const gez=new Set();
  const loop=o=>{if(!o||typeof o!=='object')return;if(Array.isArray(o)){o.forEach(loop);return}
   if(o.__typename==='Promotion'||(o.tags&&o.start&&o.end&&o.title)){if(gez.has(o.id))return;gez.add(o.id);
    if(o.disclaimer&&/NIX18/i.test(o.disclaimer))return;if(!geldig(o.start?.iso,o.end?.iso))return;
    const tekst=(o.tags||[]).map(t=>t.text).join(', ');voeg('jumbo',o.title,o.subtitle,tekst,actiePrijs(tekst,null),null,o.subtitle);return}
   for(const k in o)loop(o[k])};loop(d)},
 async dirk(){const d=nuxt(await haal('https://www.dirk.nl/aanbiedingen'));const gez=new Set();
  const loop=o=>{if(!o||typeof o!=='object')return;if(Array.isArray(o)){o.forEach(loop);return}
   if(o.offerId&&o.description&&'actionPrice' in o){if(gez.has(o.offerId))return;gez.add(o.offerId);if(!geldig(o.disclaimerStartDate,o.disclaimerEndDate+'T23:59:59'))return;
    const a=(o.articles||o.products||[])[0]||{},normaal=a.normalPrice||o.minPrice||null,p=o.actionPrice||a.offerPrice;
    voeg('dirk',o.description,o.packagingDescription,o.bannerText&&/gratis|korting|voor|halve|%/i.test(o.bannerText)?o.bannerText:('€'+String(p.toFixed(2)).replace('.',',')),p,normaal,(a.productInformation||{}).webgroup||'');return}
   for(const k in o)loop(o[k])};loop(d)},
 async deka(){const d=nuxt(await haal('https://www.dekamarkt.nl/aanbiedingen'));const gez=new Set();
  const loop=o=>{if(!o||typeof o!=='object')return;if(Array.isArray(o)){o.forEach(loop);return}
   if(o.productId&&o.productInformation&&'offerPrice' in o&&o.productOffer){if(gez.has(o.productId))return;gez.add(o.productId);if(!geldig(o.startDate,o.endDate))return;
    const pi=o.productInformation,tekst=o.productOffer.textPriceSign||'';let p=o.offerPrice>0&&o.offerPrice<o.normalPrice?o.offerPrice:actiePrijs(tekst,o.normalPrice);
    voeg('deka',pi.headerText,pi.packaging,tekst||('€'+String(p).replace('.',',')),p,o.normalPrice,pi.webgroup||'');return}
   for(const k in o)loop(o[k])};loop(d)},
 async da(){for(let pg=1;pg<=25;pg++){let n=null;for(let poging=0;poging<2&&!n;poging++){try{if(pg>1||poging)await new Promise(r=>setTimeout(r,1500));n=next(await haal('https://www.da.nl/aanbiedingen'+(pg>1?'?page='+pg:'')))}catch(e){if(poging)console.log('da pagina',pg,e.message)}}if(!n){if(pg===1)throw new Error('eerste pagina niet bereikbaar');break}const P=n?.props?.pageProps?.products;if(!P?.items?.length)break;
   for(const it of P.items){const pr=it.price_range?.minimum_price||{},normaal=pr.regular_price?.value,fin=pr.final_price?.value;let tekst='',p=null;
    if(it.label_qty&&it.label_percent){tekst=it.label_qty>1?`${it.label_qty}e ${it.label_percent}% korting`:`${it.label_percent}% korting`;p=normaal*(1-it.label_percent/100/(it.label_qty||1))}
    else if(it.label_qty&&it.label_price){tekst=`${it.label_qty} voor €${String(it.label_price).replace('.',',')}`;p=it.label_price/it.label_qty}
    else if(fin&&normaal&&fin<normaal){tekst='€'+fin.toFixed(2).replace('.',',');p=fin}
    if(p)voeg('da',it.name,it.qty_pieces?it.qty_pieces+' '+(it.qty_unit||''):'',tekst,p,normaal)}
   if(DEBUG&&pg===1)console.log('da page_info',JSON.stringify(P.page_info||P.total_count||Object.keys(P)));
   if(P.page_info&&pg>=P.page_info.total_pages)break}}
};
const oud=fs.existsSync('app/bonus-auto.json')?JSON.parse(fs.readFileSync('app/bonus-auto.json','utf8')):null;
const status={};
for(const[w,f]of Object.entries(WINKELS)){try{await f();status[w]=TEL[w]||0}catch(e){status[w]='fout: '+e.message;console.log(w,'FOUT',e.message)}}
// winkel mislukt? dan de oude aanbiedingen van die winkel houden zolang ze nog geldig kunnen zijn (max 7 dagen)
if(oud&&oud.producten){for(const[w,s]of Object.entries(status))if(!(typeof s==='number'&&s>0)&&oud.winkels?.[w]){const leeftijd=(NU-new Date(oud.tijd))/864e5;if(leeftijd<7)for(const p of oud.producten)if(p[4][0][0]===w)UIT.push(p)}}
console.log('aantallen',JSON.stringify(status),'totaal',UIT.length);
if(DEBUG)console.log(JSON.stringify(UIT.slice(0,6)),'\n',JSON.stringify(Object.fromEntries(Object.keys(WINKELS).map(w=>[w,UIT.filter(p=>p[4][0][0]===w).slice(0,3)]))));
const fmt=new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
if(UIT.length>=20)fs.writeFileSync('app/bonus-auto.json',JSON.stringify({bijgewerkt:fmt.format(NU),tijd:NU.toISOString(),winkels:Object.fromEntries(Object.entries(status).map(([w,s])=>[w,typeof s==='number'&&s>0?s:(oud?.winkels?.[w]&&UIT.some(p=>p[4][0][0]===w)?'oud':0)]).filter(([,s])=>s)),bron:'Openbare aanbiedingenpagina\'s van de winkels',producten:UIT}));
else console.log('Te weinig aanbiedingen gevonden, bestand niet overschreven');
