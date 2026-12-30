# HANDOFF: Sei un drago

Aggiornato il 30 dicembre 2026, ore 23:20 circa. La storia precedente è in `HANDOFF_ARCHIVIO.md`.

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

## Stato attuale: versione 5

| Parte | Stato |
|---|---|
| Regole, rete, lobby, posti, rientro, menu | fatto e provato |
| Percorso a corsia, due tasti, ordine dei posti, tocco sulle caselle | fatto e provato, nuovo nella 5 |
| Link temporaneo dal PC di Luca | vedi sotto |
| GitHub Pages | **bloccato**, 404 |
| Tabellone 3D | non pronto: ramo `tabellone-3d` e richiesta #2 (`fix/recupero-3d`) |
| Prova su telefoni veri | nessun esito riferito |

Prove della versione 5, telefoni emulati sui broker veri:
- Node 115 su 115.
- Partita intera: vittoria al turno 128, rivincita, 142 tiri uguali ovunque, 200 avvisi giusti, 0 errori in console.
- Rientro e rete: 11 su 11 in un giro solo.
- `ordine.mjs`: riordino, percorso, due tasti, abbandono e partita che continua in 3.

## Prossimi passi

1. **Controllo generale, chiesto da Luca e non ancora iniziato:** "Controlla ancora tutto quello che è stato fatto per trovare cose che non tornano a logica o di funzionamento che ti ho detto, fai un check generale". Confrontare il gioco con le richieste qui sopra e con le 70 caselle, schermata per schermata, a 360x640 e 390x844, con 2, 4 e 12 giocatori. Correggere, riprovare, pubblicare. Punti da guardare per primi:
   - il comando `pass` esiste ancora nel motore (`ok`, `okx`) ma nessun tasto lo usa più: decidere se toglierlo;
   - "Abbandono" di chi è di turno, di chi guida il tavolo e con soli 2 giocatori;
   - casella 69: "Preferisco bere" è rimasto apposta, perché il bacio va sempre potuto rifiutare;
   - le caselle in cui si dichiara chi beve (`ans`) e il conteggio dei sorsi;
   - pedine che coprono la scritta della casella, soprattutto a START;
   - chi entra a partita iniziata e la schermata "Cambia ordine" se qualcuno esce proprio in quel momento.
2. Prova con 2 o 3 telefoni veri, iPhone e Android, anche su rete cellulare.
3. Far partire GitHub Pages (sotto).
4. Tabellone 3D: portarci anche il percorso a corsia (`drawPath` in `js/gfx/tiles.js` è solo per il 2D). Pubblicarlo solo se passa mondo, partita e resistenza.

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
- Collegamenti Cloudflare chiusi dopo pochi minuti perché "il nome non esiste": bastava aspettare.

## Decisioni già prese

- Si vince raggiungendo o superando la fine; il tiro esatto è un'opzione in lobby.
- Ordine dei posti = turni. Chi viene dopo sta alla tua **sinistra**. Il primo della lista comincia.
- Caselle personali: ognuno risponde dal suo telefono, nessun profilo.
- "Abbandono" chiede conferma, poi si esce davvero e gli altri continuano.
- Limiti accettati: chi ha il codice e modifica il programma può fingersi un altro o leggere le risposte della 69; il codice breve è in teoria indovinabile.
- Il repo è pubblico: niente email personali, chiavi o foto di persone.
