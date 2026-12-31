// La partita: striscia dei giocatori, carta della casella, avviso "bevi", tasto del dado, fine.
import { html, Btn, Icon, Avatar, Name, Title, Big, Segments, Laurel, Round, Die, useState, useEffect, useLayoutEffect, useRef, useLater, useBeat, cx, fit, WIDE, groupColors } from './kit.js';
import { CELLS, OPTION_TEXT, NONE_TEXT, GROUPS } from '../engine/board.js';
import { playerOf, awaited, mayForce, managerOf, ranking } from '../engine/engine.js';
import { nameOf, why, noteText, pickTitle, pickHint, list } from './texts.js';
import { Stats } from './stats.js';
import { play, buzz } from '../app/sound.js';

const AT = { step: true };

export function Game({ app }) {
  const { dir, ses } = app; const { room } = ses; const { V } = dir; const me = room.me.pid; const on = room.online();
  const mine = playerOf(V, me); const cur = dir.cur; const idle = dir.idle; const boss = managerOf(V, on);
  const ph = idle ? V.ph : null; const ended = idle && V.phase === 'end';
  const extra = V.extra.find(x => x.p === me && !app.doneExtra.has(x.id));
  const mustDrink = ph && ph.k === 'drink' && ph.d[me] && !ph.ok[me] && !room.pending('ok');
  const kiss = ph && ph.k === 'kiss' && ph.who.includes(me) && !ph.r.includes(me) && !room.pending('kiss');
  const alert = idle && !ended && (mustDrink || extra || kiss);
  const card = !alert && (cur?.k === 'note' || (ph && ph.k !== 'roll'));
  useEffect(() => { if (alert) app.closeSheet(); }, [!!alert]);
  const veil = alert || ended ? 2 : card ? 1 : 0; useEffect(() => { app.view?.dim?.(veil); }, [veil, app.view]); // 2 = coperto del tutto: non si disegna
  const S = V; const low = useRef(null);
  useLayoutEffect(() => { if (!alert) app.inset(low.current?.offsetHeight || 0); });
  return html`<main class=${cx('game', card && 'with-card')}>
    <div class="top"><${Strip} app=${app} S=${S} me=${me} on=${on} boss=${boss} /><div class="side"><${Round} icon="menu" label="Menu" onTap=${() => app.open('menu')} badge=${app.newer || (boss === me && room.S.claims.some(c => c.ok === null) ? '!' : 0)} /><${Round} icon=${app.wide ? 'follow' : 'map'} label=${app.wide ? 'Segui la pedina' : 'Vedi tutto il tabellone'} onTap=${() => app.toggleMap()} c=${app.wide && 'on'} /></div></div>
    ${mine?.bath && !ended && V.phase === 'play' ? html`<button type="button" class="bath" disabled=${room.pending('bath') || V.extra.some(x => x.p === me && x.w === 'bagno')} onClick=${() => { play('tap'); app.act('bath'); }}><${Icon} n="roll" s=${22} />Vado in bagno</button>` : null}
    <div class="low" ref=${low}>
      ${card && (cur?.k === 'note' ? html`<${NoteCard} key=${'n' + cur.i} app=${app} S=${S} f=${cur} />` : html`<${Card} key=${'c' + S.step} app=${app} S=${S} ph=${ph} me=${me} on=${on} />`)}
      ${!card && !ended && html`<${Turn} app=${app} S=${S} me=${me} on=${on} cur=${cur} ph=${ph} />`}
    </div>
    ${alert && html`<${Alert} key=${mustDrink ? 'd' + S.step : kiss ? 'k' + S.step : extra.id} app=${app} S=${S} me=${me} extra=${!mustDrink && !kiss ? extra : null} kiss=${kiss && !mustDrink} />`}
    ${ended && html`<${End} app=${app} S=${S} me=${me} boss=${boss} on=${on} />`}
  </main>`;
}

