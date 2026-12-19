# Zet data/supermarkets.json van Checkjebon (MIT) om naar app/assort/*.json
import json,sys,urllib.request
URL='https://raw.githubusercontent.com/supermarkt/checkjebon/refs/heads/main/data/supermarkets.json'
MAP={'ah':'ah','dekamarkt':'deka','dirk':'dirk','hoogvliet':'hoog','jumbo':'jumbo','lidl':'lidl','plus':'plus','poiesz':'poiesz','spar':'spar','vomar':'vomar'}
out=sys.argv[1] if len(sys.argv)>1 else 'app/assort'
d=json.load(urllib.request.urlopen(URL,timeout=120))
meta={}
for s in d:
    c=MAP.get(s.get('n'))
    if not c: continue
    rows=[[x['n'],x.get('s') or '',round(float(x['p']),2)] for x in s.get('d',[]) if x.get('n') and isinstance(x.get('p'),(int,float)) and x['p']>0]
    if len(rows)<100: continue  # lege of kapotte lijst: oude houden
    json.dump(rows,open(f'{out}/{c}.json','w'),ensure_ascii=False,separators=(',',':'))
    meta[c]=len(rows)
json.dump(meta,open(f'{out}/meta.json','w'))
print(meta)
