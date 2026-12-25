# Zet data/supermarkets.json van Checkjebon (MIT) om naar app/assort/*.json
import datetime,json,sys,urllib.request
URL='https://raw.githubusercontent.com/supermarkt/checkjebon/refs/heads/main/data/supermarkets.json'
MAP={'ah':'ah','dekamarkt':'deka','dirk':'dirk','hoogvliet':'hoog','jumbo':'jumbo','lidl':'lidl','plus':'plus','poiesz':'poiesz','spar':'spar','vomar':'vomar'}
out=sys.argv[1] if len(sys.argv)>1 else 'app/assort'
d=json.load(urllib.request.urlopen(URL,timeout=120))
meta={}
def lees(f,leeg):
    try: return json.load(open(f,encoding='utf8'))
    except Exception: return leeg
stand=lees(f'{out}/stand.json',{})  # per winkel: wanneer veranderde er voor het laatst echt iets?
for s in d:
    c=MAP.get(s.get('n'))
    if not c: continue
    rows=[[x['n'],x.get('s') or '',round(float(x['p']),2)] for x in s.get('d',[]) if x.get('n') and isinstance(x.get('p'),(int,float)) and x['p']>0]
    if len(rows)<100: continue  # lege of kapotte lijst: oude houden
    if rows!=lees(f'{out}/{c}.json',None): stand[c]=datetime.date.today().isoformat()
    json.dump(rows,open(f'{out}/{c}.json','w'),ensure_ascii=False,separators=(',',':'))
    meta[c]=len(rows)
json.dump(meta,open(f'{out}/meta.json','w'))
json.dump(stand,open(f'{out}/stand.json','w'))
print(meta)
