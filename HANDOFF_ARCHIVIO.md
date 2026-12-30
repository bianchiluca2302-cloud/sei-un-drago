# Archivio delle consegne (superato: vale HANDOFF.md)

## Ripetere la prova con MQTT simulato

In PowerShell, dalla radice del progetto, con le dipendenze installate e Chrome disponibile, eseguire il blocco seguente.

```powershell
$env:SUD_MOCK_MQTT = '1'
try { node tests/e2e/tocchi.mjs } finally { Remove-Item Env:SUD_MOCK_MQTT }
```

Prova superata in Chrome su Windows. Il simulatore è disattivato per impostazione predefinita. Il multiplayer su rete reale resta da verificare. Il fork giusencas3/sei-un-drago esiste ora e ha un ramo gh-pages.

## Aggiornamento dalla richiesta #1 (30 dicembre, dopo le 21:45)

- Il sito originale risponde ancora 404. Il fork richiede una sessione web autenticata per creare la copia e configurare Pages. Non è stato pubblicato nulla.
- Su questo ramo la correzione CSS è in css/style.css e la prova dedicata è tests/e2e/tocchi.mjs. Integrate le istruzioni più recenti di main. Su main resta la versione 4.
- Ripetuti i test Node con 114 successi su 114. Per i test Chrome è disponibile Playwright Core 1.62.1 locale (il progetto indica 1.66.1). Non considerare il collaudo completo senza i risultati di tocchi, partita e resistenza.
- La richiesta #2 resta separata e richiede anche mondo.mjs. Nessuna prova fisica eseguita.

### Esito delle prove locali

Chrome su Windows, due telefoni emulati e broker MQTT simulato solo per i test locali. Superata la prova delle caselle con entrambe le inquadrature dopo aver atteso la stabilità del pulsante di chiusura. Superata anche la prova dell'avviso sul telefono giusto, attendendo che il conteggio arrivi al destinatario.

Con i broker pubblici le prove di tocco, partita e il primo caso di resistenza si fermano prima della lobby con ERR_NAME_NOT_RESOLVED. Mancano ancora i collaudi completi in rete. Non unire né pubblicare la richiesta sulla sola base della simulazione.

### Risultati in Chrome su Windows con rete simulata

La suite resistenza 2D ha superato 8 prove su 11 al primo giro. Le tre rimanenti sono passate singolarmente dopo aver atteso la sincronizzazione del punteggio, simulato anche la chiusura dei collegamenti offline e atteso la stabilità dei pulsanti nella prova con due schede. Non è stata rieseguita l’intera serie dopo le modifiche.

Il simulatore locale intercetta i WebSocket MQTT solo nei test e non fa parte del gioco. Non sostituisce la partita completa e la resistenza con i broker pubblici, bloccate dalla risoluzione DNS locale. GitHub Pages originale ancora 404 al controllo. Mancano il fork con Pages, i collaudi online e la prova con telefoni fisici. Nessuna nuova versione pubblicata.

## Note precedenti

Aggiornato il 30 dicembre 2026, ore 20:50 circa.

Se la persona dice **"continua"**, riprendi dai "Prossimi passi" qui sotto, dal primo non ancora fatto.

## Obiettivo

Gioco web multiplayer da telefono del gioco da tavolo alcolico "Sei un drago", da usare **la sera del 30 dicembre 2026** con gli amici. Sito statico su GitHub Pages, senza account né server nostri.

Richieste di Luca, tutte valide:
- Ognuno dal suo telefono, lobby privata a codice. All'entrata si sceglie il nome.
- La pedina si sceglie in lobby prima di partire.
- I posti si decidono toccando i telefoni a giro: comincia chi ha creato la partita, poi chi sta alla sua sinistra.
- Turni gestiti dall'app; chi è di turno preme per tirare il dado.
- La penitenza appare su tutti i telefoni; chi viene scelto per bere riceve l'avviso sul suo.
- Ricaricando o uscendo si resta connessi, con tutte le precauzioni utili a un gioco così.
- Tabellone nello stile di Monopoly GO. Menu nello stile dell'app Playus.

