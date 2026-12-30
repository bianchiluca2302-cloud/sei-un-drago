# Sei un drago

Gioco da tavolo alcolico italiano, multiplayer: ognuno gioca dal proprio telefono, in una lobby privata a codice. Solo per maggiorenni; si può sempre bere acqua o passare.

![Home](docs/home.png)

**Devi continuare il lavoro?** Apri [COSA-DIRE-ALL-AGENTE.md](COSA-DIRE-ALL-AGENTE.md) e copia il messaggio.

## Provarlo sul PC

Serve Node 22 o più recente e, per le prove nel browser, Google Chrome.

    npm install
    npm start

Poi apri l'indirizzo che compare. Il gioco non richiede compilazione: i file del repo sono già il sito.

## Prove

    npm test                          regole e rete simulata
    node tests/e2e/partita.mjs        partita intera con 4 telefoni emulati
    node tests/e2e/resistenza.mjs     ricariche, disconnessioni, cambio di arbitro

Stato del lavoro e prossimi passi: [HANDOFF.md](HANDOFF.md).
