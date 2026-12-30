# HANDOFF: Sei un drago

Aggiornato il 30 dicembre 2026, dopo il controllo generale. La storia precedente è in `HANDOFF_ARCHIVIO.md`.

Se la persona dice **"continua"** o **"riprendi"**, parti dal primo dei "Prossimi passi" non ancora fatto.

## Obiettivo

Gioco web multiplayer da telefono del gioco da tavolo alcolico "Sei un drago", per giocare con gli amici. Sito statico, senza account né server nostri.

Richieste di Luca, tutte valide:
- Ognuno dal suo telefono, lobby privata a codice. All'entrata si sceglie il nome.
- La pedina si sceglie in lobby prima di partire.
- I posti si decidono toccando i telefoni a giro: comincia chi ha creato la partita, poi chi sta alla sua sinistra. **Dopo il giro, chi guida può cambiare l'ordine.**
- Turni gestiti dall'app; chi è di turno preme per tirare il dado.
- La penitenza appare su tutti i telefoni; chi viene scelto per bere riceve l'avviso sul suo.
- **Nell'avviso solo due tasti: "Ho bevuto" e "Abbandono".** Niente "passo" o "bevo acqua".
- **Percorso capibile: corsia continua con bordo nero** tra una corsia e l'altra, non caselle staccate tutte uguali.
- Ricaricando o uscendo si resta connessi, con tutte le precauzioni utili a un gioco così.
- Tabellone nello stile di Monopoly GO. Menu nello stile dell'app Playus.

## Stato attuale: versione 6, NON ancora salvata in git né pubblicata

Controllo generale fatto: schermate guardate a 360x640 e 390x844 con 2, 4 e 12 giocatori, caselle provate per tipo. Correzioni scritte e `npm run release` già eseguito (versione 6). `npm test` 116 su 116.

Corretto:
- "Passo" tolto dal motore (`ok`, `okx`, validatore).
- Terremoto (65): se chi è di turno abbandona, gli altri finiscono il giro e la pausa resta.
- In due, chi resta vede perché si torna in lobby.
- Avviso in sospeso: testo "La partita è andata avanti, ma questo ti restava da bere."
- "Cambia ordine" si chiude se qualcuno entra o esce; nomi lunghi nella lista non vanno a capo a metà.
- Bacio a 360x640 con nome lungo: i tasti uscivano dallo schermo.
- Scelta dei nomi: 4 colonne anche con 4 persone; con tanti giocatori su schermo basso ci stanno tutti.
- Pedine 2D più in alto e più piccole: la scritta della casella resta leggibile.

| Parte | Stato |
|---|---|
| Regole, rete, lobby, posti, rientro, menu | fatto e provato |
| Correzioni della 6 | scritte, prove nel browser da chiudere |
| Link temporaneo dal PC di Luca | serve ancora la versione 5 |
| GitHub Pages | **bloccato**, 404 |
| Tabellone 3D | non pronto: ramo `tabellone-3d` e richiesta #2 (`fix/recupero-3d`) |
| Prova su telefoni veri | nessun esito riferito |

Lasciati apposta: "Preferisco bere" sul bacio; nomi molto larghi tagliati con i puntini nella striscia in alto.

## Prossimi passi

1. **Chiudere la versione 6:** eseguire `ordine.mjs`, `tocchi.mjs`, `resistenza.mjs` e `partita.mjs` (esiti non ancora letti), poi commit, push e aggiornamento del link temporaneo (sotto).
2. Prova con 2 o 3 telefoni veri, iPhone e Android, anche su rete cellulare.
3. Far partire GitHub Pages (sotto).
4. Tabellone 3D: portarci anche il percorso a corsia (`drawPath` in `js/gfx/tiles.js` è solo per il 2D). Pubblicarlo solo se passa mondo, partita e resistenza.

Giro fotografico riutilizzabile (cartella non in git): `node tests/e2e/out/giro.mjs <giocatori>`, poi `python tests/e2e/out/tavole.py <giocatori>`; `tests/e2e/out/due.mjs` prova l'abbandono in due (`SUD_MOCK_MQTT=1`).

