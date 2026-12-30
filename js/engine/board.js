// Tabellone: spirale antioraria 9x8 e testi delle 72 caselle. Nessuna dipendenza da rete o grafica.

export const COLS = 9;
export const ROWS = 8;
export const GOAL = 71;

/**
 * Spirale antioraria verso l'interno, generata per algoritmo.
 * x va da sinistra a destra, y dal basso in alto; la casella 0 (START) e' in basso a sinistra.
 */
export function spiral(cols = COLS, rows = ROWS) {
  const out = [];
  let x0 = 0, y0 = 0, x1 = cols - 1, y1 = rows - 1;
  while (x0 <= x1 && y0 <= y1) {
    for (let x = x0; x <= x1; x++) out.push({ x, y: y0 });
    for (let y = y0 + 1; y <= y1; y++) out.push({ x: x1, y });
    if (y1 > y0) for (let x = x1 - 1; x >= x0; x--) out.push({ x, y: y1 });
    if (x1 > x0) for (let y = y1 - 1; y > y0; y--) out.push({ x: x0, y });
    x0++; y0++; x1--; y1--;
  }
  return out;
}

export const PATH = spiral();

/** Gruppi di effetti: ognuno ha colore e icona propri (i colori stanno nella grafica). */
export const GROUPS = {
  start: 'Partenza',
  bevi: 'Bevi tu',
  scegli: 'Scegli',
  tutti: 'Bevono in tanti',
  tira: 'Tira il dado',
  muovi: 'Spostamento',
  salva: 'Casella libera',
  drago: 'Arrivo',
};

// g = gruppo, i = icona, s = etichetta sulla casella (righe), t = titolo della carta, d = effetto
const c = (g, i, s, t, d) => ({ g, i, s: s.split('/'), t, d });