/** Tutti i giocatori in ordine di turno. Chi e' di turno sta sempre in vista. */
function Strip({ app, S, me, on, boss }) {
  const ref = useRef(null);
  useEffect(() => { const el = ref.current?.querySelector('.now'); if (el) ref.current.scrollTo({ left: el.offsetLeft - ref.current.clientWidth / 2 + el.offsetWidth / 2, behavior: 'smooth' }); }, [S.turn, S.players.length]);
  const drink = S.ph?.k === 'drink' && app.dir.idle ? S.ph : null;
  return html`<div class="strip" ref=${ref}>${S.players.map(p => { const here = on.has(p.id); const now = S.turn === p.id && S.phase === 'play'; return html`<button type="button" key=${p.id} data-player=${p.id} class=${cx('chip', now && 'now', !here && 'away', p.id === me && 'me')} onClick=${() => { play('tap'); app.open('people'); }} aria-label=${`${p.name}, casella ${p.pos}, ${p.sips} sorsi${here ? '' : ', assente'}`}>
    <${Avatar} id=${p.pawn} s=${46}>${drink?.d[p.id] ? html`<i class=${cx('tag', drink.ok[p.id] ? 'ok' : 'todo')}><${Icon} n=${drink.ok[p.id] ? 'check' : 'mug'} s=${13} /></i>` : !here ? html`<i class="tag off"><${Icon} n="offline" s=${12} /></i>` : p.skip ? html`<i class="tag off"><${Icon} n="sleep" s=${12} /></i>` : null}${p.beer || p.bath ? html`<i class="marks">${p.beer ? html`<${Icon} n="cart" s=${13} />` : null}${p.bath ? html`<${Icon} n="roll" s=${13} />` : null}</i>` : null}<//>
    <${Name} t=${p.name} w=${p.id === me ? 52 : 64} s=${13} min=${7} /><small><${Icon} n="drop" s=${10} />${p.sips}</small></button>`; })}</div>`;
}

/** In basso quando non c'e' una carta: il tasto del dado per chi e' di turno, chi si aspetta per gli altri. */
function Turn({ app, S, me, on, cur, ph }) {
  const { room } = app.ses; const by = ph?.by || S.turn; const p = playerOf(S, by); const myTurn = ph?.k === 'roll' && by === me; const slow = useLater(S.step + '|' + on.has(by), on.has(by) ? 25000 : 400);
  const rolling = app.rolling === S.step || room.pending('roll');
  if (cur) { const q = playerOf(app.dir.S, cur.p) || p; return html`<div class="say"><${Avatar} id=${q?.pawn} s=${40} /><b>${cur.k === 'die' ? (app.dir.rest === cur.i ? `${q?.name} fa ${cur.v}` : `${q?.name} tira…`) : cur.k === 'turn' ? `Tocca a ${q?.name}` : cur.k === 'win' ? `${q?.name} arriva al nido!` : cur.k === 'fly' ? `${q?.name} vola alla ${cur.t || 'partenza'}` : cur.k === 'walk' ? `${q?.name} ${cur.t < cur.f ? 'torna' : 'va'} alla ${cur.t}` : q?.name || ''}</b></div>`; }
  if (!ph || !p) return null;
  if (myTurn) return html`<div class="throw"><${Btn} big icon="dice" sound="shake" off=${rolling} onTap=${() => app.roll()}>${rolling ? 'Rotola…' : ph.again ? 'Tira ancora' : 'Tira il dado'}<//></div>`;
  return html`<div class="say"><${Avatar} id=${p.pawn} s=${40} /><b>${on.has(by) ? `Tocca a ${p.name}` : `${p.name} non risponde`}</b>${slow && mayForce(S, me, on) ? html`<button type="button" class="mini-b" onClick=${() => { play('tap'); app.act('next', {}, AT); }}>Salta il turno</button>` : null}</div>`;
}

/** La testa della carta: riquadro nel colore della casella e chi ci e' sopra a cavallo del bordo. */
const Head = ({ i, who, S }) => html`<header class="card-h"><div class="frame"><b class="tab">${i > 0 && i < 71 ? `Casella ${i}` : i ? 'Il nido' : 'START'}</b><${Icon} n=${CELLS[i].i} s=${66} /><b class="tab">${GROUPS[CELLS[i].g]}</b></div><div class="card-t"><div><h2>${CELLS[i].t}</h2>${who && html`<small>${nameOf(S, who)}</small>`}</div>${who && html`<${Avatar} id=${playerOf(S, who)?.pawn} s=${46} />`}</div></header>`;

