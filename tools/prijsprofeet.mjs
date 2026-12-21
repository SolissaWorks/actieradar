// Haalt elke dag de actuele aanbiedingen op via de PrijsProfeet API (gratis versie, met verplichte bronvermelding).
// Zonder AI. Schrijft app/bonus-pp.json in hetzelfde formaat als app/bonus.json.
// Bronvermelding in de app: "Aanbiedingen via PrijsProfeet" met link naar https://www.prijsprofeet.nl
import fs from 'node:fs';
const BASE='https://www.prijsprofeet.nl/api/v1';
const UA='Actieradar/1.0 (+https://actieradar.online)';
const KEY=process.env.PRIJSPROFEET_KEY||'';
const NU=new Date(), VANDAAG=NU.toISOString().slice(0,10);
const KETENS={albert_heijn:'ah',jumbo:'jumbo',lidl:'lidl',aldi:'aldi',plus:'plus',dirk:'dirk',vomar:'vomar',hoogvliet:'hoog',dekamarkt:'deka',poiesz:'poiesz',spar:'spar',coop:'coop'};
const NOGO=/\b(bier|bieren|pils|radler|wijn|wijnen|prosecco|cava|champagne|whisky|whiskey|wodka|vodka|rum|gin|likeur|jenever|port|sherry|cider|alcohol|sigaret|sigaretten|tabak|shag|sigaren|vape|e-sigaret|nix18|sauvignon|cabernet|merlot|chardonnay|ros[eé])\b/i;
const STOP=['van','met','alle','per','gram','stuks','zak','zakken','pak','fles','flessen','schaal','bak','pot','nbsp','voor','het','een','des','the','and'];
const WOORD=s=>[...new Set(String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').split(/[^a-z0-9]+/).filter(w=>w.length>2&&!/^\d+$/.test(w)&&!STOP.includes(w)))];
const wacht=ms=>new Promise(r=>setTimeout(r,ms));
const euro=n=>'€'+Number(n).toFixed(2).replace('.',',');
async function haal(pad,params){
  const u=BASE+pad+'?'+new URLSearchParams(params);
  for(let poging=0;poging<4;poging++){
    const r=await fetch(u,{headers:{'User-Agent':UA,'Accept':'application/json',...(KEY?{'X-API-Key':KEY}:{})}});
    if(r.status===429){await wacht((+r.headers.get('retry-after')||20)*1000);continue}
    if(!r.ok)throw new Error(u+' status '+r.status);
    return r.json();
  }
  throw new Error(u+' bleef 429 geven');
}
function label(p){
  const q=+p.multi_buy_quantity||0, mp=+p.multi_buy_price||0;
  if(p.promotion_type==='one_plus_one'){const k=(p.promotional_keywords||[]).find(x=>/gratis|halve/i.test(String(x)));return k?String(k):(q>1?q+' voor '+euro(mp||p.price*q):'1+1 gratis')}
  if(q>1&&mp>0)return q+' voor '+euro(mp);
  if(p.discount_percentage)return Math.round(p.discount_percentage)+'% korting';
  if(p.original_price&&p.original_price>p.price)return 'Nu '+euro(p.price);
  return 'Aanbieding';
}
function stukprijs(p,keten){
  const q=+p.multi_buy_quantity||0, mp=+p.multi_buy_price||0;
  if(q>1&&mp>0)return mp/q;
  if(keten==='aldi'&&q>1)return p.price/q;
  return +p.price;
}
const UIT=[],TEL={};
for(const [rk,keten] of Object.entries(KETENS)){
  let page=1,pages=1;TEL[keten]=0;
  try{
    do{
      const d=await haal('/products/promotional/all',{retailer:rk,page,page_size:100,lang:'nl'});
      pages=Math.max(1,Math.ceil((d.total||0)/100));
      for(const p of d.products||[]){
        if(p.promotion_status&&p.promotion_status!=='active')continue;
        if(p.valid_from&&String(p.valid_from).slice(0,10)>VANDAAG)continue;
        if(p.valid_until&&String(p.valid_until).slice(0,10)<VANDAAG)continue;
        if(p.online_only)continue;
        const naam=String(p.name||'').replace(/\s+/g,' ').trim();
        if(!naam||NOGO.test(naam+' '+(p.brand||'')+' '+(p.retailer_category||'')))continue;
        const prijs=stukprijs(p,keten);
        if(!(prijs>0)||prijs>500)continue;
        const normaal=typeof p.original_price==='number'&&p.original_price>prijs?+p.original_price.toFixed(2):null;
        UIT.push([naam.slice(0,80),String(p.quantity||'').slice(0,60),WOORD(naam+' '+(p.brand||'')+' '+(p.unified_category||'')).join(' '),normaal,[[keten,label(p).slice(0,40),+prijs.toFixed(2),0]]]);
        TEL[keten]++;
      }
      page++;await wacht(KEY?600:2300);
    }while(page<=pages&&page<=60);
  }catch(e){console.error(keten,e.message)}
}
if(UIT.length<50){console.error('Te weinig aanbiedingen ('+UIT.length+'), bestand niet bijgewerkt.');process.exit(0)}
const datum=NU.toLocaleDateString('nl-NL',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Amsterdam'})+' om '+NU.toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Amsterdam'});
fs.writeFileSync('app/bonus-pp.json',JSON.stringify({bijgewerkt:datum,tijd:NU.toISOString(),winkels:TEL,bron:'Aanbiedingen via PrijsProfeet (https://www.prijsprofeet.nl)',producten:UIT}));
console.log('Klaar:',UIT.length,'aanbiedingen',JSON.stringify(TEL));
