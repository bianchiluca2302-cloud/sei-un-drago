// Sala d'attesa: invito, pedine, giocatori, regole di casa.
import { html, Btn, Icon, Pawn, Avatar, Faces, Pill, Title, Segments, Name, Sheet, useState, useMemo, cx } from './kit.js';
import { NameField, SexField } from './home.js';
import { cleanName, sameName } from '../engine/names.js';
import { PAWNS, MIN_PLAYERS, MAX_PLAYERS, managerOf } from '../engine/engine.js';
import { PAWN_INFO } from '../gfx/pawn-info.js';
import { play } from '../app/sound.js';
import qrcode from '../../vendor/qrcode-2.0.4.js';

/** QR disegnato qui, senza servizi esterni. */
export function Qr({ text }) {
  const { n, d } = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return { n, d }; }, [text]);
  return html`<svg class="qr" viewBox=${`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label="QR per entrare nella stanza" shape-rendering="crispEdges"><rect x="-2" y="-2" width=${n + 4} height=${n + 4} fill="#fff" /><path d=${d} fill="#0b0a0d" /></svg>`;
}

export function Invite({ app, code }) {
  return html`<div class="invite-card"><${Qr} text=${app.link()} /><p>Inquadra il QR o scrivi il codice</p><b class="code">${code}</b><${Btn} tone="violet" icon="share" onTap=${() => app.share()}>Manda il link<//></div>`;
}