export const CELLS = [
  /* 0 */ c('start', 'flag', 'START', 'Si parte', 'Pedine pronte, bicchieri pure.'),
  /* 1 */ c('tutti', 'cheers', 'BEVONO/TUTTI', 'Cin cin generale', 'Bevono tutti, nessuno escluso.'),
  /* 2 */ c('scegli', 'hand', 'TU E IL/PIÙ VICINO', 'Gomito a gomito', 'Bevi tu e beve la persona più vicina a te.'),
  /* 3 */ c('scegli', 'hand', 'IL PIÙ/VICINO', 'Vicino sfortunato', 'Beve solo la persona più vicina a te. Tu ti godi lo spettacolo.'),
  /* 4 */ c('scegli', 'face', 'CHI HAI/DI FRONTE', 'Faccia a faccia', 'Beve la persona seduta di fronte a te.'),
  /* 5 */ c('muovi', 'wing', 'VAI/ALLA 32', 'Passaggio in volo', 'Il drago ti dà uno strappo: vola alla casella 32.'),
  /* 6 */ c('bevi', 'mug', 'BEVI', 'Primo sorso', 'Bevi. Per scaldarsi va benissimo.'),
  /* 7 */ c('scegli', 'face', 'TUTTI DI/FRONTE', 'Dall’altra parte', 'Bevono tutti quelli seduti di fronte a te.'),
  /* 8 */ c('salva', 'cloud', 'LIBERA', 'Aria di montagna', 'Casella vuota: per stavolta la scampi.'),
  /* 9 */ c('scegli', 'cheers', 'SCEGLI/CON CHI', 'Brindisi a due', 'Scegli una persona: bevete insieme.'),
  /* 10 */ c('tutti', 'male', 'BEVONO/I MASCHI', 'Tocca ai maschi', 'Bevono tutti i maschi del tavolo.'),
  /* 11 */ c('tutti', 'left', 'CHI È A/SINISTRA', 'Occhio a sinistra', 'Beve chi è seduto alla tua sinistra.'),
  /* 12 */ c('scegli', 'hand', 'SCEGLI/CHI ×2', 'Dito puntato', 'Scegli chi beve due volte.'),
  /* 13 */ c('muovi', 'back', 'BEVI, POI/START', 'Tutto da rifare', 'Bevi e torna a START.'),
  /* 14 */ c('tutti', 'podium', 'PRIMO E/ULTIMO', 'Testa e coda', 'Bevono chi è più vicino alla meta e chi è più lontano. A pari merito bevono tutti.'),
  /* 15 */ c('scegli', 'female', 'INDICA UNA/RAGAZZA', 'Prego, tocca a lei', 'Indica una ragazza: beve lei.'),
  /* 16 */ c('scegli', 'laugh', 'CHI RIDE/BEVE', 'Vietato ridere', 'Bevi tu, e beve anche il primo che ride.'),
  /* 17 */ c('bevi', 'sleep', 'SALTI UN/TURNO', 'Pennichella', 'Bevi e salta il prossimo turno.'),
  /* 18 */ c('salva', 'cloud', 'LIBERA', 'Il drago dorme', 'Casella vuota: passa in punta di piedi.'),
  /* 19 */ c('tutti', 'female', 'BEVONO LE/RAGAZZE', 'Tocca alle ragazze', 'Bevono tutte le ragazze del tavolo.'),
  /* 20 */ c('bevi', 'again', 'BEVI E/RITIRA', 'Ancora una', 'Bevi e tira di nuovo il dado.'),
  /* 21 */ c('bevi', 'cart', 'ADDETTO/SCORTE', 'Addetto alle scorte', 'Quando finisce l’alcol vai tu a comprarlo. Vale fino a fine partita.'),
  /* 22 */ c('bevi', 'eye', 'OCCHI/ADDOSSO', 'Tutti ti guardano', 'Bevi tante volte quanti occhi ti guardano.'),
  /* 23 */ c('tira', 'low', '1-2-3/BEVI', 'Dado basso', 'Tira il dado: con 1, 2 o 3 bevi.'),
  /* 24 */ c('tira', 'high', '4-5-6/BEVI', 'Dado alto', 'Tira il dado: con 4, 5 o 6 bevi.'),
  /* 25 */ c('bevi', 'mug', 'BEVI', 'Gola secca', 'Bevi. Ti si era seccata la gola, no?'),
  /* 26 */ c('tutti', 'cake', 'ETÀ/PARI', 'Anni pari', 'Beve chi ha un’età pari. Chi compie gli anni oggi beve ×3.'),
  /* 27 */ c('tutti', 'cake', 'ETÀ/DISPARI', 'Anni dispari', 'Beve chi ha un’età dispari. Chi compie gli anni oggi beve ×3.'),
  /* 28 */ c('salva', 'cloud', 'LIBERA', 'Tregua', 'Casella vuota: goditi il silenzio.'),
  /* 29 */ c('scegli', 'fork', 'BEVI ×2 O/ALLA 9', 'Bivio', 'Decidi: bevi due volte oppure torna alla casella 9.'),
  /* 30 */ c('bevi', 'mug', 'BEVI', 'Trenta e lode', 'Bevi, te lo sei meritato.'),
  /* 31 */ c('tira', 'dice', 'PARI O/DISPARI', 'Pari o dispari', 'Tira il dado: se esce pari bevi tu, se esce dispari bevono gli altri.'),
  /* 32 */ c('scegli', 'hand', 'SCEGLI/DUE', 'Due piccioni', 'Scegli due persone: bevono loro.'),
  /* 33 */ c('scegli', 'hand', 'SCEGLI/TRE', 'Terzetto', 'Scegli tre persone: bevono loro.'),
  /* 34 */ c('scegli', 'back', 'MANDA UNO/ALLA 6', 'Giù dallo scivolo', 'Bevi e scegli chi va alla casella 6: bevete tutti e due.'),
  /* 35 */ c('muovi', 'back', 'TORNI/ALLA 6', 'Scivolone', 'Una coda di drago ti travolge: torna alla casella 6.'),
  /* 36 */ c('bevi', 'mug', 'BEVI', 'Giro di boa', 'Sei a metà strada: bevi.'),
  /* 37 */ c('tutti', 'podium', 'CHI È/DAVANTI', 'Chi corre beve', 'Bevono tutti quelli più avanti di te sul tabellone.'),
  /* 38 */ c('salva', 'cloud', 'LIBERA', 'Zona franca', 'Casella vuota: qui non si beve.'),
  /* 39 */ c('bevi', 'roll', 'BAGNO/×3', 'Vescica di drago', 'D’ora in poi, se devi andare in bagno bevi tre volte. Vale fino a fine partita.'),
  /* 40 */ c('tira', 'dice', 'BEVI/QUANTO ESCE', 'Dado crudele', 'Tira il dado: bevi tante volte quanto esce.'),
  /* 41 */ c('bevi', 'mug', 'BEVI', 'Sete di drago', 'Bevi. Le fiamme vanno spente.'),
  /* 42 */ c('tira', 'one', 'CHI FA 1/BEVE', 'Maledetto uno', 'Tirano tutti: chi fa 1 beve.'),
  /* 43 */ c('tutti', 'bow', 'HAI UNA/SORELLA?', 'Cara sorella', 'Beve chi ha una sorella.'),
  /* 44 */ c('scegli', 'left', 'DECIDE/IL VICINO', 'Decide il vicino', 'Bevi. La persona alla tua sinistra sceglie chi beve con te.'),
  /* 45 */ c('bevi', 'mug', 'BEVI', 'Vuoto a perdere', 'Qui non sapevamo cosa scrivere. Bevi, per non lasciare la casella vuota.'),
  /* 46 */ c('scegli', 'note', 'CANTA/O BEVI', 'Karaoke', 'Se canti bevono gli altri. Se non canti bevi tu.'),
  /* 47 */ c('scegli', 'mask', 'RECITA/O BEVI', 'Ciak, si gira', 'Recita una scena finché qualcuno la riconosce e bevono gli altri. Se non reciti bevi tu.'),
  /* 48 */ c('salva', 'cloud', 'LIBERA', 'Acqua fresca', 'Casella vuota: buon momento per un bicchiere d’acqua.'),
  /* 49 */ c('muovi', 'again', 'ALLA 7/E RITIRI', 'Rincorsa', 'Torna alla casella 7 e tira subito di nuovo.'),
  /* 50 */ c('scegli', 'back', 'MANDA UNO/A START', 'Si ricomincia', 'Scegli chi torna a START e beve.'),
  /* 51 */ c('tutti', 'left', 'I DUE A/SINISTRA', 'Doppietta a sinistra', 'Bevono le due persone alla tua sinistra.'),
  /* 52 */ c('scegli', 'baby', 'IL PIÙ/PICCOLO', 'Largo ai giovani', 'Beve il più piccolo del gruppo, e sceglie chi beve con lui.'),
  /* 53 */ c('tutti', 'sides', 'I TUOI/VICINI', 'In mezzo a due', 'Bevono le persone sedute alla tua destra e alla tua sinistra.'),
  /* 54 */ c('scegli', 'right', 'CHI È A/DESTRA', 'Occhio a destra', 'Beve chi è seduto alla tua destra, e sceglie chi beve insieme.'),
  /* 55 */ c('tira', 'six', 'CHI FA 6/BEVE', 'Sei... fortunato?', 'Tirano tutti: chi fa 6 beve.'),
  /* 56 */ c('muovi', 'back', 'BEVI, POI/ALLA 11', 'Retromarcia', 'Bevi e torna alla casella 11.'),
  /* 57 */ c('tira', 'dice', 'DISPARI/BEVE', 'Dispari, che guai', 'Tirano tutti: chi fa un numero dispari beve.'),
  /* 58 */ c('salva', 'cloud', 'LIBERA', 'Nuvola comoda', 'Casella vuota: siediti e riposa.'),
  /* 59 */ c('tira', 'three', 'CHI FA 3/A START', 'Tre volte giù', 'Tirano tutti: chi fa 3 beve e torna a START.'),
  /* 60 */ c('tutti', 'note', 'CHI NON/CANTA', 'Coro da taverna', 'Cantate tutti insieme: chi non canta beve.'),
  /* 61 */ c('tutti', 'glasses', 'OCCHIALI/O LENTI', 'Quattr’occhi', 'Beve chi porta gli occhiali o le lenti.'),
  /* 62 */ c('tira', 'back', 'INDIETRO/COL DADO', 'Passo del gambero', 'Tira il dado e torna indietro di quanto esce.'),
  /* 63 */ c('tutti', 'shirt', 'CHI HA LA/T-SHIRT', 'Moda da taverna', 'Beve chi indossa una t-shirt, anche sotto o sopra altro.'),
  /* 64 */ c('scegli', 'sword', 'TU ×3/LORO ×5', 'Sacrificio eroico', 'Se bevi tre volte, gli altri bevono cinque volte. Te la senti?'),
  /* 65 */ c('muovi', 'glass', 'TUTTI/INDIETRO', 'Terremoto', 'Tutti tornano indietro di una casella e fanno quello che c’è scritto. Poi due minuti di pausa.'),
  /* 66 */ c('tutti', 'note', 'CHI NON/CANTA', 'Bis', 'Di nuovo il coro: chi non canta beve.'),
  /* 67 */ c('scegli', 'face', 'DI FRONTE/×2', 'Fuoco di fila', 'Tutte le persone sedute di fronte a te bevono due volte.'),
  /* 68 */ c('salva', 'cloud', 'LIBERA', 'Ultimo respiro', 'Casella vuota: il drago è a tre passi.'),
  /* 69 */ c('scegli', 'lips', 'BACIO/O ×3', 'Bacio del drago', 'Scegli due persone che si baciano. Se non vogliono, bevono tre volte.'),
  /* 70 */ c('tutti', 'glasses', 'SENZA/OCCHIALI', 'Vista d’aquila', 'Beve chi non porta né occhiali né lenti.'),
  /* 71 */ c('drago', 'dragon', 'SEI UN/DRAGO', 'Sei un drago!', 'Hai raggiunto il nido: la partita è tua.'),
];

