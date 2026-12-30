// I posti si decidono toccando i telefoni a giro: ogni tocco e' un posto, in senso orario.
import { html, Btn, Icon, Avatar, Name, Big, Sheet, useState, useEffect, useRef, cx, pawnColor, pawnInk } from './kit.js';
import { managerOf, seatOrder, seatsDone, playerOf } from '../engine/engine.js';
import { play, buzz } from '../app/sound.js';

/** Chi guida il tavolo sposta le persone su e giu'. Si salva tutto insieme, cosi' la rete lenta non mescola i tocchi. */
function Order({ app, S, start, onClose }) {
  const [list, setList] = useState(start); const [moved, setMoved] = useState(null); const ids = list.filter(id => playerOf(S, id)); for (const id of start) if (!ids.includes(id)) ids.push(id);
  const go = (k, d) => { const n = [...ids]; [n[k], n[k + d]] = [n[k + d], n[k]]; play('tap'); setMoved(n[k + d]); setList(n); };
  return html`<main class="seats ok violet"><div class="seats-top short"><p class="over">Ordine dei posti</p><p>Il primo comincia. Chi è <b>sotto</b> siede alla <b>sinistra</b> di chi è sopra.</p></div>
    <ol class="order scroll">${ids.map((id, k) => { const p = playerOf(S, id); return html`<li key=${id} class=${cx(moved === id && 'moved')}><i>${k + 1}</i><${Avatar} id=${p.pawn} s=${42} /><b><${Name} t=${p.name} w=${Math.min(innerWidth, 460) - 262} s=${18} min=${9} /></b><button type="button" class="up" aria-label=${`Sposta su ${p.name}`} disabled=${k === 0} onClick=${() => go(k, -1)}><${Icon} n="left" s=${24} /></button><button type="button" class="down" aria-label=${`Sposta giù ${p.name}`} disabled=${k === ids.length - 1} onClick=${() => go(k, 1)}><${Icon} n="left" s=${24} /></button></li>`; })}</ol>
    <footer class="bar"><${Btn} big icon="check" onTap=${() => { app.act('seatSort', { o: ids }); onClose(); }}>Salva ordine<//><${Btn} tone="soft" sound="back" onTap=${onClose}>Annulla<//></footer></main>`;
}

/** Tavolo rotondo visto dall'alto. Il proprio posto sta in basso, quindi chi e' a sinistra si vede a sinistra. */
export function Table({ S, order, me, size = 300, total = S.players.length, last }) {
  const n = Math.max(total, 2); const mine = Math.max(0, order.indexOf(me)); const r = size / 2; const d = Math.min(68, size * 0.98 * Math.PI / n * 0.6);
  return html`<div class="table" style=${{ width: size + 'px', height: size + 'px' }}><div class="disc"></div>
    ${Array.from({ length: n }, (_, k) => {
      const a = Math.PI / 2 + (k - mine) * Math.PI * 2 / n; const R = r - d * 0.44; const p = order[k] && playerOf(S, order[k]);
      return html`<div key=${k} class=${cx('seat', p && 'full', p && p.id === me && 'me', p && p.id === last && 'last')} style=${{ width: d + 'px', left: r + Math.cos(a) * R + 'px', top: r + Math.sin(a) * R + 'px' }}>${p ? html`<${Avatar} id=${p.pawn} s=${d} /><${Name} t=${p.name} w=${Math.max(d, 64)} s=${13} min=${7.5} />` : html`<span class="chair">${k + 1}</span>`}</div>`;
    })}<svg class="spin" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 22a28 28 0 1 1-24.2 14" /><path class="tip" d="M43 13l12 9-12 9z" transform="rotate(4 50 22)" /></svg></div>`;
}

