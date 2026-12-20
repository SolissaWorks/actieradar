# Eenmalig: bewaar de gegevens uit de openbare aanbiedingenpagina's, om de uitleescode te kunnen schrijven.
import urllib.request,urllib.error,re,os,gzip
UA='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36'
os.makedirs('dump',exist_ok=True)
for n,u in [('jumbo','https://www.jumbo.com/aanbiedingen/nu'),('dirk','https://www.dirk.nl/aanbiedingen'),('deka','https://www.dekamarkt.nl/aanbiedingen'),
 ('lidl','https://www.lidl.nl/c/aanbiedingen/a10008785'),('aldi','https://www.aldi.nl/aanbiedingen.html'),('hoog','https://www.hoogvliet.com/aanbiedingen'),
 ('vomar','https://www.vomar.nl/aanbiedingen'),('spar','https://www.spar.nl/aanbiedingen/'),('poiesz','https://www.poiesz-supermarkten.nl/aanbiedingen'),
 ('da','https://www.da.nl/aanbiedingen')]:
    try:
        with urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':UA,'Accept-Language':'nl-NL','Accept-Encoding':'gzip'}),timeout=40) as x:
            b=x.read();b=gzip.decompress(b) if x.headers.get('Content-Encoding')=='gzip' else b
        open(f'dump/{n}.html','wb').write(b);print(n,len(b))
    except Exception as e:print(n,'fout',e)
