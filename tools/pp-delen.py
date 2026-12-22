# Splitst app/bonus-pp.json (PrijsProfeet) in delen voor de database van de Claude-versie van Actieradar.
# Gebruik: python3 tools/pp-delen.py <uitmap>
# Schrijft <uitmap>/pp.json (overzicht: bijgewerkt, delen, bron) en <uitmap>/pp-1.json ... pp-N.json (elk {"producten":[...]}, max ~150 kB).
import json, sys, os
uit = sys.argv[1]
os.makedirs(uit, exist_ok=True)
d = json.load(open('app/bonus-pp.json', encoding='utf-8'))
delen, huidig, grootte = [], [], 0
for p in d['producten']:
    n = len(json.dumps(p, ensure_ascii=False).encode('utf-8')) + 1
    if huidig and grootte + n > 150000:
        delen.append(huidig); huidig, grootte = [], 0
    huidig.append(p); grootte += n
if huidig: delen.append(huidig)
for i, prod in enumerate(delen, 1):
    json.dump({'producten': prod}, open(f'{uit}/pp-{i}.json', 'w', encoding='utf-8'), ensure_ascii=False)
json.dump({'bijgewerkt': d.get('bijgewerkt', ''), 'tijd': d.get('tijd', ''), 'delen': len(delen),
           'bron': d.get('bron', 'Aanbiedingen via PrijsProfeet (https://www.prijsprofeet.nl)'), 'winkels': d.get('winkels', {})},
          open(f'{uit}/pp.json', 'w', encoding='utf-8'), ensure_ascii=False)
print(len(delen), 'delen,', len(d['producten']), 'producten, bijgewerkt', d.get('bijgewerkt'))