function NoteCard({ app, S, f }) {
  return html`<section class="card note" style=${groupColors(f.c)} onClick=${() => app.dir.skip()}><${Head} i=${f.c} who=${f.a} S=${S} /><p class="card-d">${noteText(app.dir.S, f)}</p></section>`;
}

/** Chi beve e chi ha gia' confermato, visibile a tutti. */
function Drinkers({ S, ph, on, me }) {
  const ids = S.players.map(p => p.id).filter(id => ph.d[id]);
  if (ids.length > 4) return html`<ul class="drinkers tiles">${ids.map(id => { const p = playerOf(S, id); const ok = ph.ok[id]; const here = on.has(id); return html`<li key=${id} data-drinker=${id} class=${ok ? 'ok' : ''}><${Avatar} id=${p.pawn} s=${38}><i class=${cx('tag', ok ? 'ok' : here ? 'todo' : 'off')}><${Icon} n=${ok ? 'check' : here ? 'mug' : 'offline'} s=${13} /></i><//><${Name} t=${id === me ? 'Tu' : p.name} w=${66} s=${13.5} min=${7.5} /><b class="x">×${ph.d[id]}</b></li>`; })}</ul>`;
  return html`<ul class="drinkers">${ids.map(id => { const p = playerOf(S, id); const ok = ph.ok[id]; return html`<li key=${id} data-drinker=${id} class=${ok ? 'ok' : ''}><${Avatar} id=${p.pawn} s=${32} /><${Name} t=${id === me ? 'Tu' : p.name} w=${120} s=${16} min=${9.5} /><b class="x">×${ph.d[id]}</b><span class="st">${ok ? html`<${Icon} n="check" s=${18} />` : on.has(id) ? html`<i class="wait3"></i>` : html`<small>assente</small>`}</span></li>`; })}</ul>`;
}

function Card({ app, S, ph, me, on }) {
  const { room } = app.ses; const cell = CELLS[ph.c]; const by = playerOf(S, ph.by || ph.a); const mine = (ph.by || ph.a) === me; const act = (k, a) => app.act(k, a, AT);
  const open = awaited(S); const late = useLater(S.step + '|' + open.length, open.length && open.every(id => !on.has(id)) ? 300 : ['drink', 'ask', 'all', 'kiss'].includes(ph.k) ? 4500 : 25000);
  const force = late && ph.k !== 'pause' && !(mine && ['info', 'go', 'die', 'pick', 'opt'].includes(ph.k)) && mayForce(S, me, on);
  let body = null, foot = null, text = cell.d;
  switch (ph.k) {
    case 'die': body = mine ? html`<${Btn} big icon="dice" sound="shake" off=${app.rolling === S.step || room.pending('roll')} onTap=${() => app.roll()}>Tira il dado<//>` : html`<p class="hold"><${Avatar} id=${by?.pawn} s=${36} />${by?.name} sta per tirare</p>`; break;
    case 'info': body = mine ? html`<${Btn} big icon="check" off=${room.pending('go')} onTap=${() => act('go')}>Ho capito<//>` : html`<p class="hold"><${Avatar} id=${by?.pawn} s=${36} />Compito di ${by?.name}</p>`; break;
    case 'go': body = mine ? html`<${Btn} big icon=${cell.i} off=${room.pending('go')} onTap=${() => act('go')}>${ph.c === 5 ? 'Si vola' : 'Vado'}<//>` : html`<p class="hold"><${Avatar} id=${by?.pawn} s=${36} />${by?.name} si prepara</p>`; break;
    case 'opt': body = mine ? html`<div class="stack">${OPTION_TEXT[ph.c].map((t, i) => html`<${Btn} key=${i} tone=${i ? 'plain' : 'main'} off=${room.pending('choose')} onTap=${() => act('choose', { i })}>${t.replace('{half}', S.players.length - 1)}<//>`)}</div>` : html`<p class="hold"><${Avatar} id=${by?.pawn} s=${36} />${by?.name} sta decidendo</p>`; break;
    case 'pick': body = mine ? html`<${Picker} app=${app} S=${S} ph=${ph} me=${me} on=${on} />` : html`<p class="hold"><${Avatar} id=${by?.pawn} s=${36} />${by?.name} sta scegliendo</p>`; break;
    case 'ask': body = html`<${Ask} app=${app} S=${S} ph=${ph} me=${me} on=${on} />`; break;
    case 'all': body = html`<${Everyone} app=${app} S=${S} ph=${ph} me=${me} on=${on} />`; break;
    case 'drink': text = ph.a === me || !ph.sel || ph.sel === ph.a ? cell.d : `${nameOf(S, ph.sel)} ha scelto.`; body = html`<${Drinkers} S=${S} ph=${ph} on=${on} me=${me} />`; break;
    case 'kiss': body = html`<p class="hold two">${ph.who.map(id => html`<${Avatar} key=${id} id=${playerOf(S, id)?.pawn} s=${42} />`)}<span>${list(ph.who.map(id => nameOf(S, id)))} ${ph.who.includes(me) ? 'rispondono' : 'decidono'} ognuno sul proprio telefono.</span></p>`; break;
    case 'pause': body = html`<${Pause} app=${app} ph=${ph} />`; if (mayForce(S, me, on)) foot = html`<${Btn} tone="plain" off=${room.pending('next')} onTap=${() => act('next')}>Riprendiamo subito<//>`; break;
  }
  if (force) foot = html`<${Btn} tone="plain" off=${room.pending('next')} onTap=${() => act('next')}>${ph.k === 'pick' || ph.k === 'opt' || ph.k === 'die' ? 'Salta e vai avanti' : 'Prosegui senza aspettare'}<//>`;
  return html`<section class=${cx('card', 'k-' + ph.k, S.players.length > 8 && 'crowd')} style=${groupColors(ph.c)}><${Head} i=${ph.c} who=${ph.a} S=${S} /><div class="card-b"><p class="card-d">${text}</p>${body}${foot && html`<div class="foot">${foot}</div>`}</div></section>`;
}

