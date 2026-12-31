// Ingresso: nome, crea o entra. E la porta della stanza per chi non e' ancora al tavolo.
import { html, Btn, Icon, Avatar, Faces, Pill, Pawn, Name, useState, useRef, useEffect, cx } from './kit.js';
import { limitName, cleanName, sameName } from '../engine/names.js';
import { CODE_CHARS, CODE_LEN, isCode } from '../engine/validate.js';
import { leftOf, playerOf, MAX_PLAYERS } from '../engine/engine.js';
import { asset } from '../version.js';
import { play } from '../app/sound.js';

export const onlyCode = t => Array.from(String(t).toUpperCase()).filter(c => CODE_CHARS.includes(c)).join('').slice(0, CODE_LEN);

export function NameField({ value, onInput, error, onEnter, label = 'Come ti chiami?', auto }) {
  return html`<label class="field"><span class="lab">${label}</span>
    <input class=${cx('inp', error && 'bad')} type="text" name="soprannome" value=${value} placeholder="Il tuo nome" autocomplete="nickname" autocapitalize="words" autocorrect="off" spellcheck=${false} enterkeyhint="go" maxlength="48" autofocus=${auto}
      onInput=${e => { const v = limitName(e.target.value); if (e.target.value !== v && !e.isComposing) e.target.value = v; onInput(v); }} onKeyDown=${e => { if (e.key === 'Enter' && !e.isComposing) { e.target.blur(); onEnter?.(); } }} />
    ${error ? html`<span class="err" role="alert">${error}</span>` : null}</label>`;
}

/** Serve alle caselle 10, 15 e 19: cosi' durante la partita non lo si chiede piu'. */
export function SexField({ value, onPick, error }) {
  return html`<div class="field sex"><span class="lab" id="sesso">Sei maschio o femmina?</span>
    <div class="sexes" role="radiogroup" aria-labelledby="sesso">${[['m', 'Maschio', 'male'], ['f', 'Femmina', 'female']].map(([k, t, i]) => html`<button type="button" key=${k} role="radio" data-sex=${k} aria-checked=${value === k} class=${cx(value === k && 'on', error && 'bad')} onClick=${() => { play('pop'); onPick(k); }}><${Icon} n=${i} s=${24} />${t}</button>`)}</div>
    ${error ? html`<span class="err" role="alert">${error}</span>` : null}</div>`;
}
const NO_SEX = 'Scegli: serve per le caselle dei maschi e delle ragazze.';

/** Scheda bianca con l'immagine incorniciata e i volti a cavallo del bordo. */
export function Poster({ faces, title, text, pills, children }) {
  return html`<section class="poster"><div class="pic"><img src=${asset('assets/home.webp')} alt="Il drago nel nido in cima al tabellone" width="1120" height="600" fetchpriority="high" /></div>
    <${Faces} ids=${faces} s=${46} max=${6} />
    <div class="poster-t"><div><h2>${title}</h2><p>${text}</p></div><div class="pills">${pills}</div></div>${children}</section>`;
}
export const Brand = ({ children }) => html`<header class="brand"><b>sei un drago</b>${children}</header>`;

const where = S => { const n = S.players.find(p => p.id === S.turn)?.name; return S.phase === 'play' ? `Tocca a ${n}` : S.phase === 'end' ? 'Partita finita' : 'In attesa di partire'; };

