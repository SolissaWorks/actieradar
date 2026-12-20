# Eenmalige test: welke openbare aanbiedingenpagina's van winkels zijn vanaf GitHub te lezen?
import urllib.request,urllib.error
UA='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36'
for n,u in [('ah','https://www.ah.nl/bonus'),('jumbo','https://www.jumbo.com/aanbiedingen/nu'),
 ('dirk','https://www.dirk.nl/aanbiedingen'),('deka','https://www.dekamarkt.nl/aanbiedingen'),('plus','https://www.plus.nl/aanbiedingen'),
 ('lidl','https://www.lidl.nl/c/aanbiedingen/a10008785'),('aldi','https://www.aldi.nl/aanbiedingen.html'),('hoogvliet','https://www.hoogvliet.com/aanbiedingen'),
 ('vomar','https://www.vomar.nl/aanbiedingen'),('spar','https://www.spar.nl/aanbiedingen/'),('poiesz','https://www.poiesz-supermarkten.nl/aanbiedingen'),
 ('coop','https://www.coop.nl/aanbiedingen'),('kruidvat','https://www.kruidvat.nl/aanbiedingen'),('etos','https://www.etos.nl/aanbiedingen/'),
 ('da','https://www.da.nl/aanbiedingen'),('trekpleister','https://www.trekpleister.nl/aanbiedingen')]:
    try:
        with urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':UA,'Accept-Language':'nl-NL'}),timeout=30) as x:s,b=x.status,x.read()
    except urllib.error.HTTPError as e:s,b=e.code,e.read()
    except Exception as e:s,b=0,str(e).encode()
    tags=[t.decode() for t in (b'__NEXT_DATA__',b'__NUXT',b'ld+json',b'captcha',b'Access Denied',b'cf-chl',b'euro',b'\xe2\x82\xac') if t in b]
    print(f'{n}: status {s}, {len(b)} bytes, kenmerken {tags}')