function Picker({ app, S, ph, me, on }) {
  const [sel, set] = useState([]); const { room } = app.ses; const busy = room.pending('pick');
  const many = ph.from.length === 4 || ph.from.length > 6; const tap = id => { play('pop'); set(s => s.includes(id) ? s.filter(x => x !== id) : ph.max === 1 ? [id] : s.length < ph.max ? [...s, id] : [...s.slice(1), id]); };
  const send = ids => app.act('pick', { ids }, AT);
  return html`<div class="picker"><h3>${pickTitle(S, ph)}</h3>${pickHint(ph) && html`<p class="hint">${pickHint(ph)}</p>`}
    <div class=${cx('choices', many && 'many')}>${ph.from.map(id => { const p = playerOf(S, id); return html`<button type="button" key=${id} data-pick=${id} class=${cx('choice', sel.includes(id) && 'on', !on.has(id) && 'away')} aria-pressed=${sel.includes(id)} disabled=${busy} onClick=${() => tap(id)}><${Avatar} id=${p.pawn} s=${ph.from.length > 9 ? 36 : many ? 42 : 52} /><${Name} t=${id === me ? 'Io' : p.name} w=${many ? 68 : 92} s=${14} min=${7.5} /></button>`; })}</div>
    <${Btn} big icon="check" off=${busy || sel.length < Math.max(1, ph.min)} onTap=${() => send(sel)}>Conferma<//>
    ${ph.min === 0 && html`<${Btn} tone="plain" off=${busy} onTap=${() => send([])}>${NONE_TEXT[ph.c] || 'Nessuno'}<//>`}</div>`;
}

const Tally = ({ S, ids, on, show, me }) => html`<ul class="tally">${ids.map(id => { const p = playerOf(S, id); return html`<li key=${id} class=${cx(show(id) === null && 'todo', !on.has(id) && 'away')}><${Avatar} id=${p.pawn} s=${34} /><${Name} t=${id === me ? 'Tu' : p.name} w=${60} s=${12.5} min=${7} /><span>${show(id) ?? html`<i class="wait3"></i>`}</span></li>`; })}</ul>`;