## Link per giocare e pubblicazione

- **Temporaneo:** https://restaurant-beach-yea-minor.trycloudflare.com/sei-un-drago/ Vive finché sul PC di Luca restano accesi `server.mjs` e `cloudflared`, staccati dalla chat. Cartella `Projects\_build_tmp\drago-pubblico`, numeri dei processi in `processi.txt`. Chiuderli quando Luca dice "chiudi il link".
- **Aggiornarlo a una versione nuova:** `npm run release`, commit, svuotare e riempire `drago-pubblico\sito` con `git archive HEAD index.html sw.js manifest.webmanifest js css vendor assets fonts`, riavviare **solo** `server.mjs` (tiene i file in memoria). Se si riavvia `cloudflared` l'indirizzo cambia.
- **Se serve un indirizzo nuovo:** `cloudflared tunnel --config vuoto.yml --no-autoupdate --protocol http2 --url http://127.0.0.1:8791`. Il nome può metterci 5-20 minuti ad attivarsi: non chiuderlo prima.
- **GitHub Pages:** modalità `workflow`, si avvia con `gh workflow run pubblica.yml -R bianchiluca2302-cloud/sei-un-drago -f macchina=ubuntu-latest`. Dalle 19:57 del 30 dicembre ogni lavoro resta `queued`. In coda ce ne sono due della versione 4: annullarli e rilanciare quando la coda si sblocca.
- `npm run release` va fatto **prima di ogni pubblicazione**, altrimenti i telefoni mescolano file vecchi e nuovi.

## Dove sta cosa

- `js/engine/`: regole pure (tabellone, effetti, nomi, validatore). `seatSort` riordina i posti.
- `js/net/`: `transport.js` (MQTT su più broker), `crypto.js`, `room.js` (stanza, arbitro, subentro).
- `js/app/`: sessione, salvataggio, suoni, regia delle animazioni.
- `js/ui/`: schermate. `js/gfx/`: pedine, `tiles.js` (caselle e percorso), `flat.js` (2D), `world.js` (3D, spento con `WORLD = false` in `js/main.js`).

## Comandi

- `npm install`, `npm start`, `npm test`
- `node tests/e2e/partita.mjs [indirizzo]`, `node tests/e2e/resistenza.mjs [solo=nome]`, `node tests/e2e/tocchi.mjs`, `node tests/e2e/ordine.mjs`. Serve Google Chrome. La partita intera dura fino a 10 minuti: lanciarla in background.
- Senza rete: variabile `SUD_MOCK_MQTT=1` (simulatore di Beppe, solo per le prove).
- `npm run e2e` non funziona: punta a un file che non esiste.

## Cosa ha funzionato

- Più broker MQTT insieme con messaggi cifrati, invece di WebRTC. Un solo telefono arbitro, con subentro in circa un secondo.
- Percorso trascritto da https://www.gasparotto.biz/2012/01/gioco-da-tavolo-per-alcoolisti/

## Cosa non ha funzionato

- GitHub Actions: annullare, rilanciare e cambiare tipo di macchina non sblocca la coda.
- Commenti `//` dentro le funzioni scritte su una riga sola (`flat.js`, `director.js`): mangiano il resto della riga. `npm test` non se ne accorge, usare `node --check`.
- Un test della stanza ("host che cade di continuo", `kills > 5`) è fallito una volta sola, poi 4 giri puliti.
- Collegamenti Cloudflare chiusi dopo pochi minuti perché "il nome non esiste": bastava aspettare.

## Decisioni già prese

- Si vince raggiungendo o superando la fine; il tiro esatto è un'opzione in lobby.
- Ordine dei posti = turni. Chi viene dopo sta alla tua **sinistra**. Il primo della lista comincia.
- Caselle personali: ognuno risponde dal suo telefono, nessun profilo.
- "Abbandono" chiede conferma, poi si esce davvero e gli altri continuano.
- Limiti accettati: chi ha il codice e modifica il programma può fingersi un altro o leggere le risposte della 69; il codice breve è in teoria indovinabile.
- Il repo è pubblico: niente email personali, chiavi o foto di persone.
