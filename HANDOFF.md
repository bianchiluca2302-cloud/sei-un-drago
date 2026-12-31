# HANDOFF: Sei un drago

Aggiornato il 31 dicembre 2026, con la versione 8 (correzioni di Luca). La storia precedente è in `HANDOFF_ARCHIVIO.md`.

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
- **Chi è vicino e chi è di fronte si ricava dal giro dei posti**, senza chiederlo.
- **Accanto al nome si sceglie maschio o femmina**, per le caselle che lo richiedono.
- **In home il riquadro col drago c'è solo se c'è una partita da riprendere.**
- **A fine partita, statistiche e andamento di ogni giocatore.**
- Tabellone nello stile di Monopoly GO. Menu nello stile dell'app Playus.

## Stato attuale: versione 8

Novità:
- Caselle 2 e 3: beve chi siede accanto; destra e sinistra sono ugualmente vicine, quindi tra le due decide la sorte (`nearOf`). Casella 4: chi è opposto; con tavolo dispari sono in due alla pari e decide la sorte. Caselle 7 e 67: tutti quelli nel terzo di tavolo opposto (`facingOf`).
- Caselle 10 e 19 automatiche; la 15 fa scegliere solo tra le ragazze. Se di qualcuno il sesso non si sa (partita cominciata con la 7) si chiede come prima.
- `players[].sex`, `.st` (conti) e `.h` (casella ogni `s.hs` turni, al massimo circa 40 punti) sono nello stato. Schermata in `js/ui/stats.js`.
- Una partita salvata con la 7 si riprende. Mista tra telefoni con la 7 e con la 8 non provata: far ricaricare tutti.

Prove della 8, tutte passate: `npm test` 118 su 118; sui broker veri partita intera con 448 facce del dado e 0 errori in console, resistenza 11 su 11 (a gruppi, in parallelo). `mondo` 11 su 11, `ordine` e `tocchi` fatti prima di due ultimi ritocchi (avviso e porta), non ripetuti dopo. Schermate guardate con 4 e 12 giocatori.

Due difetti trovati dalle prove e corretti: l'avviso si apriva ingrandendosi e un tocco rapido finiva su "Abbandono" (ora solo dissolvenza, i tasti non si muovono); alla porta di una partita in corso il sesso veniva chiesto due volte e "Siediti" copriva i posti.

Non provate: telefoni veri; "Cambia ordine" che si chiude e il testo dell'avviso in sospeso (solo letti nel codice).

| Parte | Stato |
|---|---|
| Regole, rete, lobby, posti, rientro, menu | fatto e provato |
| Tabellone 3D a corsia | fatto e provato in Chrome |
| GitHub Pages e link temporaneo | versione 8 |
| Prova su telefoni veri | nessun esito riferito |

Lasciati apposta: "Preferisco bere" sul bacio; nomi molto larghi tagliati con i puntini. Visto e non toccato: nel 3D il drago copre in parte la scritta "Sei un drago" e le caselle subito dietro.

## Prossimi passi

1. Prova con 2 o 3 telefoni veri, iPhone e Android, anche su rete cellulare. Guardare soprattutto se il 3D è fluido; se no, `?2d` o `WORLD = false`.
2. La richiesta #2 (`fix/recupero-3d`) è ormai dentro `main`: chiudere lei e i rami vecchi solo se Luca lo conferma.

Giro fotografico riutilizzabile (cartella non in git): `node tests/e2e/out/giro.mjs <giocatori>`, poi `python tests/e2e/out/tavole.py <giocatori>`; `tests/e2e/out/v8.mjs <giocatori>` fotografa home, nome e statistiche; `tests/e2e/out/due.mjs` prova l'abbandono in due (`SUD_MOCK_MQTT=1`).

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
- Prove in parallelo: `resistenza.mjs solo=...` a gruppi accanto a `partita.mjs` va bene e fa emergere i difetti da telefono lento.
- Commenti `//` dentro le funzioni scritte su una riga sola (`flat.js`, `director.js`): mangiano il resto della riga. `npm test` non se ne accorge, usare `node --check`.
- Un test della stanza ("host che cade di continuo", `kills > 5`) è fallito una volta sola, poi 4 giri puliti.
- Collegamenti Cloudflare chiusi dopo pochi minuti perché "il nome non esiste": bastava aspettare.

## Decisioni già prese

- Si vince raggiungendo o superando la fine; il tiro esatto è un'opzione in lobby.
- Ordine dei posti = turni. Chi viene dopo sta alla tua **sinistra**. Il primo della lista comincia.
- Caselle personali: ognuno risponde dal suo telefono. Unica eccezione, chiesta da Luca: maschio o femmina si sceglie all'ingresso.
- "Abbandono" chiede conferma, poi si esce davvero e gli altri continuano.
- Limiti accettati: chi ha il codice e modifica il programma può fingersi un altro o leggere le risposte della 69; il codice breve è in teoria indovinabile.
- Il repo è pubblico: niente email personali, chiavi o foto di persone.
- Giuseppe (`giusencas3`) tolto dai collaboratori il 31 dicembre, su richiesta di Luca. Il suo fork non contiene nulla che serva; il suo sito mostra ancora la versione 4 e può spegnerlo solo lui.