## Stato attuale

| Parte | Stato |
|---|---|
| Motore con le 70 caselle, rete, lobby, posti, rientro | fatto e provato, su `main` |
| Menu nello stile Playus | fatto, su `main` (versione 4) |
| Tabellone 2D | fatto, è quello di `main` |
| Tabellone 3D | in corso, sul ramo `tabellone-3d`, non pronto |
| Sito online | **bloccato**: codice caricato, GitHub non lo pubblica |
| Prova su telefoni veri | mai fatta |

Prove della versione 4:
- Node 114 su 114.
- Partita intera con 4 telefoni emulati sui broker veri: vittoria, rivincita, 222 tiri uguali ovunque, 278 avvisi sul telefono giusto, 0 errori in console.
- Rientro e rete 11 su 11. Al primo giro 3 erano fallite, una per un difetto vero, corretto. Sono state rifatte quelle tre, non l'intera serie.

## Prossimi passi

1. **Far aprire il link** https://bianchiluca2302-cloud.github.io/sei-un-drago/ (404 alle 20:47). Dettagli sotto. Quando risponde, controllare che `js/version.js` online dica `BUILD = 4` e giocare una partita dal link: `node tests/e2e/partita.mjs https://bianchiluca2302-cloud.github.io/sei-un-drago/`
2. **Correggere i tocchi sulle caselle.** Nella versione 4 toccare una casella del tabellone non apre la sua spiegazione. La correzione è in `css/style.css` (regola `#app`) sul ramo `tabellone-3d`: portarla su `main`, provarla, `npm run release`, pubblicare.
3. Prova con 2 o 3 telefoni veri, iPhone e Android, anche su rete cellulare.
4. **Finire il tabellone 3D** (sezione dedicata) e pubblicarlo solo se passa tutte le prove.

## Pubblicazione

- Pages è in modalità `workflow`. `.github/workflows/pubblica.yml` si avvia a mano, dalla scheda Actions oppure:
  `gh workflow run pubblica.yml -R bianchiluca2302-cloud/sei-un-drago -f macchina=ubuntu-latest`
- Il blocco: dalle 19:57 ogni lavoro resta `queued` senza macchina assegnata. Provati ubuntu-latest, ubuntu-24.04-arm, macos-latest e windows-latest. githubstatus.com segna tutto regolare. Causa sconosciuta: può essere dell'account o di GitHub.
- In coda sulla versione 4: 52825532804 e 52825537914.
- La modalità classica di Pages (pubblica dal ramo) è stata provata prima: ferma in coda allo stesso modo, per 15 e 21 minuti.
- **Strada da provare per prima se è ancora bloccato:** fork sull'account di chi continua, con il suo consenso; nel fork abilitare i workflow dalla scheda Actions, scegliere Settings > Pages > Source: GitHub Actions e avviare `pubblica.yml`. Il gioco usa percorsi relativi, quindi funziona anche a quell'indirizzo. Non ancora provata: serve anche a capire se il blocco riguarda l'account originale.
- Cambiare le impostazioni del repo spetta al proprietario. Un collaboratore può avviare il workflow oppure pubblicare da un suo fork.
- Link temporaneo con Cloudflare (`cloudflared tunnel --url`): Luca l'ha autorizzato dal suo PC, ma cinque tentativi hanno dato nomi trycloudflare.com inesistenti nel DNS.
- L'indirizzo IP in rete locale non va bene: la cifratura del browser richiede https.

## Tabellone 3D (ramo `tabellone-3d`, commit 94fe4d4)