/** Testi delle scelte, separati dallo stato: lo stato porta solo numeri e identificativi. */
export const PICK_TEXT = {
  2: 'Chi è la persona più vicina a te?',
  3: 'Chi è la persona più vicina a te?',
  4: 'Chi è seduto di fronte a te?',
  7: 'Chi è seduto di fronte a te?',
  9: 'Con chi bevi?',
  12: 'Chi beve due volte?',
  15: 'Quale ragazza beve?',
  16: 'Chi ha riso per primo?',
  32: 'Chi sono i due che bevono?',
  33: 'Chi sono i tre che bevono?',
  34: 'Chi va alla casella 6?',
  44: 'Chi beve con {a}?',
  50: 'Chi torna a START?',
  52: 'Chi è il più piccolo del gruppo?',
  '52b': 'Chi beve con te?',
  54: 'Chi beve con te?',
  67: 'Chi è seduto di fronte a te?',
  69: 'Chi sono i due del bacio?',
};
/** Tasto per rispondere "nessuno" dove ha senso. */
export const NONE_TEXT = { 15: 'Nessuna ragazza al tavolo', 16: 'Non ha riso nessuno' };

export const OPTION_TEXT = {
  22: ['Dimezzo: bevo ×{half}', 'Torno indietro di 5 e faccio la 17'],
  29: ['Bevo ×2', 'Vado alla casella 9'],
  46: ['Canto: bevono gli altri', 'Non canto: bevo io'],
  47: ['Recito: bevono gli altri', 'Non recito: bevo io'],
  64: ['Ci sto: io ×3, loro ×5', 'No, grazie'],
};
