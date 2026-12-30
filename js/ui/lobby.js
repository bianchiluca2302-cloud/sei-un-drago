// Sala d'attesa: invito, pedine, giocatori, regole di casa.
import { html, Btn, Icon, Pawn, Name, Sheet, Round, useState, useMemo, cx } from './kit.js';
import { NameField } from './home.js';
import { cleanName, sameName } from '../engine/names.js';
import { PAWNS, MIN_PLAYERS, MAX_PLAYERS, managerOf } from '../engine/engine.js';
import { PAWN_INFO } from '../gfx/pawn-info.js';
import qrcode from '../../vendor/qrcode-2.0.4.js';

/** QR disegnato qui, senza servizi esterni. */
export function Qr({ text }) {
  const { n, d } = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return { n, d }; }, [text]);
  return html`<svg class="qr" viewBox=${`-3 -3 ${n + 6} ${n + 6}`} role="img" aria-label="QR per entrare nella stanza" shape-rendering="crispEdges"><rect x="-3" y="-3" width=${n + 6} height=${n + 6} fill="#fff" /><path d=${d} fill="#1b1030" /></svg>`;
}

export function Invite({ app, code }) {
  return html`<div class="invite-card"><${Qr} text=${app.link()} /><div class="invite-r"><small>Codice</small><b class="code">${code}</b><${Btn} tone="jade" icon="share" onTap=${() => app.share()}>Invita<//></div></div>`;
}

export function Lobby({ app, S }) {
  const { room } = app.ses; const me = room.me.pid; const on = room.online(); const boss = managerOf(S, on); const mine = S.players.find(p => p.id === me); const isBoss = boss === me;
  const [edit, setEdit] = useState(false); const [kick, setKick] = useState(null);
  const owner = Object.fromEntries(S.players.filter(p => p.pawn).map(p => [p.pawn, p]));
  const wish = app.wish && !owner[app.wish] ? app.wish : null; const chosen = wish || mine.pawn; const few = S.players.length < MIN_PLAYERS;
  const bossName = S.players.find(p => p.id === boss)?.name;
  return html`<main class="lobby"><div class="scroll">
    <header class="lobby-h"><h1>La tana di ${S.players.find(p => p.id === S.owner)?.name || bossName}</h1><${Round} icon="menu" label="Menu" onTap=${() => app.open('menu')} badge=${app.newer} /></header>
    <${Invite} app=${app} code=${S.code} />
    <section class="panel"><h2>${chosen ? 'La tua pedina' : 'Scegli la tua pedina'}</h2>
      <div class="pawns">${PAWNS.map(w => { const p = owner[w]; const mineW = chosen === w; const taken = p && p.id !== me; return html`<button type="button" key=${w} data-pawn=${w} class=${cx('pw', mineW && 'on', taken && 'taken')} style=${{ '--pc': PAWN_INFO[w].color }} aria-pressed=${mineW} aria-label=${PAWN_INFO[w].name + (taken ? `, già di ${p.name}` : '')} disabled=${taken} onClick=${() => app.pickPawn(w)}><${Pawn} id=${w} s=${60} />${taken ? html`<${Name} t=${p.name} w=${58} s=${12} min=${7.5} />` : html`<small>${mineW ? 'tua' : PAWN_INFO[w].name}</small>`}</button>`; })}</div></section>
    <section class="panel"><h2>Al tavolo <em>${S.players.length} su ${MAX_PLAYERS}</em></h2>
      <ul class="people">${S.players.map(p => { const here = on.has(p.id); return html`<li key=${p.id} data-player=${p.id} class=${cx(!here && 'away', p.id === me && 'me')}><${Pawn} id=${p.id === me ? chosen : p.pawn} s=${46} /><span class="who"><b>${p.name}</b><small>${[p.id === me && 'sei tu', p.id === boss && 'capotavola', !here && 'assente', !(p.id === me ? chosen : p.pawn) && 'sta scegliendo'].filter(Boolean).join(' · ') || 'c’è'}</small></span>
        ${p.id === me ? html`<button type="button" class="mini" aria-label="Cambia nome" onClick=${() => setEdit(true)}><${Icon} n="edit" s=${20} /></button>` : isBoss ? html`<button type="button" class="mini" aria-label=${'Togli ' + p.name} onClick=${() => setKick(p)}><${Icon} n="close" s=${18} /></button>` : null}</li>`; })}</ul></section>
    <section class="panel"><label class=${cx('switch', !isBoss && 'ro')}><span><b>Per vincere serve il tiro esatto</b><small>${S.opt.exact ? 'Chi supera il nido rimbalza indietro.' : 'Basta arrivare al nido o superarlo.'}</small></span><input type="checkbox" checked=${S.opt.exact} disabled=${!isBoss} onChange=${e => app.act('opt', { exact: e.target.checked })} /><i></i></label></section>
    <p class="fine">Gioco per maggiorenni. Si può sempre bere acqua o passare.</p>
  </div>
  <footer class="bar">${isBoss ? html`<${Btn} big icon="people" off=${few || room.pending('seats')} onTap=${() => app.act('seats')}>${few ? 'Aspetta gli altri' : 'Decidiamo i posti'}<//>` : html`<p class="wait"><b>${bossName}</b> dà il via quando ci siete tutti.</p>`}</footer>
  ${edit && html`<${Rename} app=${app} S=${S} me=${mine} onClose=${() => setEdit(false)} />`}
  ${kick && html`<${Confirm} title=${`Togliere ${kick.name}?`} text="Libera il posto al tavolo. Se ha ancora il codice può rientrare." yes="Togli" onYes=${() => { app.act('kick', { p: kick.id }); setKick(null); }} onClose=${() => setKick(null)} />`}
  </main>`;
}

function Rename({ app, S, me, onClose }) {
  const [v, setV] = useState(me.name); const [err, setErr] = useState(null);
  const ok = () => { const n = cleanName(v); if (!n) return setErr('Scrivi un nome che si possa leggere.'); const t = S.players.find(p => p.id !== me.id && sameName(p.name, n)); if (t) return setErr(`C’è già ${t.name} al tavolo: aggiungi qualcosa per distinguervi.`); if (n !== me.name) app.rename(n); onClose(); };
  return html`<${Sheet} title="Cambia nome" icon="edit" onClose=${onClose}><${NameField} label="Il tuo nome" value=${v} error=${err} onInput=${x => { setV(x); setErr(null); }} onEnter=${ok} /><${Btn} onTap=${ok}>Salva<//><//>`;
}

export function Confirm({ title, text, yes, no = 'Annulla', onYes, onClose, tone = 'ember', icon }) {
  return html`<${Sheet} title=${title} icon=${icon} onClose=${onClose} class="confirm"><p>${text}</p><${Btn} tone=${tone} onTap=${onYes}>${yes}<//><${Btn} tone="cream" sound="back" onTap=${onClose}>${no}<//><//>`;
}
