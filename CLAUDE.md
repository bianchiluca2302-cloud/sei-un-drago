# Sei un drago: istruzioni per l'agente

Prima di fare qualsiasi cosa leggi `HANDOFF.md`: contiene obiettivo, stato reale, comandi e prossimi passi.

## Se la persona dice "continua"

"Continua", "continua il lavoro", "vai avanti" o simili vogliono dire: riprendi il lavoro da dove si è fermato, senza chiedere cosa fare.

1. Leggi `HANDOFF.md` e guarda `git log --all --oneline` e `git status`.
2. Controlla se il sito risponde (primo punto dei "Prossimi passi").
3. Prendi il primo passo non ancora fatto e portalo a termine, prove comprese; poi passa al successivo.
4. Alla fine aggiorna `HANDOFF.md` con ciò che è cambiato davvero.

Fai una domanda solo per una decisione che non trovi scritta, una alla volta.

## Regole del progetto

- Testi, commit e risposte in italiano semplice, con gli accenti.
- Non dichiarare provato ciò che non lo è.
- `main` contiene solo versioni che passano le prove. Il lavoro a metà va su un ramo.
- Prima di pubblicare: `npm test`, partita, resistenza, poi `npm run release`.
- Il repo è pubblico: niente email personali, chiavi, foto di persone. Per i commit usa l'indirizzo noreply di GitHub.
- Niente loghi, personaggi o grafica copiati da Monopoly GO o Playus: si riprende solo lo spirito.
- Chiedi conferma prima di cancellare o di riscrivere la storia del repo.