export function Seats({ app, S }) {
  const { room } = app.ses; const me = room.me.pid; const on = room.online(); const boss = managerOf(S, on); const isBoss = boss === me; const acts = S.seats.acts;
  const order = seatOrder(S); const tapped = acts.filter(a => !a[1]).map(a => a[0]); const last = playerOf(S, tapped[tapped.length - 1]); const mine = order.indexOf(me); const done = seatsDone(S);
  const [skip, setSkip] = useState(false); const [sort, setSort] = useState(false); const pending = room.pending('tap'); const count = useRef(tapped.length); const vw = Math.min(innerWidth, 460); const size = Math.min(vw - 56, Math.max(200, innerHeight * 0.36)); const w = vw - 44;
  useEffect(() => { if (!done) setSort(false); }, [done]); // qualcuno e' entrato o uscito: l'ordine si rifa' da capo
  useEffect(() => { if (tapped.length > count.current) { const own = tapped[tapped.length - 1] === me; play('seat', tapped.length - 1); buzz(own ? [30, 40, 90] : 25); } count.current = tapped.length; }, [tapped.length]);
  const bossName = playerOf(S, boss)?.name; const skipped = acts.some(a => a[0] === me && a[1]);
  const canTap = !done && (mine < 0 || skipped) && (tapped.length > 0 || isBoss);
  const tap = e => { if (e.target.closest?.('[data-stop]')) return; if (!canTap || room.pending('tap')) return; buzz(20); app.act('tap', {}, { step: true }); };
  if (done && sort && isBoss) return html`<${Order} app=${app} S=${S} start=${order} onClose=${() => setSort(false)} />`;
  if (done) {
    const n = order.length; const L = playerOf(S, order[(mine + 1) % n]), R = playerOf(S, order[(mine - 1 + n) % n]);
    return html`<main class="seats ok violet"><div class="seats-top"><p class="over">Guardatevi intorno</p><h1><${Big} t="È GIUSTO COSÌ?" w=${w} s=${32} /></h1><p>${n === 2 ? html`Siete tu e <b>${L.name}</b>.` : html`Alla tua sinistra <b>${L.name}</b>, alla tua destra <b>${R.name}</b>.`}</p></div>
      <${Table} S=${S} order=${order} me=${me} size=${size} />
      ${n > 2 ? html`<div class="lr"><span><${Icon} n="left" s=${20} /><${Name} t=${L.name} w=${112} s=${18} /></span><span><${Name} t=${R.name} w=${112} s=${18} /><${Icon} n="right" s=${20} /></span></div>` : null}
      <footer class="bar">${isBoss ? html`<${Btn} big icon="check" off=${room.pending('seatOk') || room.pending('seatSort')} onTap=${() => app.act('seatOk')}>Tutto giusto<//><div class="pair-soft"><${Btn} tone="soft" onTap=${() => setSort(true)}>Cambia ordine<//><${Btn} tone="soft" onTap=${() => app.act('seatReset')}>Rifacciamo<//></div>` : html`<p class="wait"><span><b>${bossName}</b> conferma i posti e si parte</span></p>`}</footer></main>`;
  }
  const seated = mine >= 0 && !skipped;
  return html`<main class=${cx('seats violet', seated && 'seated', canTap && 'live', pending && 'press')} style=${{ '--pc': pawnColor(playerOf(S, me)?.pawn), '--pi': pawnInk(playerOf(S, me)?.pawn) }}>
    <button type="button" class="tapzone" aria-label=${canTap ? 'Tocca: è il tuo posto' : 'In attesa'} disabled=${!canTap} onPointerDown=${tap} onClick=${tap}></button>
    <div class="seats-top">${seated ? html`<p class="over">Fatto</p><h1 class="seatno">Posto ${mine + 1}</h1><p>${tapped.length < S.players.length ? 'Ora tocca a chi siede alla tua sinistra, e così via.' : ''}</p>`
      : !last ? (isBoss ? html`<p class="over">Il giro dei posti</p><h1><${Big} t="COMINCIA TU" w=${w} s=${36} /></h1><p>Tocca lo schermo: sei il posto 1. Poi tocca chi siede alla tua <b>sinistra</b>, e così via in senso orario.</p>` : html`<p class="over">Il giro dei posti</p><h1><${Big} t=${`Comincia ${bossName}`.toUpperCase()} w=${w} s=${36} /></h1><p>Tocca il tuo schermo solo quando ha toccato la persona alla tua <b>destra</b>.</p>`)
      : html`<p class="over">Ha toccato</p><${Big} t=${last.name} w=${w} s=${50} /><p class="ask">Sei alla sua sinistra? <b>Tocca!</b></p><small>Tocca quando ha toccato la persona alla tua destra.</small>`}</div>
    <${Table} S=${S} order=${tapped} me=${me} size=${size} last=${last?.id} />
    ${canTap ? html`<div class="finger"><${Icon} n="hand" s=${40} /></div>` : null}
    ${isBoss ? html`<footer class="bar seat-tools" data-stop><button type="button" disabled=${!acts.length} onClick=${() => { play('back'); app.act('seatUndo'); }}><${Icon} n="undo" s=${22} />Annulla ultimo</button><button type="button" disabled=${!acts.length} onClick=${() => { play('back'); app.act('seatReset'); }}><${Icon} n="restart" s=${22} />Ricomincia</button><button type="button" onClick=${() => { play('tap'); setSkip(true); }}><${Icon} n="sleep" s=${22} />Salta</button></footer>` : html`<footer class="bar"><p class="wait"><span>${S.players.length - acts.length === 1 ? 'Manca una persona' : `Mancano ${S.players.length - acts.length} persone`}</span></p></footer>`}
    ${skip && html`<${Sheet} title="Chi non può toccare?" onClose=${() => setSkip(false)}><p>Va in fondo al giro. Se torna in tempo può ancora toccare.</p><div class="rows">${S.players.filter(p => !acts.some(a => a[0] === p.id)).map(p => html`<button type="button" key=${p.id} class="row" onClick=${() => { app.act('seatSkip', { p: p.id }); setSkip(false); }}><${Avatar} id=${p.pawn} s=${40} /><b>${p.name}</b><small>${on.has(p.id) ? 'c’è' : 'assente'}</small></button>`)}</div><${Btn} tone="plain" onTap=${() => { setSkip(false); app.act('lobby'); }}>Torna alla lobby<//><//>`}
  </main>`;
}
