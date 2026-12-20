// Eenmalig: zoek in de openbare aanbiedingenpagina's waar de aanbiedingen als gegevens staan.
import vm from 'node:vm';
const UA='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36';
const W=[['jumbo','https://www.jumbo.com/aanbiedingen/nu'],['dirk','https://www.dirk.nl/aanbiedingen'],['deka','https://www.dekamarkt.nl/aanbiedingen'],
['lidl','https://www.lidl.nl/c/aanbiedingen/a10008785'],['aldi','https://www.aldi.nl/aanbiedingen.html'],['hoog','https://www.hoogvliet.com/aanbiedingen'],
['vomar','https://www.vomar.nl/aanbiedingen'],['spar','https://www.spar.nl/aanbiedingen/'],['poiesz','https://www.poiesz-supermarkten.nl/aanbiedingen'],['da','https://www.da.nl/aanbiedingen']];
function devalue(arr){const memo=new Map();const h=i=>{if(typeof i!=='number')return i;if(i<0)return undefined;if(memo.has(i))return memo.get(i);const v=arr[i];
 if(v===null||typeof v!=='object'){memo.set(i,v);return v}
 if(Array.isArray(v)){if(typeof v[0]==='string'&&['Reactive','ShallowReactive','Ref','ShallowRef','EmptyRef','NuxtError','Date','Set','Map'].includes(v[0])){const r=h(v[1]);memo.set(i,r);return r}
  const o=[];memo.set(i,o);for(const x of v)o.push(h(x));return o}
 const o={};memo.set(i,o);for(const k in v)o[k]=h(v[k]);return o};return h(0)}
function lijsten(o,pad,uit,diep=0,gezien=new Set()){if(!o||typeof o!=='object'||diep>14||gezien.has(o))return;gezien.add(o);
 if(Array.isArray(o)){const d=o.filter(x=>x&&typeof x==='object'&&!Array.isArray(x));
  if(d.length>=4){const s=JSON.stringify(d[0]||{});if(/price|prijs|offer|aanbied|promo|discount|korting/i.test(s))uit.push({pad,n:d.length,keys:Object.keys(d[0]).slice(0,40),voorbeeld:s.slice(0,1400)})}
  o.slice(0,60).forEach((x,i)=>lijsten(x,pad+'['+i+']',uit,diep+1,gezien))}
 else for(const k of Object.keys(o).slice(0,200))lijsten(o[k],pad+'.'+k,uit,diep+1,gezien)}
for(const[n,u]of W){try{const r=await fetch(u,{headers:{'User-Agent':UA,'Accept-Language':'nl-NL'}});const t=await r.text();const bronnen=[];
 let m=t.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);if(m)try{bronnen.push(['nuxt3',devalue(JSON.parse(m[1]))])}catch(e){console.log(n,'nuxt3 fout',e.message)}
 m=t.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);if(m)try{bronnen.push(['next',JSON.parse(m[1])])}catch(e){}
 m=t.match(/window\.__NUXT__\s*=\s*([\s\S]*?)<\/script>/);if(m)try{const c={window:{}};vm.runInNewContext('window.__NUXT__='+m[1],c,{timeout:3000});bronnen.push(['nuxt2',c.window.__NUXT__])}catch(e){console.log(n,'nuxt2 fout',e.message)}
 for(const x of t.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g))try{bronnen.push(['ldjson',JSON.parse(x[1])])}catch(e){}
 const uit=[];for(const[s,o]of bronnen)lijsten(o,s,uit);uit.sort((a,b)=>b.n-a.n);
 console.log(`\n##### ${n}: status ${r.status}, bronnen ${bronnen.map(b=>b[0]).join(',')||'geen'}, lijsten ${uit.length}`);
 for(const x of uit.slice(0,4))console.log(JSON.stringify(x));
 if(!uit.length){const i=t.search(/€\s?\d/);console.log('fragment:',t.slice(Math.max(0,i-600),i+400).replace(/\s+/g,' '))}
}catch(e){console.log(n,'fout',e.message)}}
