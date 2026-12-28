# Advertenties

Adverteerders beheren hun eigen advertentie op `/beheer/`. De beheerder keurt elke wijziging goed of af. De app haalt alleen goedgekeurde advertenties op die vandaag geldig zijn (Nederlandse tijd). Lukt dat niet, dan toont de app de twee vaste advertenties uit `app/index.html`.

| Bestand | Wat |
| --- | --- |
| `worker.js` | de server (Cloudflare Worker) |
| `beheer.html` | de beheerpagina |
| `migrations/` | de database (D1) |
| `klaar.mjs` | maakt en controleert alles in Cloudflare, vanuit de workflow |
| `test.mjs` | alle tests, zonder Cloudflare |

De repository is openbaar. Zet hier geen sleutels of e-mailadressen in.

## Eén keer instellen

1. **Cloudflare:** zet R2 aan. Zet Zero Trust aan (gratis plan) en voeg daar **One-time PIN** toe als inlogmethode.
2. **Cloudflare, API-token** (Mijn profiel > API Tokens > Create Custom Token), voor alleen dit account, met deze rechten: *Workers Scripts: Edit*, *D1: Edit*, *Workers R2 Storage: Edit* en *Account Settings: Read*.
3. **GitHub** (Settings > Secrets and variables > Actions): zet het token in `CLOUDFLARE_ADV_TOKEN` en je eigen e-mailadres in `ADV_BEHEERDER`. Gebruik niet de naam `CLOUDFLARE_API_TOKEN`: die zet de server voor de aanbiedingen aan.
4. **GitHub, Actions:** start *Advertentieserver (alleen met de hand)* met "niets veranderen". Het adres van de server staat daarna in het verslag. Het beheer is dan nog dicht.
5. **Cloudflare, Zero Trust > Access > Applications:** maak een *Self-hosted* applicatie met het adres van de server en als pad `beheer`. Kies als inlogmethode alleen One-time PIN. Maak een *Allow*-regel met *Emails*: je eigen adres en dat van elke adverteerder.
6. **GitHub, geheimen:** zet de *AUD*-code van de applicatie in `ADV_AUD` en de teamnaam van Zero Trust in `ADV_TEAM`.
7. **GitHub, Actions:** start de workflow nog een keer met "niets veranderen". Test het inloggen en goedkeuren op `/beheer/`.
8. Klaar om live te gaan: start de workflow met "aanzetten". Met "uitzetten" toont de app weer de twee vaste advertenties.

## Dagelijks gebruik

- **Nieuwe adverteerder:** voeg het e-mailadres toe in Access én op de beheerpagina.
- **Blokkeren:** met de knop op de beheerpagina. Dat werkt bij het volgende verzoek. Een app die al openstaat, ververst hooguit eens per half uur als iemand hem weer opent.
- De vaste advertenties in de app houden geen rekening met een einddatum of blokkade. Stopt een van die twee, pas dan ook `app/index.html` aan.

## Testen

```
npm install --no-save --no-package-lock miniflare@4 playwright-core
node adverteren/test.mjs
```