/** Categorie personali: ognuno risponde per se', nessuno deve dichiarare nulla in anticipo. */
function Ask({ app, S, ph, me, on }) {
  const { room } = app.ses; const done = ph.r[me] !== undefined || room.pending('ans'); const say = v => { if (v) { play('gulp'); buzz(40); } app.act('ans', { v }, AT); }; const cake = ph.c === 26 || ph.c === 27;
  return html`${!done ? html`<div class="stack ask"><h3>Riguarda te?</h3><div class="pair"><${Btn} big icon="mug" w=${84} sound=${null} onTap=${() => say(1)}>Bevo<//><${Btn} big tone="plain" w=${110} onTap=${() => say(0)}>Non io<//></div>${cake && html`<${Btn} tone="violet" icon="cake" sound=${null} onTap=${() => say(3)}>Oggi compio gli anni: bevo ×3<//>`}</div>` : null}
    <${Tally} S=${S} me=${me} on=${on} ids=${S.players.map(p => p.id)} show=${id => ph.r[id] === undefined ? null : ph.r[id] ? html`<b class="x">×${ph.r[id]}</b>` : html`<em>no</em>`} />`;
}

function Everyone({ app, S, ph, me, on }) {
  const { room } = app.ses; const v = ph.r[me]; const busy = room.pending('roll');
  return html`${v ? html`<p class="hold own"><${Die} v=${v} s=${54} /><span>Il tuo tiro: <b>${v}</b></span></p>` : html`<${Btn} big icon="dice" sound="shake" off=${busy} onTap=${() => { buzz(30); app.act('roll', {}, AT); }}>${busy ? 'Rotola…' : 'Tira anche tu'}<//>`}
    <${Tally} S=${S} me=${me} on=${on} ids=${S.players.map(p => p.id)} show=${id => ph.r[id] ? html`<${Die} v=${ph.r[id]} s=${26} />` : null} />`;
}

function Pause({ app, ph }) {
  useBeat(500); const left = Math.max(0, Math.ceil((ph.until - app.ses.room.now()) / 1000));
  return html`<p class="clock" role="timer">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</p>`;
}

/** L'avviso che non si puo' perdere: schermo intero, suono, vibrazione. */
function Alert({ app, S, me, extra, kiss }) {
  const { room } = app.ses; const ph = S.ph; const step = S.step; const [quit, setQuit] = useState(false); const first = useRef(null); const w = Math.min(innerWidth, 460) - 56;
  useEffect(() => { play('drink'); buzz(kiss ? [120, 80, 120] : [220, 90, 220, 90, 380]); first.current?.querySelector('button')?.focus({ preventScroll: true }); const old = document.title; document.title = kiss ? 'Rispondi al drago' : 'Tocca a te: bevi!'; return () => { document.title = old; }; }, []);
  if (kiss) { const other = ph.who.find(id => id !== me); const ask = nameOf(S, other); return html`<div class="alert kiss" role="alertdialog" aria-label="Bacio o bevuta" ref=${first}><div class="alert-in"><p class="al-top">Bacio del drago</p><${Avatar} id=${playerOf(S, other)?.pawn} s=${132} /><div class="al-ask"><h2>Tu e ${ask}:</h2><h2><${Big} t="VI BACIATE?" w=${w} s=${34} /></h2></div><p class="al-why">Rispondete ognuno sul proprio telefono. Se anche uno solo non se la sente bevete ×3 tutti e due, e il gioco non dirà chi è stato.</p><div class="al-act"><${Btn} big icon="lips" onTap=${() => app.act('kiss', { yes: true }, AT)}>Ci sto<//><${Btn} tone="soft" onTap=${() => app.act('kiss', { yes: false }, AT)}>Preferisco bere<//></div></div></div>`; }
  const n = extra ? extra.n : ph.d[me]; const text = extra ? (extra.w === 'bagno' ? 'Vescica di drago: prima di andare in bagno bevi ×3.' : 'La partita è andata avanti, ma questo ti restava da bere.') : why(S, me);
  const done = () => { play('gulp'); buzz(40); if (extra) { app.doneExtra.add(extra.id); app.act('okx', { id: extra.id }); } else app.act('ok', {}, { step }); };
  if (quit) return html`<div class="alert" role="alertdialog" aria-label="Abbandoni la partita?" ref=${first}><div class="alert-in"><p class="al-top">Abbandono</p><div class="al-ask"><h2><${Big} t="LASCI IL TAVOLO?" w=${w} s=${34} /></h2></div><p class="al-why">Perdi il posto e i progressi. Gli altri continuano senza di te.</p><div class="al-act"><${Btn} big onTap=${() => setQuit(false)}>Resto in gioco<//><${Btn} tone="soft" icon="exit" onTap=${() => app.leave()}>Sì, abbandono<//></div></div></div>`;
  return html`<div class="alert" role="alertdialog" aria-label=${`Tocca a te: bevi per ${n}`} ref=${first}><div class="alert-in"><p class="al-top">Tocca a te</p><div class="al-big"><span style=${{ fontSize: fit('BEVI', w, 128, 40, WIDE) + 'px' }}>BEVI</span><b>×${n}</b></div><div class="al-mug"><${Icon} n="mug" s=${112} /></div><p class="al-why">${text}</p><div class="al-act"><${Btn} big icon="check" sound=${null} onTap=${done}>Ho bevuto<//><${Btn} tone="soft" icon="exit" onTap=${() => setQuit(true)}>Abbandono<//></div></div></div>`;
}

