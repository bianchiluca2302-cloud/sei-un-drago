// Fogli che si aprono sopra al gioco: menu, giocatori, regole, casella, invito, conferme.
import { html, Btn, Icon, Avatar, Sheet, CellMark, useState, cx } from './kit.js';
import { CELLS, GROUPS } from '../engine/board.js';
import { playerOf, managerOf, awaited } from '../engine/engine.js';
import { Invite, Confirm } from './lobby.js';
import { audio } from '../app/sound.js';
import { BUILD } from '../version.js';

export function Sheets({ app, S }) {
  const s = app.sheet; if (!s) return null; const close = () => app.closeSheet();
  switch (s.k) {
    case 'menu': return html`<${Menu} app=${app} S=${S} close=${close} />`;
    case 'people': return html`<${People} app=${app} S=${S} close=${close} />`;
    case 'rules': return html`<${Rules} close=${close} />`;
    case 'cell': return html`<${Cell} i=${s.i} S=${S} close=${close} />`;
    case 'invite': return html`<${Sheet} title="Invita" onClose=${close}><${Invite} app=${app} code=${S.code} /><p class="hint mid-t">Chi entra adesso sceglie accanto a chi siede e parte da START.</p><//>`;
    case 'exit': return html`<${Confirm} title="Esci dalla partita?" text="Lasci il posto al tavolo e il gioco va avanti senza di te. Se vuoi solo una pausa, chiudi pure la pagina: il tuo posto resta." yes="Esci dalla partita" no="Resto" danger onYes=${() => app.leave()} onClose=${close} />`;
    case 'claim': { const t = playerOf(S, s.c.target); if (!t) return null; const answer = yes => { app.act('claimRes', { id: s.c.id, by: s.c.by, target: s.c.target, yes }); app.closeSheet(); }; return html`<${Sheet} title=${`È ${t.name}?`} class="confirm" onClose=${close}><div class="ask-seat"><${Avatar} id=${t.pawn} s=${84} /><p>Da un altro telefono chiedono di riprendere il posto di <b>${t.name}</b>. Confermi che è proprio ${t.name}?</p></div><${Btn} icon="check" onTap=${() => answer(true)}>Sì, è ${t.name}<//><${Btn} tone="plain" sound="back" onTap=${() => answer(false)}>No<//><//>`; }
    default: return null;
  }
}

const Item = ({ icon, onTap, children, note, red }) => html`<button type="button" class=${cx('item', red && 'red')} onClick=${onTap}><i><${Icon} n=${icon} s=${24} /></i><span>${children}${note && html`<small>${note}</small>`}</span></button>`;

function Menu({ app, S, close }) {
  const to = k => () => app.open(k);
  return html`<${Sheet} title=${`Stanza ${S.code}`} onClose=${close}><div class="items">
    ${app.newer && html`<${Item} icon="restart" note="Il tuo posto resta: si ricarica solo la pagina" onTap=${() => app.update()}>Aggiorna il gioco<//>`}
    <${Item} icon="people" onTap=${to('people')}>Giocatori<//>
    <${Item} icon="book" onTap=${to('rules')}>Regole e caselle<//>
    <${Item} icon="share" onTap=${to('invite')}>Invita<//>
    <${Item} icon=${audio.mute ? 'mute' : 'sound'} onTap=${() => app.toggleMute()}>${audio.mute ? 'Suoni spenti' : 'Suoni accesi'}<//>
    <${Item} icon="exit" red onTap=${to('exit')}>Esci dalla partita<//></div><p class="fine">Versione ${BUILD}</p><//>`;
}

function People({ app, S, close }) {
  const { room } = app.ses; const me = room.me.pid; const on = room.online(); const boss = managerOf(S, on); const isBoss = boss === me; const [kick, setKick] = useState(null); const wait = S.phase === 'play' ? awaited(S) : [];
  if (kick) return html`<${Confirm} title=${`Togliere ${kick.name}?`} text="Libera il posto al tavolo e il gioco va avanti. Se ha ancora il codice può rientrare da START." yes="Togli" onYes=${() => { app.act('kick', { p: kick.id }); setKick(null); }} onClose=${() => setKick(null)} />`;
  return html`<${Sheet} title="Giocatori" onClose=${close}><p class="hint">In ordine di turno: chi segue siede a sinistra di chi precede.</p><ul class="people">${S.players.map(p => { const here = on.has(p.id); return html`<li key=${p.id} class=${cx(!here && 'away', p.id === me && 'me')}><${Avatar} id=${p.pawn} s=${44} crown=${p.id === boss} /><span class="who"><b>${p.name}</b><small>${[p.id === me && 'sei tu', p.id === boss && 'capotavola', S.turn === p.id && 'di turno', !here && 'assente'].filter(Boolean).join(' · ') || 'c’è'}</small>${p.beer ? html`<small class="mark"><${Icon} n="cart" s=${15} />Addetto alle scorte</small>` : null}${p.bath ? html`<small class="mark"><${Icon} n="roll" s=${15} />In bagno beve ×3</small>` : null}</span><span class="nums"><b>${p.pos}</b><small>casella</small></span><span class="nums"><b>${p.sips}</b><small>${p.sips === 1 ? 'sorso' : 'sorsi'}</small></span>${isBoss && p.id !== me ? html`<button type="button" class="mini" aria-label=${'Togli ' + p.name} onClick=${() => setKick(p)}><${Icon} n="close" s=${18} /></button>` : null}</li>`; })}</ul>
    ${isBoss && S.phase === 'play' && wait.length ? html`<${Btn} tone="plain" off=${room.pending('next')} onTap=${() => { app.act('next', {}, { step: true }); close(); }}>Vai avanti senza aspettare<//>` : null}<//>`;
}

function Cell({ i, S, close }) {
  const c = CELLS[i]; const here = S.players.filter(p => p.pos === i);
  return html`<${Sheet} title=${c.t} onClose=${close} class="cell"><div class="cell-b"><${CellMark} i=${i} s=${92} /><div><small>${GROUPS[c.g]}</small><p>${c.d}</p></div></div>${here.length ? html`<div class="here">${here.map(p => html`<span key=${p.id}><${Avatar} id=${p.pawn} s=${34} />${p.name}</span>`)}</div>` : null}<//>`;
}

function Rules({ close }) {
  return html`<${Sheet} title="Regole" onClose=${close} class="rules"><div class="how">
    <p>Si parte da START e si sale la spirale fino al nido del drago, alla casella 71. A turno si tira un dado e si fa quello che dice la casella. Vince chi arriva per primo.</p>
    <ul><li>Dopo di te gioca chi siede alla tua <b>sinistra</b>.</li><li>Chi hai accanto e chi hai di fronte lo decide il giro dei posti, come se il tavolo fosse tondo.</li><li>Quando tocca a te bere, il telefono te lo dice a tutto schermo: bevi e premi <b>Ho bevuto</b>.</li><li>Chi non vuole più giocare preme <b>Abbandono</b>: gli altri vanno avanti.</li><li>Con il tiro esatto, chi supera il nido rimbalza indietro di quanto avanza.</li><li>Casella 65: indietro tutti di uno, ognuno fa la sua casella, poi due minuti di pausa.</li></ul></div>
    <h3>Le caselle</h3><ul class="cells">${CELLS.map((c, i) => html`<li key=${i}><${CellMark} i=${i} s=${46} /><span><b>${c.t}</b><small>${c.d}</small></span></li>`)}</ul><//>`;
}