export function Home({ app }) {
  const { invite, back } = app; const [name, setName] = useState(app.name); const [code, setCode] = useState(''); const [open, setOpen] = useState(false); const [err, setErr] = useState(null); const codeRef = useRef(null);
  useEffect(() => { setErr(null); }, [invite]);
  const check = () => { const n = cleanName(name); if (!n) { setErr({ name: 'Scrivi il tuo nome per sederti al tavolo.' }); return null; } if (!app.sex) { setErr({ sex: NO_SEX }); return null; } return n; };
  const create = () => { const n = check(); if (n) app.create(n); };
  const enter = () => { const n = check(); if (!n) return; const c = invite || code; if (!isCode(c)) { setErr({ code: `Il codice ha ${CODE_LEN} caratteri: controllalo sul telefono di chi ti ha invitato.` }); codeRef.current?.focus(); return; } app.join(c, n); };
  const S = back?.S;
  return html`<main class="home violet"><div class="scroll">
    <${Brand}><button type="button" class="ghost" aria-label="Regole" onClick=${() => app.open('rules')}><${Icon} n="book" s=${28} /></button><//>
    ${S ? html`<${Poster} faces=${S.players.map(p => p.pawn)} title=${`La tana di ${S.players.find(p => p.id === S.owner)?.name || 'drago'}`} text=${where(S)} pills=${html`<${Pill}>${back.code}<//><${Pill} icon="people">${S.players.length}<//>`}><${Btn} big icon="dragon" class="resume" onTap=${() => app.resume()}>Riprendi<//><//>` : null}
    ${invite && html`<div class="dash invite"><span><b>Ti aspettano</b><small>al tavolo</small></span><b class="code">${invite}</b></div>`}
    ${(!S || invite || open) && html`<${NameField} value=${name} error=${err?.name} onInput=${v => { setName(v); setErr(null); }} onEnter=${invite || open ? enter : undefined} /><${SexField} value=${app.sex} error=${err?.sex} onPick=${v => { app.setSex(v); setErr(null); }} />`}
    ${invite ? html`<${Btn} big icon="flag" onTap=${enter}>Entra<//><${Btn} tone="soft" wide=${false} onTap=${() => app.clearInvite()}>Non è il tuo tavolo?<//>`
    : open ? html`<label class="field"><span class="lab">Codice della stanza</span>
        <input ref=${codeRef} class=${cx('inp code', err?.code && 'bad')} type="text" name="codice" value=${code} placeholder="••••••" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck=${false} enterkeyhint="go" autofocus
          onInput=${e => { const v = onlyCode(e.target.value); e.target.value = v; setCode(v); setErr(null); }} onKeyDown=${e => { if (e.key === 'Enter') { e.target.blur(); enter(); } }} />
        ${err?.code ? html`<span class="err" role="alert">${err.code}</span>` : null}</label>
        <${Btn} big icon="flag" onTap=${enter}>Entra<//><${Btn} tone="soft" wide=${false} onTap=${() => { setOpen(false); setErr(null); }}>Indietro<//>`
    : S ? html`<div class="pair-soft"><${Btn} tone="soft" onTap=${() => { app.back = null; app.draw(); }}>Nuova partita<//><${Btn} tone="soft" onTap=${() => setOpen(true)}>Ho un codice<//></div>`
    : html`<${Btn} big icon="plus" onTap=${create}>Crea partita<//><${Btn} tone="soft" wide=${false} onTap=${() => setOpen(true)}>Ho un codice<//>`}
    <p class="fine">Gioco per maggiorenni. Bevete con la testa.</p>
  </div></main>`;
}

/** Attesa e problemi: una cosa sola per volta, con una via d'uscita. */
export function Waiting({ app }) {
  const m = app.trouble;
  return html`<main class="mid violet"><section class="poster mid-card"><div class="pic plain"><div class=${cx('egg', m && 'still')}><${Pawn} id="uovo" s=${120} /></div></div>
    ${m ? html`<h2>${m.title}</h2><p>${m.text}</p>${m.retry && html`<${Btn} onTap=${m.retry}>${m.retryLabel || 'Riprova'}<//>`}<${Btn} tone="plain" onTap=${() => app.goHome()}>Torna all’inizio<//>`
      : html`<h2>${app.waiting || 'Un attimo…'}</h2><p>${app.ses && !app.ses.room.connected ? 'Mi sto collegando.' : 'Il drago apre la porta.'}</p><${Btn} tone="plain" onTap=${() => app.goHome()}>Annulla<//>`}
  </section></main>`;
}

/** Alla porta: scelta del nome se e' occupato, del posto se si gioca gia', o ritorno al proprio posto. */
export function Gate({ app, S }) {
  const { room } = app.ses; const on = room.online();
  const [name, setName] = useState(app.name); const [err, setErr] = useState(null); const [after, setAfter] = useState(null); const [back, setBack] = useState(null); const [noSex, setNoSex] = useState(null); const [askSex] = useState(!app.sex); // scelto entrando: qui si chiede solo se manca
  const away = S.players.filter(p => !on.has(p.id)); const playing = S.phase === 'play' || S.phase === 'end'; const full = S.players.length >= MAX_PLAYERS;
  const n = cleanName(name); const twin = n && S.players.find(p => sameName(p.name, n)); const busy = room.pending('join') || room.pending('claim');
  const problem = app.gate?.code === 'name' && twin ? `C’è già ${twin.name} al tavolo: aggiungi qualcosa per distinguervi.` : err;
  const go = () => { if (!n) return setErr('Scrivi il tuo nome per sederti al tavolo.'); if (twin) return setErr(`C’è già ${twin.name} al tavolo: aggiungi qualcosa per distinguervi.`); if (!app.sex) return setNoSex(NO_SEX); if (playing && !after) return setErr('Scegli accanto a chi sei seduto.'); app.sit(n, after); };
  const claimed = app.claim && playerOf(S, app.claim.target);
  if (app.claim) return html`<main class="mid violet"><section class="poster mid-card"><div class="pic plain"><${Pawn} id=${claimed?.pawn || 'uovo'} s=${120} /></div><h2>Chiedo al capotavola</h2><p>Quando conferma che sei ${claimed?.name || 'tu'}, riprendi posto, pedina e sorsi.</p><${Btn} tone="plain" onTap=${() => app.dropClaim()}>Annulla<//></section></main>`;
  return html`<main class="gate violet"><div class="scroll">
    <${Brand}><button type="button" class="ghost" aria-label="Torna all’inizio" onClick=${() => app.goHome()}><${Icon} n="close" s=${26} /></button><//>
    <section class="poster plain-card"><div class="gate-h"><${Faces} ids=${S.players.map(p => p.pawn)} s=${42} max=${6} /><${Pill}>${S.code}<//></div>
      <h2>${full ? 'Il tavolo è pieno' : playing ? 'Si gioca già: siediti' : 'Siediti al tavolo'}</h2><p>${full ? 'Si gioca al massimo in dodici.' : playing ? 'Scegli tra chi sei seduto: parti da START e tiri quando tocca a te.' : `Ci sono ${S.players.map(p => p.name).join(', ')}.`}</p>
      ${!full && html`<${NameField} value=${name} error=${problem} onInput=${v => { setName(v); setErr(null); app.gate = null; }} onEnter=${go} />${askSex && html`<${SexField} value=${app.sex} error=${noSex} onPick=${v => { app.setSex(v); setNoSex(null); }} />`}`}
      ${twin && !on.has(twin.id) && html`<button type="button" class="row me-again" disabled=${busy} onClick=${() => app.askSeat(twin.id)}><${Avatar} id=${twin.pawn} s=${44} /><span><b>${twin.name} sei tu?</b><small>Riprendi il tuo posto</small></span><${Icon} n="chevron" s=${22} /></button>`}
      ${!full && playing && html`<h3>Tra chi siedi?</h3><div class="gaps">${S.players.map(p => { const l = playerOf(S, leftOf(S, p.id)); return html`<button type="button" key=${p.id} class=${cx('gap', after === p.id && 'on')} aria-pressed=${after === p.id} onClick=${() => { setAfter(p.id); setErr(null); }}>
        <span class="gap-p"><${Avatar} id=${l.pawn} s=${42} /><${Name} t=${l.name} w=${92} /><small>alla tua sinistra</small></span><i class="you">tu</i><span class="gap-p"><${Avatar} id=${p.pawn} s=${42} /><${Name} t=${p.name} w=${92} /><small>alla tua destra</small></span></button>`; })}</div>`}
      ${!full && html`<${Btn} big icon="flag" off=${busy} onTap=${go}>${busy ? 'Un attimo…' : 'Siediti'}<//>`}${full && html`<${Btn} tone="plain" onTap=${() => app.goHome()}>Torna all’inizio<//>`}</section>
    ${away.length ? html`<section class="poster plain-card"><h2>Eri già al tavolo?</h2><p>Se hai cambiato telefono o browser, tocca il tuo nome.</p>
      ${away.map(p => html`<button type="button" key=${p.id} class=${cx('row', back === p.id && 'on')} disabled=${busy} onClick=${() => { setBack(p.id); app.askSeat(p.id); }}><${Avatar} id=${p.pawn} s=${40} /><b>${p.name}</b><small>${playing ? `casella ${p.pos}` : 'assente'}</small></button>`)}</section>` : null}
  </div></main>`;
}