function End({ app, S, me, boss }) {
  const { room } = app.ses; const [tab, setTab] = useState('nido'); const rows = ranking(S); const win = rows[0]; const top = Math.max(...S.players.map(p => p.sips)); const isBoss = boss === me; const w = Math.min(innerWidth, 460);
  const list = tab === 'nido' ? rows : [...rows].sort((a, b) => b.sips - a.sips); const place = p => (p.pos >= 71 ? 'al nido' : p.pos ? `casella ${p.pos}` : 'a START'); const stand = [rows[1], rows[0], rows[2]];
  return html`<div class="end ivory"><div class="scroll"><${Title} over="Partita finita" w=${w - 40} s=${40}>${S.win === me ? 'Sei un drago!' : 'C’è un drago!'}<//>
    <div class="stand">${stand.map((p, i) => (p ? html`<span key=${p.id} class=${cx('st-p', i === 1 && 'one')}><${Avatar} id=${p.pawn} s=${(i === 1 ? 92 : 68) * (innerHeight < 700 ? 0.8 : 1)} crown=${i === 1} /><b>${p.pos >= 71 ? 'Nido' : p.pos}</b></span>` : null))}</div>
    <div class="best"><${Laurel} /><div><small>Il drago di stasera</small><${Big} t=${win.name.toUpperCase()} w=${w - 150} s=${30} /><small>${win.sips === 1 ? '1 sorso' : `${win.sips} sorsi`}</small></div><${Laurel} flip /></div>
    <${Segments} value=${tab} onPick=${setTab} items=${[['nido', 'Classifica'], ['sorsi', 'Sorsi'], ['numeri', 'Statistiche']]} />
    ${tab === 'numeri' ? html`<${Stats} S=${S} rows=${rows} me=${me} place=${place} />` : html`<ol class="ranks">${list.map((p, i) => html`<li key=${p.id} class=${cx(p.id === me && 'me')}><b class="n">${i + 1}</b><${Avatar} id=${p.pawn} s=${42} /><span class="who"><b>${p.name}</b><small>${tab === 'nido' ? place(p) : top > 0 && p.sips === top ? 'gola di drago' : place(p)}</small></span><span class="sips">${tab === 'nido' ? (p.pos >= 71 ? html`<${Icon} n="crown" s=${26} />` : p.pos) : html`<${Icon} n="drop" s=${16} />${p.sips}`}</span></li>`)}</ol>`}</div>
    <footer class="bar">${isBoss ? html`<${Btn} big icon="again" off=${room.pending('rematch') || S.players.length < 2} onTap=${() => app.act('rematch')}>Rivincita<//><div class="pair-soft"><${Btn} tone="soft" off=${S.players.length < 2} onTap=${() => app.act('seats')}>Nuovi posti<//><${Btn} tone="soft" onTap=${() => app.act('lobby')}>Torna alla lobby<//></div>` : html`<p class="wait"><span><b>${nameOf(S, boss)}</b> può far partire la rivincita</span></p>`}</footer></div>`;
}
