# HANDOFF: Sei un drago

Aggiornato il 31 dicembre 2026, con la versione 7 (tabellone 3D). La storia precedente è in `HANDOFF_ARCHIVIO.md`.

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

## Stato attuale: versione 7, online su GitHub Pages e sul link temporaneo

Il tabellone 3D è acceso (`WORLD = true`), con la corsia continua e i muri neri. `?2d` nell'indirizzo forza il 2D; senza WebGL, o dopo due errori di disegno, si passa al 2D da soli.

Prove, tutte passate:
- sui broker veri, col 3D prima del cambio di numero: partita intera con rivincita (125 turni, 552 facce del dado, 0 errori in console) e `resistenza --animata` 11 su 11;
- sulla 7: `npm test` 116 su 116 e `mondo` 11 su 11; dal link pubblico solo la ricarica di tutti insieme;
- prima del cambio di numero: `tocchi`, `ordine`, giro fotografico con 12 giocatori (rete simulata).

Non provate: telefoni veri (il 3D è stato misurato solo in Chrome sul PC); "Cambia ordine" che si chiude e il testo dell'avviso in sospeso (solo letti nel codice).

| Parte | Stato |
|---|---|
| Regole, rete, lobby, posti, rientro, menu | fatto e provato |
| Tabellone 3D a corsia | fatto e provato in Chrome |
| GitHub Pages e link temporaneo | versione 7 |
| Prova su telefoni veri | nessun esito riferito |

Lasciati apposta: "Preferisco bere" sul bacio; nomi molto larghi tagliati con i puntini. Visto e non toccato: nel 3D il drago copre in parte la scritta "Sei un drago" e le caselle subito dietro.

## Prossimi passi

1. Prova con 2 o 3 telefoni veri, iPhone e Android, anche su rete cellulare. Guardare soprattutto se il 3D è fluido; se no, `?2d` o `WORLD = false`.
2. La richiesta #2 (`fix/recupero-3d`) è ormai dentro `main`: chiudere lei e i rami vecchi solo se Luca lo conferma.

Giro fotografico riutilizzabile (cartella non in git): `node tests/e2e/out/giro.mjs <giocatori>`, poi `python tests/e2e/out/tavole.py <giocatori>`; `tests/e2e/out/due.mjs` prova l'abbandono in due (`SUD_MOCK_MQTT=1`).

## Link per giocare e pubblicazione

- **Temporaneo:** https://restaurant-beach-yea-minor.trycloudflare.com/sei-un-drago/ Vive finché sul PC di Luca restano accesi `server.mjs` e `cloudflared`, staccati dalla chat. Cartella `Projects\_build_tmp\drago-pubblico`, numeri dei processi in `processi.txt`. Chiuderli quando Luca dice "chiudi il link".
- **Aggiornarlo a una versione nuova:** `npm run release`, commit, `git archive --format=zip -o v.zip HEAD index.html sw.js manifest.webmanifest js css vendor assets fonts` e `Expand-Archive -Force` sopra `drago-pubblico\sito`, riavviare **solo** `server.mjs` (tiene i file in memoria). Se si riavvia `cloudflared` l'indirizzo cambia.
- **Se serve un indirizzo nuovo:** `cloudflared tunnel --config vuoto.yml --no-autoupdate --protocol http2 --url http://127.0.0.1:8791`. Il nome può metterci 5-20 minuti ad attivarsi: non chiuderlo prima.
- **GitHub Pages:** https://bianchiluca2302-cloud.github.io/sei-un-drago/ Si pubblica a mano: `gh workflow run pubblica.yml -R bianchiluca2302-cloud/sei-un-drago -f macchina=ubuntu-latest`. La coda ferma del 30 dicembre si è sbloccata da sola.
- `npm run release` va fatto **prima di ogni pubblicazione**, altrimenti i telefoni mescolano file vecchi e nuovi.

## Dove sta cosa

- `js/engine/`: regole pure (tabellone, effetti, nomi, validatore). `seatSort` riordina i posti.
- `js/net/`: `transport.js` (MQTT su più broker), `crypto.js`, `room.js` (stanza, arbitro, subentro).
- `js/app/`: sessione, salvataggio, suoni, regia delle animazioni.
- `js/ui/`: schermate. `js/gfx/`: pedine, `tiles.js` (caselle e percorso), `flat.js` (2D), `world.js` (3D, interruttore `WORLD` in `js/main.js`). La corsia di 2D e 3D nasce dallo stesso `drawPath`; i muri in rilievo sono `wallMesh`.

## Comandi

- `npm install`, `npm start`, `npm test`
- `node tests/e2e/partita.mjs [indirizzo]`, `node tests/e2e/resistenza.mjs [solo=nome]`, `node tests/e2e/tocchi.mjs`, `node tests/e2e/ordine.mjs`, `node tests/e2e/mondo.mjs` (3D). Serve Google Chrome. La partita intera dura fino a 10 minuti: lanciarla in background.
- Senza rete: variabile `SUD_MOCK_MQTT=1` (simulatore di Beppe, solo per le prove).
- `npm run e2e` non funziona: punta a un file che non esiste.

## Cosa ha funzionato

- Più broker MQTT insieme con messaggi cifrati, invece di WebRTC. Un solo telefono arbitro, con subentro in circa un secondo.
- Percorso trascritto da https://www.gasparotto.biz/2012/01/gioco-da-tavolo-per-alcoolisti/

## Cosa non ha funzionato

- GitHub Actions con lavori fermi in coda: annullare, rilanciare e cambiare macchina non serve, si aspetta (controllare githubstatus.com).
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