- Acceso con `WORLD = true` in `js/main.js`. `?2d` nell'indirizzo forza quello piatto. Senza WebGL si passa da soli al 2D.
- Codice in `js/gfx/world.js`, `scenery.js`, `dragon.js`. Three.js 0.170 è in `vendor/`.
- Prova dedicata: `node tests/e2e/mondo.mjs [parte del nome]`. L'ultima esecuzione completa nel registro dà 6 ok e 3 fallite, con un errore dentro il rendering di Three.js (`getUniforms`). Il messaggio del commit dice che poi le voci passano una per una: non c'è un registro completo che lo confermi, quindi rifarla per intero.
- Dopo l'ultima modifica (dado da 0.7 a 0.8) non è stato riprovato nulla.
- La partita intera e le prove di rientro in 3D sono state interrotte: nessun esito valido.
- Il numero di versione sul ramo è ancora 4: serve `npm run release` prima di pubblicare.
- Cosa vuole Luca: tabellone inclinato con caselle spesse e lucide, pedine che saltano casella per casella, camera che segue, dado 3D che si ferma sulla faccia giusta, drago al centro che si anima alla vittoria.

## Dove sta cosa

- `js/engine/`: regole pure, senza rete né grafica (tabellone, effetti, nomi, validatore).
- `js/net/`: `transport.js` (MQTT su più broker insieme), `crypto.js`, `room.js` (stanza, arbitro, subentro).
- `js/app/`: sessione, salvataggio locale, suoni, regia delle animazioni.
- `js/ui/`: schermate. `js/gfx/`: pedine, caselle, tabelloni.
- `tests/unit/`, `tests/e2e/`, `tools/`.

## Comandi

- `npm install`, poi `npm start`: server locale sotto /sei-un-drago/
- `npm test`: regole e rete simulata
- `node tests/e2e/partita.mjs [indirizzo] [--2d] [--calma]`: partita intera, richiede Google Chrome
- `node tests/e2e/resistenza.mjs [solo=parte del nome]`: rientro e disconnessioni
- `npm run release`: alza il numero di versione negli indirizzi di tutti i file. Va fatto **prima di ogni pubblicazione**, altrimenti i telefoni mescolano file vecchi e nuovi.
- `npm run e2e` non funziona: punta a un file che non esiste.

## Cosa ha funzionato

- MQTT su WebSocket con più broker pubblici in parallelo e messaggi cifrati, invece di WebRTC.
- Un solo telefono arbitro, con subentro di un altro in circa un secondo se sparisce.
- Tabellone originale trascritto da https://www.gasparotto.biz/2012/01/gioco-da-tavolo-per-alcoolisti/ : spirale 9x8, START, 70 caselle, arrivo.

## Decisioni di regola già prese

- Si vince raggiungendo o superando la fine; il tiro esatto è un'opzione in lobby.
- Ordine dei tocchi = posti = turni. Chi viene dopo sta alla tua **sinistra**.
- Caselle personali (sesso, età, occhiali...): ognuno risponde dal suo telefono, nessun profilo.
- Casella 69: ognuno accetta o rifiuta dal suo telefono; il gioco non dice chi ha rifiutato.
- Si può sempre passare o bere acqua.

## Stile dei menu (riferimento Playus)

Home viola-blu piatto con schede bianche molto tonde e pulsante giallo tenue con scritta nera maiuscola larga; lobby e finale su avorio a puntini, corone e alloro. Le immagini di riferimento non sono nel repo perché contengono foto di persone. Esempi del risultato in `docs/`.

## Limiti accettati

- Chi ha il codice e modifica il programma può fingersi un altro giocatore o leggere le risposte della casella 69.
- Il codice breve è in teoria indovinabile da chi registra il traffico dei broker.
- Restano rilievi minori su `room.js` (controllo di `born` prima di `leftover()`, orologio preso dal battito): richiedono un invitato malintenzionato.
- Se si pubblica durante una partita, chi ha la pagina aperta continua. Una partita mista tra versione 3 e 4 non è stata provata.


## Versione 5 (30 dicembre 2026), superata dalla 6

Percorso a corsia, due tasti nell'avviso, ordine dei posti. Node 115 su 115, partita al turno 128, rientro e rete 11 su 11.
