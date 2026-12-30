// Ingresso: nome, crea o entra. E la porta della stanza per chi non e' ancora al tavolo.
import { html, Btn, Icon, Pawn, Name, useState, useRef, useEffect, cx } from './kit.js';
import { limitName, cleanName, sameName } from '../engine/names.js';
import { CODE_CHARS, CODE_LEN, isCode } from '../engine/validate.js';
import { rightOf, leftOf, playerOf, MAX_PLAYERS } from '../engine/engine.js';
import { asset } from '../version.js';

export const onlyCode = t => Array.from(String(t).toUpperCase()).filter(c => CODE_CHARS.includes(c)).join('').slice(0, CODE_LEN);

export function NameField({ value, onInput, error, onEnter, label = 'Come ti chiami?', auto }) {
  return html`<label class="field"><span class="lab">${label}</span>
    <input class=${cx('inp', error && 'bad')} type="text" name="soprannome" value=${value} placeholder="Il tuo nome" autocomplete="nickname" autocapitalize="words" autocorrect="off" spellcheck=${false} enterkeyhint="go" maxlength="48" autofocus=${auto}
      onInput=${e => { const v = limitName(e.target.value); if (e.target.value !== v && !e.isComposing) e.target.value = v; onInput(v); }} onKeyDown=${e => { if (e.key === 'Enter' && !e.isComposing) { e.target.blur(); onEnter?.(); } }} />
    ${error ? html`<span class="err" role="alert">${error}</span>` : null}</label>`;
}