export function Lobby({ app, S }) {
  const { room } = app.ses; const me = room.me.pid; const on = room.online(); const boss = managerOf(S, on); const mine = S.players.find(p => p.id === me); const isBoss = boss === me;
  const [edit, setEdit] = useState(false); const [kick, setKick] = useState(null); const [tab, setTab] = useState(() => S.players.length < 2 ? 'invito' : mine.pawn ? 'tavolo' : 'pedina');
  const owner = Object.fromEntries(S.players.filter(p => p.pawn).map(p => [p.pawn, p]));
  const wish = app.wish && !owner[app.wish] ? app.wish : null; const chosen = wish || mine.pawn; const few = S.players.length < MIN_PLAYERS; const w = Math.min(innerWidth, 460) - 48;
  const bossName = S.players.find(p => p.id === boss)?.name; const host = S.players.find(p => p.id === S.owner)?.name || bossName;
  return html`<main class="lobby ivory"><div class="scroll">
    <header class="lob-h"><button type="button" class="ghost" aria-label="Menu" onClick=${() => { play('tap'); app.open('menu'); }}><${Icon} n="menu" s=${30} />${app.newer ? html`<i class="dot"></i>` : null}</button><div class="glass"><${Faces} ids=${S.players.map(p => p.id === me ? chosen : p.pawn)} s=${40} max=${5} /></div><button type="button" class="ghost" aria-label="Invita" onClick=${() => { play('tap'); app.share(); }}><${Icon} n="share" s=${28} /></button></header>
    <div class="lob-p"><span class="glass code">${S.code}</span><span class="glass">${S.players.length === 1 ? '1 giocatore' : `${S.players.length} giocatori`}</span></div>
    <${Title} over=${`La tana di ${host}`} w=${w} s=${32}>${tab === 'invito' ? 'Chiama gli altri' : tab === 'pedina' ? 'Scegli chi sei' : 'Chi gioca'}<//>
    <${Segments} value=${tab} onPick=${setTab} items=${[['pedina', 'Pedina', !chosen && tab !== 'pedina'], ['tavolo', 'Al tavolo'], ['invito', 'Invita']]} />
    ${tab === 'invito' ? html`<${Invite} app=${app} code=${S.code} />` : null}
    ${tab === 'pedina' ? html`<div class="pawns">${PAWNS.map(k => { const p = owner[k]; const mineK = chosen === k; const taken = p && p.id !== me; return html`<button type="button" key=${k} data-pawn=${k} class=${cx('pw', mineK && 'on', taken && 'taken')} aria-pressed=${mineK} aria-label=${PAWN_INFO[k].name + (taken ? `, già di ${p.name}` : '')} disabled=${taken} onClick=${() => app.pickPawn(k)}><${Pawn} id=${k} s=${58} />${taken ? html`<${Name} t=${p.name} w=${70} s=${12.5} min=${7.5} />` : html`<small>${mineK ? 'sei tu' : PAWN_INFO[k].name}</small>`}</button>`; })}</div>` : null}
    ${tab === 'tavolo' ? html`<ul class="people">${S.players.map(p => { const here = on.has(p.id); const pw = p.id === me ? chosen : p.pawn; return html`<li key=${p.id} data-player=${p.id} class=${cx(!here && 'away', p.id === me && 'me')}><${Avatar} id=${pw} s=${46} crown=${p.id === boss} /><span class="who"><b>${p.name}</b><small>${[p.id === me && 'sei tu', p.id === boss && 'capotavola', !here && 'assente', !pw && 'sta scegliendo'].filter(Boolean).join(' · ') || 'c’è'}</small></span>
        ${p.id === me ? html`<button type="button" class="mini" aria-label="Cambia nome" onClick=${() => setEdit(true)}><${Icon} n="edit" s=${20} /></button>` : isBoss ? html`<button type="button" class="mini" aria-label=${'Togli ' + p.name} onClick=${() => setKick(p)}><${Icon} n="close" s=${18} /></button>` : null}</li>`; })}
        ${S.players.length < MAX_PLAYERS ? html`<li class="free"><button type="button" onClick=${() => { play('tap'); setTab('invito'); }}><i class="av spot"><${Icon} n="plus" s=${20} /></i><span><b>Posto libero</b><small>${MAX_PLAYERS - S.players.length === 1 ? 'Ne resta uno' : `Ne restano ${MAX_PLAYERS - S.players.length}`}: invita qualcuno</small></span></button></li>` : null}</ul>
      <label class=${cx('switch', !isBoss && 'ro')}><span><b>Per vincere serve il tiro esatto</b><small>${S.opt.exact ? 'Chi supera il nido rimbalza indietro.' : 'Basta arrivare al nido o superarlo.'}</small></span><input type="checkbox" checked=${S.opt.exact} disabled=${!isBoss} onChange=${e => app.act('opt', { exact: e.target.checked })} /><i></i></label>` : null}
    <p class="fine">Gioco per maggiorenni. Bevete con la testa.</p>
  </div>
  <footer class="bar">${isBoss ? html`<${Btn} big icon="people" off=${few || room.pending('seats')} onTap=${() => app.act('seats')}>${few ? 'Aspetta gli altri' : 'Decidiamo i posti'}<//>` : html`<p class="wait"><span><b>${bossName}</b> dà il via quando ci siete tutti</span></p>`}</footer>
  ${edit && html`<${Rename} app=${app} S=${S} me=${mine} onClose=${() => setEdit(false)} />`}
  ${kick && html`<${Confirm} title=${`Togliere ${kick.name}?`} text="Libera il posto al tavolo. Se ha ancora il codice può rientrare." yes="Togli" onYes=${() => { app.act('kick', { p: kick.id }); setKick(null); }} onClose=${() => setKick(null)} />`}
  </main>`;
}

function Rename({ app, S, me, onClose }) {
  const [v, setV] = useState(me.name); const [sex, setSex] = useState(me.sex); const [err, setErr] = useState(null);
  const ok = () => { const n = cleanName(v); if (!n) return setErr('Scrivi un nome che si possa leggere.'); const t = S.players.find(p => p.id !== me.id && sameName(p.name, n)); if (t) return setErr(`C’è già ${t.name} al tavolo: aggiungi qualcosa per distinguervi.`); if (sex && sex !== me.sex) app.setSex(sex); if (n !== me.name || sex !== me.sex) app.rename(n); onClose(); };
  return html`<${Sheet} title="Chi sei" onClose=${onClose}><${NameField} label="Il tuo nome" value=${v} error=${err} onInput=${x => { setV(x); setErr(null); }} onEnter=${ok} /><${SexField} value=${sex} onPick=${setSex} /><${Btn} onTap=${ok}>Salva<//><//>`;
}

/** Conferma. Con danger il tasto in evidenza e' quello che non fa danni. */
export function Confirm({ title, text, yes, no = 'Annulla', onYes, onClose, danger }) {
  const ok = html`<${Btn} key="si" tone=${danger ? 'plain' : 'main'} class=${danger && 'red'} onTap=${onYes}>${yes}<//>`, back = html`<${Btn} key="no" tone=${danger ? 'main' : 'plain'} sound="back" onTap=${onClose}>${no}<//>`;
  return html`<${Sheet} title=${title} onClose=${onClose} class="confirm"><p>${text}</p>${danger ? [back, ok] : [ok, back]}<//>`;
}
