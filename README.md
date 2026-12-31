# Hushåndboka

En nettapp for huset: årshjul, bilder av rom til forsikringen, arbeid som er gjort, bruksanvisninger og forsikringer. Den legges på hjemskjermen på mobil og iPad, og virker uten nett.

**Repoet inneholder bare kode.** Bilder, kvitteringer, avtaler og andre opplysninger ligger i appen, aldri her.

## Hva appen gjør

- **Hjem:** varsler om kilometergrense, fornyelser og garantier, og det som gjenstår denne måneden.
- **Årshjul:** én flis per måned. Trykk for å krysse av, legge til oppgaver og føre turer og netter borte. Året kan eksporteres til Excel.
- **Rom:** bilder med dato, gjenstander med verdi og kvittering, og en samlet PDF til forsikringen.
- **Arbeid:** det som er utført, og fakta om huset.
- **Manualer:** veiledning rett i appen, PDF, lenke eller eget kortnotat.
- **Beredskapslager:** mat, drikke og utstyr etter DSBs sjekkliste, med antall og datoer. En rød trekant på forsiden viser at noe går ut. Egen fane med plan til utskrift, nødnumre og råd. Åpnes fra Hjem.
- **Forsikring:** priser, avtaler og kilometerprognose for biler.

Hold inne månedsnavnet for å øke månedstelleren med én. Hold inne prikkene for å trekke fra. Telleren er ikke med i eksporten til Excel eller PDF, men den er med i sikkerhetskopien.

## Ta i bruk

1. Publiser mappen som en vanlig nettside. Cloudflare Workers: koble til repoet, la byggekommandoen stå tom og bruk `npx wrangler deploy` (oppsettet ligger i `wrangler.jsonc`). Eller GitHub Pages: **Settings → Pages → Deploy from a branch → main → / (root)**. Pages fra et privat repo krever et betalt GitHub-abonnement.
2. Åpne adressen i Safari, og velg **Del → Legg til på Hjem-skjerm**. Gjør dette før du legger inn data, for appen på hjemskjermen har sin egen lagring.
3. Åpne appen fra hjemskjermen, og trykk **Hent inn fil** for å lese inn en startfil eller sikkerhetskopi.

## Synkronisering mellom mobil og iPad (valgfritt)

Uten dette ligger alt bare på enheten. Da må du ta sikkerhetskopi jevnlig.

1. Opprett et prosjekt på [console.firebase.google.com](https://console.firebase.google.com).
2. **Authentication → Sign-in method:** slå på **Email/Password**.
3. **Authentication → Users → Add user:** lag din egen bruker med et langt passord.
4. **Authentication → Settings → User actions:** slå av **Enable create (sign-up)**, så ingen andre kan lage bruker.
5. **Realtime Database → Create Database:** velg Belgia (`europe-west1`) og **locked mode**.
6. **Realtime Database → Rules:** lim inn innholdet i `database.rules.json`, og trykk **Publish**.
7. I appen: **Hjem → innstillinger → Logg inn og slå på**. API-nøkkelen (Web API Key) står under **Project settings**, og databaseadressen står øverst i Realtime Database.
8. Gjør steg 7 på den andre enheten også. Startfilen trenger du bare å hente inn på én av dem.

Bare din bruker kan lese dataene, men de er ikke kryptert for Google eller for andre med tilgang til Firebase-prosjektet. Sjekk grensene for gratisplanen i Firebase hvis du legger inn mange bilder og store PDF-er. Endres det samme på to enheter før de er synkronisert, beholdes den nyeste endringen.

## Utvikling

Ingen byggesteg. Kjør `python3 -m http.server` i mappen, og `node --test` for testene. Øk versjonen i `sw.js` når noe endres.

| Fil | Innhold |
|---|---|
| `js/app.js` | Skjermer og handlinger |
| `js/logic.js` | Datoer, årshjul og kilometerprognose |
| `js/db.js` | Lagring på enheten |
| `js/files.js` | Bilder, vedlegg og sikkerhetskopi |
| `js/sync.js` | Synkronisering med Firebase |
| `js/guide.js` | Veiledninger skrevet som enkel tekst |
| `js/prep.js` | Sjekkliste og beregning for beredskapslageret |
| `js/pdf.js` | PDF til forsikringen |