export function Home({ app }) {
  const [name, setName] = useState(app.name); const [code, setCode] = useState(app.invite || ''); const [open, setOpen] = useState(!!app.invite); const [err, setErr] = useState(null);
  const codeRef = useRef(null);
  useEffect(() => { if (app.invite) { setCode(app.invite); setOpen(true); } }, [app.invite]);
  const check = () => { const n = cleanName(name); if (!n) { setErr({ name: 'Scrivi il tuo nome per sederti al tavolo.' }); return null; } return n; };
  const create = () => { const n = check(); if (n) app.create(n); };
  const enter = () => { const n = check(); if (!n) return; if (!isCode(code)) { setErr({ code: `Il codice ha ${CODE_LEN} caratteri: controllalo sul telefono di chi ti ha invitato.` }); codeRef.current?.focus(); return; } app.join(code, n); };
  const invited = !!app.invite;
  return html`<main class="home">
    <div class="hero"><img src=${asset('assets/home.webp')} alt="" width="860" height="1000" fetchpriority="high" /><h1><span>Sei un</span><b>drago</b></h1></div>
    <section class="panel home-panel">
      ${app.back ? html`<button type="button" class="resume" onClick=${() => app.resume()}><${Icon} n="dragon" s=${30} /><span><b>Sei ancora nella partita ${app.back.code}</b><small>Tocca per tornare al tuo posto</small></span><${Icon} n="chevron" s=${22} /></button>` : null}
      <${NameField} value=${name} error=${err?.name} onInput=${v => { setName(v); setErr(null); }} onEnter=${invited || open ? enter : undefined} />
      ${invited ? html`
        <div class="invite"><span>Ti aspettano nella stanza</span><b class="code">${app.invite}</b></div>
        <${Btn} big icon="flag" onTap=${enter}>Entra<//>
        <button type="button" class="link" onClick=${() => { app.clearInvite(); setOpen(false); setCode(''); }}>Non è il tuo tavolo? Creane uno</button>`
      : open ? html`
        <label class="field"><span class="lab">Codice della stanza</span>
          <input ref=${codeRef} class=${cx('inp code', err?.code && 'bad')} type="text" name="codice" value=${code} placeholder="••••••" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck=${false} enterkeyhint="go" autofocus
            onInput=${e => { const v = onlyCode(e.target.value); e.target.value = v; setCode(v); setErr(null); }} onKeyDown=${e => { if (e.key === 'Enter') { e.target.blur(); enter(); } }} />
          ${err?.code ? html`<span class="err" role="alert">${err.code}</span>` : null}</label>
        <${Btn} big icon="flag" onTap=${enter}>Entra<//>
        <button type="button" class="link" onClick=${() => { setOpen(false); setErr(null); }}>Torna indietro</button>`
      : html`
        <${Btn} big icon="plus" onTap=${create}>Crea partita<//>
        <${Btn} tone="cream" onTap=${() => setOpen(true)}>Ho un codice<//>`}
      <p class="fine">Gioco per maggiorenni. Si può sempre bere acqua o passare.</p>
    </section>
  </main>`;
}

/** Attesa e problemi: una cosa sola per volta, con una via d'uscita. */
export function Waiting({ app }) {
  const m = app.trouble;
  return html`<main class="mid"><div class="panel mid-panel">
    <div class=${cx('egg', m && 'still')}><${Pawn} id="uovo" s=${132} /></div>
    ${m ? html`<h2>${m.title}</h2><p>${m.text}</p>${m.retry && html`<${Btn} onTap=${m.retry}>${m.retryLabel || 'Riprova'}<//>`}<${Btn} tone="cream" onTap=${() => app.goHome()}>Torna all’inizio<//>`
      : html`<h2>${app.waiting || 'Un attimo…'}</h2><p>${app.ses && !app.ses.room.connected ? 'Mi sto collegando.' : 'Il drago apre la porta.'}</p><button type="button" class="link" onClick=${() => app.goHome()}>Annulla</button>`}
  </div></main>`;
}

/** Alla porta: scelta del nome se e' occupato, del posto se si gioca gia', o ritorno al proprio posto. */
export function Gate({ app, S }) {
  const { room } = app.ses; const on = room.online();
  const [name, setName] = useState(app.name); const [err, setErr] = useState(null); const [after, setAfter] = useState(null); const [back, setBack] = useState(null);
  const away = S.players.filter(p => !on.has(p.id)); const playing = S.phase === 'play' || S.phase === 'end'; const full = S.players.length >= MAX_PLAYERS;
  const n = cleanName(name); const twin = n && S.players.find(p => sameName(p.name, n)); const busy = room.pending('join') || room.pending('claim');
  const problem = app.gate?.code === 'name' && twin ? `C’è già ${twin.name} al tavolo: aggiungi qualcosa per distinguervi.` : err;
  const go = () => { if (!n) return setErr('Scrivi il tuo nome per sederti al tavolo.'); if (twin) return setErr(`C’è già ${twin.name} al tavolo: aggiungi qualcosa per distinguervi.`); if (playing && !after) return setErr('Scegli accanto a chi sei seduto.'); app.sit(n, after); };
  if (app.claim) {
    const target = playerOf(S, app.claim.target);
    return html`<main class="mid"><div class="panel mid-panel"><${Pawn} id=${target?.pawn} s=${120} /><h2>Chiedo al capotavola</h2><p>Quando conferma che sei ${target?.name || 'tu'}, riprendi posto, pedina e sorsi.</p><button type="button" class="link" onClick=${() => app.dropClaim()}>Annulla</button></div></main>`;
  }
  return html`<main class="scroll gate"><section class="panel">
    <h2>Stanza ${S.code}</h2>
    <p class="lead">${full ? 'Il tavolo è pieno: si gioca al massimo in dodici.' : playing ? 'La partita è già cominciata: scegli dove siedi e parti da START.' : `Al tavolo: ${S.players.map(p => p.name).join(', ')}.`}</p>
    ${!full && html`<${NameField} value=${name} error=${problem} onInput=${v => { setName(v); setErr(null); app.gate = null; }} onEnter=${go} />`}
    ${twin && !on.has(twin.id) && html`<button type="button" class="resume" disabled=${busy} onClick=${() => app.askSeat(twin.id)}><${Pawn} id=${twin.pawn} s=${44} /><span><b>${twin.name} sei tu?</b><small>Riprendi il tuo posto</small></span><${Icon} n="chevron" s=${22} /></button>`}
    ${!full && playing && html`<h3>Tra chi siedi?</h3><div class="gaps">${S.players.map(p => { const l = playerOf(S, leftOf(S, p.id)); return html`<button type="button" key=${p.id} class=${cx('gap', after === p.id && 'on')} aria-pressed=${after === p.id} onClick=${() => { setAfter(p.id); setErr(null); }}>
      <span class="gap-p"><${Pawn} id=${l.pawn} s=${40} /><${Name} t=${l.name} w=${96} /><small>alla tua sinistra</small></span><i class="you">tu</i><span class="gap-p"><${Pawn} id=${p.pawn} s=${40} /><${Name} t=${p.name} w=${96} /><small>alla tua destra</small></span></button>`; })}</div>`}
    ${!full && html`<${Btn} big icon="flag" off=${busy} onTap=${go}>${busy ? 'Un attimo…' : 'Siediti'}<//>`}
    ${away.length ? html`<div class="comeback"><h3>Eri già al tavolo?</h3><p>Se hai cambiato telefono o browser, tocca il tuo nome.</p>
      ${away.map(p => html`<button type="button" key=${p.id} class=${cx('row', back === p.id && 'on')} disabled=${busy} onClick=${() => { setBack(p.id); app.askSeat(p.id); }}><${Pawn} id=${p.pawn} s=${40} /><b>${p.name}</b><small>${playing ? `casella ${p.pos}` : 'assente'}</small></button>`)}</div>` : null}
    <button type="button" class="link" onClick=${() => app.goHome()}>Torna all’inizio</button>
  </section></main>`;
}
