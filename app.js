// Renders the page from content/data.json.
// Content lives only in the data file; this script handles layout and interaction.

const D = await fetch('content/data.json', { cache: 'no-cache' }).then(r => {
  if (!r.ok) throw new Error('Could not load content/data.json');
  return r.json();
});

/* ---------- helpers ---------- */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const esc = s => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const GREEK = '\\u0370-\\u03FF\\u1F00-\\u1FFF';
const reGreek = new RegExp(`[${GREEK}](?:[${GREEK}\\u0300-\\u036F\\s·.,;:…’᾿᾽-]*[${GREEK}])?`, 'g');
const reHebrew = /[\u0590-\u05FF](?:[\u0590-\u05FF\s\u05B0-\u05C7]*[\u0590-\u05FF])?/g;

function rich(s) {
  return esc(s)
    .replace(/\bargument (\d\.\d+)/g, (m, id) => `<a href="#arg-${id}">${m}</a>`)
    .replace(reHebrew, m => `<span lang="he" dir="rtl" class="heb">${m}</span>`)
    .replace(reGreek, m => `<span lang="grc">${m}</span>`);
}

// Tones: need (circle), person (diamond), both (split circle), none (ring).
function marker(tone, size = 14) {
  const s = size, h = s / 2;
  let inner;
  if (tone === 'person') inner = `<rect x="${h * 0.32}" y="${h * 0.32}" width="${s * 0.68}" height="${s * 0.68}" transform="rotate(45 ${h} ${h})" fill="var(--person)"/>`;
  else if (tone === 'need') inner = `<circle cx="${h}" cy="${h}" r="${h * 0.86}" fill="var(--need)"/>`;
  else if (tone === 'both') inner = `<path d="M${h} ${h * 0.14} A${h * 0.86} ${h * 0.86} 0 0 0 ${h} ${s - h * 0.14} Z" fill="var(--need)"/><path d="M${h} ${h * 0.14} A${h * 0.86} ${h * 0.86} 0 0 1 ${h} ${s - h * 0.14} Z" fill="var(--person)"/>`;
  else inner = `<circle cx="${h}" cy="${h}" r="${h * 0.7}" fill="none" stroke="var(--neutral)" stroke-width="${Math.max(1.6, s * 0.14)}"/>`;
  return `<svg class="mk" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true">${inner}</svg>`;
}

const DAVID = Object.fromEntries(D.vocab.david.map(r => [r.id, r]));
const SON = Object.fromEntries(D.vocab.son.map(r => [r.id, r]));
const ALL = { ...DAVID, ...SON };
const fullLabel = id => DAVID[id] ? `David: ${DAVID[id].label}` : `Son of Man: ${SON[id].label}`;

const tag = (id, long) => `<span class="rtag t-${ALL[id].tone}${SON[id] ? ' rtag-son' : ''}">${marker(ALL[id].tone, 12)}<span>${esc(long ? fullLabel(id) : ALL[id].label)}</span></span>`;
const TONE_LABEL = { need: 'need, or people’s good', person: 'the one who answers', both: 'both', none: 'neither' };
const toneTag = tone => `<span class="rtag t-${tone}">${marker(tone, 12)}<span>${esc(TONE_LABEL[tone])}</span></span>`;

const BASIS = D.meta.basisLegend;
const basisTag = b => b ? `<span class="basis b-${esc(b)}" title="${esc(BASIS[b] || b)}" tabindex="0">${esc(b)}</span>` : '';

const bibKeys = D.bibliography.map(b => b.key).sort((a, b) => b.length - a.length);
const slug = k => 'bib-' + k.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function refLinks(ref) {
  return ref.split('; ').map(segment => {
    const key = bibKeys.find(k => segment === k || segment.startsWith(k + ','));
    return `<a href="#${slug(key)}">${esc(key)}</a>${esc(segment.slice(key.length))}`;
  }).join('; ');
}
const refLine = ref => ref ? `<p class="ref-line"><span class="lbl">Sources</span> ${refLinks(ref)}</p>` : '';

const sectionHead = (n, title, intro) => `
  <header class="sec-head wrap-wide">
    <p class="sec-num">${n}</p>
    <h2>${esc(title)}</h2>
    ${intro ? `<p class="sec-intro">${rich(intro)}</p>` : ''}
  </header>`;

const list = items => `<ul>${items.map(t => `<li>${rich(t)}</li>`).join('')}</ul>`;

/* ---------- state ---------- */

const state = {
  trace: new URLSearchParams(location.search).get('trace') || '',
  filter: 'all',
  open: new Set()
};
if (!ALL[state.trace]) state.trace = '';

/* ---------- masthead ---------- */

document.title = `${D.meta.title} ${D.exchange.reference}`;
$('#kicker').textContent = D.exchange.reference;
$('#title').textContent = D.meta.title;
$('#subtitle').innerHTML = rich(D.meta.subtitle);
$('#lede').innerHTML = rich(D.meta.lede);

const legendHTML = () => `
  <span class="legend-title">How each source was checked</span>
  ${Object.entries(BASIS).map(([k, v]) => `<span class="legend-item">${basisTag(k)} ${esc(v)}</span>`).join('')}`;

/* ---------- 1. the exchange ---------- */

function highlight(s) {
  return s.split(/(\[(?:need|person|rule):[^\]]+\])/).map(part => {
    const m = part.match(/^\[(need|person|rule):([^\]]+)\]$/);
    return m ? `<span class="hl hl-${m[1]}">${rich(m[2])}</span>` : rich(part);
  }).join('');
}

function renderExchange() {
  const X = D.exchange, T = X.together, M = X.matrix;
  const hero = `
    <div class="wrap-wide">
      <div class="hero">
        ${X.questions.map(q => `
          <article class="question" id="${q.id}">
            <p class="q-where">${esc(q.where)}</p>
            <h3 class="q-title">${esc(q.title)}</h3>
            <p class="q-greek"><span lang="grc">${esc(q.greek)}</span> <span class="q-gloss">${esc(q.gloss)}</span></p>
            <p class="q-answer">${rich(q.answer)}</p>
          </article>`).join('')}
      </div>
      <div class="together">
        <h3>${esc(T.title)}</h3>
        <p class="tg-lead">${rich(T.lead)}</p>
        <div class="threads">
          ${T.threads.map(t => `<div class="thread t-${t.tone}"><p class="thread-label">${marker(t.tone, 16)} ${esc(t.label)}</p><p>${rich(t.text)}</p></div>`).join('')}
        </div>
        <p class="tg-close">${rich(T.close)} <a href="#assessment">Read our full assessment.</a></p>
      </div>
    </div>`;

  const verses = `
    <div class="block wrap-wide">
      <h3>The text <span class="src">(${esc(X.source)})</span></h3>
      <p class="hl-key"><span class="hl hl-need">need</span> <span class="hl hl-person">the one who answers, and his people</span> <span class="hl hl-rule">“not lawful”</span></p>
      <ol class="passage">
        ${X.verses.map(v => `
          <li class="verse${v.focus ? ' focus' : ''}">
            <span class="vnum">${v.n}</span>
            <p class="v-greek" lang="grc">${highlight(v.greek)}</p>
            <p class="v-eng">${highlight(v.english)}</p>
            ${v.note ? `<p class="v-note">${rich(v.note)}</p>` : ''}
          </li>`).join('')}
      </ol>
      <p class="helper links">Compare live in <a href="https://bible-canvas.app/?verse=mark-2-23" target="_blank" rel="noopener">Synoptic Canvas</a> · <a href="https://bible-canvas.app/?verse=mark-2-23&amp;view=1&amp;lang=opengnt&amp;interlinear=1" target="_blank" rel="noopener">Interlinear</a> · <a href="https://bible-canvas.app/?verse=mark-2-27&amp;reader=apparatus&amp;unit=41.2.27/1" target="_blank" rel="noopener">NA28 apparatus at v. 27</a></p>
    </div>`;

  const matrix = `
    <div class="block wrap-wide">
      <h3>${esc(M.title)}</h3>
      <table class="crux">
        <thead><tr><th scope="col"><span class="sr">Verse</span></th>${M.columns.map(c => `<th scope="col"><span class="c-long">${esc(c.label)}</span><span class="c-short" aria-hidden="true">${esc(c.short)}</span></th>`).join('')}</tr></thead>
        <tbody>${M.rows.map(r => `
          <tr><th scope="row">${r.n}</th>${r.cells.map((c, i) => c
            ? `<td class="on t-${M.columns[i].tone}">${marker(M.columns[i].tone, 14)} <span class="ct">${rich(c)}</span></td>`
            : '<td class="off"><span class="sr">absent</span></td>').join('')}</tr>`).join('')}
        </tbody>
      </table>
      <p class="note">${rich(M.note)}</p>
    </div>`;

  $('#passage').innerHTML = sectionHead('1', 'The exchange') + hero + verses + matrix;
}

/* ---------- 2. David at Nob ---------- */

function renderDavid() {
  const V = D.david, R = V.retelling, O = V.omissions, C = V.career, F = V.further, L = V.later, E = V.readers, S = V.synoptic;

  const retelling = `
    <h3 class="sub first">${esc(R.title)}</h3>
    <table class="retell">
      <thead><tr>${R.columns.map(c => `<th scope="col">${c ? esc(c) : '<span class="sr">Detail</span>'}</th>`).join('')}</tr></thead>
      <tbody>${R.rows.map(r => `
        <tr>
          <th scope="row">${marker(r.tone, 14)} ${esc(r.head)}</th>
          <td data-label="${esc(R.columns[1])}">${rich(r.ot)}</td>
          <td data-label="${esc(R.columns[2])}">${rich(r.mark)}</td>
          <td class="eff" data-label="${esc(R.columns[3])}">${rich(r.effect)}</td>
        </tr>`).join('')}
      </tbody>
    </table>
    <p class="pull">${rich(R.conclusion)}</p>
    <p class="note">${rich(R.caveat)}</p>
    ${refLine(R.ref)}`;

  const omissions = `
    <h3 class="sub">${esc(O.title)}</h3>
    <div class="tri">${O.items.map(i => `<div class="tri-item"><h4 class="plain">${esc(i.head)}</h4><p>${rich(i.text)}</p></div>`).join('')}</div>`;

  const [a, b] = C.tracks;
  const box = (track, i) => {
    const s = track.steps[i];
    return `<div class="cr-box"><span class="cr-who">${esc(track.name)}</span><p>${rich(s.text)}</p><span class="cr-ref">${esc(s.ref)}</span></div>`;
  };
  const career = `
    <h3 class="sub">${esc(C.title)}</h3>
    <p class="note">${rich(C.intro)}</p>
    <ol class="career">${a.steps.map((s, i) => `<li${s.now ? ' class="now"' : ''}>${box(a, i)}${box(b, i)}</li>`).join('')}</ol>
    <p class="note">${rich(C.note)}</p>
    ${refLine(C.ref)}`;

  const further = `
    <h3 class="sub">${esc(F.title)}</h3>
    <div class="quad">${F.items.map(i => `
      <article class="card">
        <p class="card-sig">${esc(i.siglum)}</p>
        <h4 class="plain">${esc(i.head)}</h4>
        <p>${rich(i.text)}</p>
        <p class="card-tag">${rich(i.tag)} ${refLinks(i.ref)}</p>
      </article>`).join('')}</div>`;

  const later = `
    <h3 class="sub">${esc(L.title)}</h3>
    <p class="note">${rich(L.intro)}</p>
    <ol class="later">${L.items.map(i => `
      <li><span class="lt-sig">${marker(i.tone, 14)} ${esc(i.siglum)}</span><span class="lt-text">${rich(i.text)}${i.tag ? ` <span class="lt-tag">${rich(i.tag)}</span>` : ''}</span></li>`).join('')}</ol>
    ${refLine(L.ref)}`;

  const readers = `
    <h3 class="sub">${esc(E.title)}</h3>
    <p class="note">${rich(E.intro)}</p>
    <ol class="readers">${E.items.map(i => `
      <li>
        <div class="rd-who"><b><a href="#${slug(bibKeys.find(k => i.ref === k))}">${esc(i.who)}</a></b><span class="rd-when">${esc(i.when)}</span></div>
        <div class="rd-body"><p>${rich(i.text)}</p><p class="tags">${i.readings.map(r => tag(r)).join(' ')}</p></div>
      </li>`).join('')}</ol>`;

  const syn = `
    <p class="helper scroll-hint">Scroll sideways to see the whole table.</p>
    <div class="scroll-x" id="synoptic-table" tabindex="0" role="region" aria-label="${esc(S.caption)}"><table class="syn">
      <caption>${esc(S.caption)} <span class="src">(${esc(S.basis)})</span></caption>
      <thead><tr>${S.columns.map(c => `<th scope="col">${c ? esc(c) : '<span class="sr">Detail</span>'}</th>`).join('')}</tr></thead>
      <tbody>${S.rows.map(r => `<tr>${r.map((c, i) => i ? `<td>${rich(c)}</td>` : `<th scope="row">${esc(c)}</th>`).join('')}</tr>`).join('')}</tbody>
    </table></div>
    <p class="note">${rich(S.note)}</p>`;

  $('#david').innerHTML = sectionHead('2', V.title, V.intro) + `<div class="wrap-wide">${retelling}${omissions}${career}${further}${later}${readers}${syn}</div>`;
}

/* ---------- 3. readings ---------- */

const PEOPLE = D.positions.groups.flatMap(g => g.items.map(i => ({ ...i, onMark: Boolean(g.mark) })));
const byYear = (a, b) => (a.year ?? 9999) - (b.year ?? 9999);
const surname = p => p.bib.replace(/ \d{4}$/, '');
const personLink = p => `<a href="#${slug(p.bib)}" title="${esc(p.name)}">${esc(surname(p))}${p.year ? `<span class="yr"> ${p.year}</span>` : ''}</a>`;

function holders(id) {
  const son = Boolean(SON[id]);
  const main = p => son ? p.son === id : p.david[0] === id;
  const also = p => !son && p.david.indexOf(id) > 0;
  const line = (label, people) => people.length ? `<p class="who-line"><span class="lbl">${label}</span> ${people.sort(byYear).map(personLink).join(', ')}</p>` : '';
  return `<div class="who">
    ${line('On Mark', PEOPLE.filter(p => p.onMark && main(p)))}
    ${line('As a second emphasis', PEOPLE.filter(p => p.onMark && also(p)))}
    ${line('On Matthew or Luke', PEOPLE.filter(p => !p.onMark && (main(p) || also(p))))}
  </div>`;
}

function readingCard(r) {
  const v = r.voice;
  return `
    <article class="model" data-card="${r.id}" id="reading-${r.id}">
      <header class="model-head">
        <p class="model-tag">${tag(r.id)}</p>
        <h4 class="model-title">${rich(r.title)}</h4>
      </header>
      <p class="effect"><span class="lbl">In effect</span> ${rich(r.effect)}</p>
      <p class="model-short">${rich(r.short)}</p>
      <div class="model-cols">
        <div><h5>What it explains</h5>${list(r.explains)}</div>
        <div><h5>Where it strains</h5>${list(r.costs)}</div>
      </div>
      ${v ? `<blockquote class="voice">“${rich(v.text)}”<footer>${v.note ? `${esc(v.note)}, ` : ''}${refLinks(v.ref)}</footer></blockquote>` : ''}
      ${holders(r.id)}
      <button type="button" class="trace-btn" data-trace="${r.id}">Trace in the arguments</button>
    </article>`;
}

function renderReadings() {
  const R = D.readings, M = R.matrix, C = R.composition;
  const placed = PEOPLE.filter(p => p.onMark && p.david.length && p.son).sort(byYear);
  const chip = p => `<li>${personLink(p)}${p.david[1] ? `<span class="chip-also">+ ${esc(DAVID[p.david[1]].label.toLowerCase())}</span>` : ''}</li>`;
  const matrix = `
    <table class="matrix">
      <thead><tr><th scope="col">David in Mark 2:25–26</th>${D.vocab.son.map(s => `<th scope="col">${marker(s.tone, 13)} Son of Man: ${esc(s.label)}</th>`).join('')}</tr></thead>
      <tbody>${D.vocab.david.map(d => `
        <tr><th scope="row">${marker(d.tone, 14)} ${esc(d.label)}</th>${D.vocab.son.map(s => {
          const cell = placed.filter(p => p.david[0] === d.id && p.son === s.id);
          return `<td data-label="Son of Man: ${esc(s.label)}"${cell.length ? '' : ' class="none"'}>${cell.length ? `<ul class="chips">${cell.map(chip).join('')}</ul>` : ''}</td>`;
        }).join('')}</tr>`).join('')}
      </tbody>
    </table>`;

  $('#readings').innerHTML = sectionHead('3', R.title, R.intro) + `
    <div class="wrap-wide">
      <h3 class="sub first">${esc(R.davidTitle)}</h3>
      <div class="models">${R.david.map(readingCard).join('')}</div>
      <h3 class="sub">${esc(R.sonTitle)}</h3>
      <div class="models three">${R.sonOfMan.map(readingCard).join('')}</div>
      <h3 class="sub" id="matrix">${esc(M.title)}</h3>
      <p class="note">${rich(M.intro)}</p>
      ${matrix}
      <p class="pull">${rich(M.note)}</p>
      <p class="helper wide">${rich(M.outside)}</p>
      <aside class="aside">
        <h3>${esc(C.title)}</h3>
        ${C.text.map(t => `<p>${rich(t.text)}${t.ref ? ` <span class="ref">${refLinks(t.ref)}</span>` : ''}</p>`).join('')}
      </aside>
    </div>`;
}

/* ---------- 4. arguments ---------- */

const bearing = (a, id) => a.supports.includes(id) ? 'supports' : a.strains.includes(id) ? 'strains' : '';
const BEAR = { supports: { sym: '+', word: 'helps' }, strains: { sym: '−', word: 'strains' } };
const bearTag = (b, text) => `<span class="bear bear-${b}"><span class="bear-sym" aria-hidden="true">${BEAR[b].sym}</span>${esc(text)}</span>`;

const point = p => `<li>${rich(p.text)}${p.ref ? ` <span class="ref">${refLinks(p.ref)}</span>` : ''} ${basisTag(p.basis)}</li>`;

function bearSummary(a) {
  const id = r => `<span class="bs-id${r === state.trace ? ' hit' : ''}">${esc(ALL[r].label)}</span>`;
  const part = b => {
    const david = a[b].filter(r => DAVID[r]), son = a[b].filter(r => SON[r]);
    if (!a[b].length) return '';
    const text = [david.map(id).join(', '), son.length ? `Son of Man: ${son.map(id).join(', ')}` : ''].filter(Boolean).join('; ');
    return `<span class="bs bs-${b}"><span class="bs-sym" aria-hidden="true">${BEAR[b].sym}</span><span><span class="sr">${BEAR[b].word}: </span>${text}</span></span>`;
  };
  return part('supports') + part('strains') || '<span class="bs bs-none">background</span>';
}

function argItem(a) {
  const open = state.open.has(a.id);
  const bear = state.trace ? bearing(a, state.trace) : '';
  const all = b => a[b].length ? `<p class="bears-all"><span class="lbl">${b === 'supports' ? 'Helps' : 'Strains'}</span> ${a[b].map(id => tag(id, true)).join(' ')}</p>` : '';
  return `
  <li class="arg${open ? ' open' : ''}${state.trace ? ` traced row-${bear || 'silent'}` : ''}" id="arg-${a.id}">
    <button type="button" class="arg-head" aria-expanded="${open}" aria-controls="argb-${a.id}" data-arg="${a.id}">
      <span class="arg-id">${a.id}</span>
      <span class="arg-main">
        <span class="arg-title">${rich(a.title)}</span>
        <span class="arg-claim">${rich(a.claim)}</span>
      </span>
      <span class="arg-tags">${bear ? bearTag(bear, `${BEAR[bear].word} ${ALL[state.trace].label}`) : ''}${bearSummary(a)}</span>
      <span class="arg-chev" aria-hidden="true"></span>
    </button>
    <div class="arg-body" id="argb-${a.id}" ${open ? '' : 'hidden'}>
      <div class="procon">
        <div class="pro"><h4>For</h4><ul>${a.pro.map(point).join('')}</ul></div>
        <div class="contra"><h4>Against</h4><ul>${a.contra.map(point).join('')}</ul></div>
      </div>
      ${a.rejoinder ? `<div class="rejoinder"><h4>Rejoinder</h4><ul>${a.rejoinder.map(point).join('')}</ul></div>` : ''}
      <p class="status"><span class="lbl">Where it stands</span> ${rich(a.status)}</p>
      ${all('supports')}${all('strains')}
    </div>
  </li>`;
}

function renderArguments() {
  const A = D.arguments, t = state.trace;
  const all = A.groups.flatMap(g => g.items);
  const pick = r => `<button type="button" class="pick t-${r.tone}" data-trace="${r.id}" aria-pressed="${t === r.id}">${marker(r.tone, 12)} ${esc(r.label)}</button>`;

  let tally = '';
  if (t) {
    const n = b => all.filter(a => bearing(a, t) === b).length;
    const title = [...D.readings.david, ...D.readings.sonOfMan].find(r => r.id === t).title;
    tally = `<div class="tally">
      <p><b>${esc(fullLabel(t))}</b>. ${rich(title)}. <span class="tally-n">${bearTag('supports', `helped by ${n('supports')}`)} ${bearTag('strains', `strained by ${n('strains')}`)}</span></p>
      <div class="seg" role="group" aria-label="Filter arguments"><span class="seg-label">Show</span>
        ${[['all', 'all rows'], ['supports', 'helps'], ['strains', 'strains']].map(([f, w]) => `<button type="button" data-filter="${f}" aria-pressed="${state.filter === f}">${w}</button>`).join('')}
      </div>
    </div>`;
  }

  const controls = `
    <div class="tracer" role="group" aria-label="Trace a reading through the arguments">
      <p class="tracer-title">Trace a reading</p>
      <div class="tracer-row"><span class="seg-label">David</span>${D.vocab.david.map(pick).join('')}</div>
      <div class="tracer-row"><span class="seg-label">Son of Man</span>${D.vocab.son.map(pick).join('')}</div>
    </div>
    ${tally}
    <div class="seg expand"><button type="button" data-expand="all">expand all</button><button type="button" data-expand="none">collapse all</button></div>`;

  const groups = A.groups.map(g => {
    const items = t && state.filter !== 'all' ? g.items.filter(a => bearing(a, t) === state.filter) : g.items;
    return `
      <section class="agroup" id="group-${g.id}">
        <header class="agroup-head"><h3>${esc(g.title)}</h3><p>${rich(g.question)}</p></header>
        ${items.length ? `<ol class="args">${items.map(argItem).join('')}</ol>` : '<p class="empty">Nothing in this group matches.</p>'}
      </section>`;
  }).join('');

  $('#arguments').innerHTML = sectionHead('4', 'Arguments', A.intro) + `<div class="wrap-wide">${controls}${groups}</div>`;
}

/* ---------- 5. positions ---------- */

function renderPositions() {
  const P = D.positions;
  const tally = (items, get, vocab, label) => {
    const parts = vocab.map(r => [r, items.filter(i => get(i) === r.id).length]).filter(([, n]) => n);
    const silent = items.filter(i => !get(i)).length;
    return `<p class="pos-tally"><span class="lbl">${label}</span> ${parts.map(([r, n]) => `<span class="pt">${marker(r.tone, 11)} ${esc(r.label)} ${n}</span>`).join(' ')}${silent ? ` <span class="pt pt-silent">not discussed ${silent}</span>` : ''}</p>`;
  };
  $('#positions').innerHTML = sectionHead('5', 'Who stands where', P.intro) + `
    <div class="wrap-wide">
      <div class="pos-grid">
        ${P.groups.map(g => {
          const items = [...g.items].sort(byYear);
          return `
          <section class="pos">
            <h3>${esc(g.title)}</h3>
            ${g.url ? `<p class="helper"><a href="${esc(g.url)}" target="_blank" rel="noopener">Open the commentaries in Synoptic Canvas</a></p>` : ''}
            ${tally(items, i => i.david[0], D.vocab.david, 'David')}
            ${tally(items, i => i.son, D.vocab.son, 'Son of Man')}
            <ol class="pos-list">${items.map(i => `
              <li>
                <span class="pc-year">${i.year ?? 'n.d.'}</span>
                <div>
                  <span class="p-name"><a href="#${slug(i.bib)}">${esc(i.name)}</a> ${basisTag(i.basis)}</span>
                  <span class="p-note">${rich(i.note)}</span>
                  <span class="tags">${i.david.length ? i.david.map(r => tag(r)).join(' ') : '<span class="rtag rtag-off">David not discussed</span>'} ${i.son ? tag(i.son, true) : ''}</span>
                </div>
              </li>`).join('')}</ol>
          </section>`;
        }).join('')}
      </div>
    </div>`;
}

/* ---------- 6. assessment ---------- */

function renderAssessment() {
  const S = D.assessment;
  const meter = n => `<span class="meter" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</span>`;
  $('#assessment').innerHTML = `
    <div class="wrap-wide">
      <article class="assess">
        <p class="sec-num">6</p>
        <p class="assess-label">${esc(S.label)}</p>
        <h2>${esc(S.title)}</h2>
        <p class="assess-verdict">${rich(S.verdict)}</p>
        <div class="assess-pair">
          ${S.columns.map(c => `
            <section>
              <header><h3>${esc(c.title)}</h3><p>${esc(c.where)}</p></header>
              <ol>${c.points.map(p => `<li><b>${rich(p.head)}</b> ${rich(p.text)}</li>`).join('')}</ol>
              <p class="limits">${rich(c.limits)}</p>
            </section>`).join('')}
        </div>
        <h3 class="as-h">${esc(S.joinTitle)}</h3>
        ${S.join.map(p => `<p>${rich(p)}</p>`).join('')}
        <h3 class="as-h">${esc(S.confidenceTitle)}</h3>
        <p class="helper">${esc(S.confidenceIntro)}</p>
        <ul class="conf">${S.confidence.map(c => `
          <li>
            <div><span class="lbl">${esc(c.about)}</span><p class="conf-claim">${rich(c.claim)}</p><p class="conf-why">${rich(c.why)}</p></div>
            <div class="conf-level">${meter(c.level)}<span>${esc(c.word)}</span></div>
          </li>`).join('')}</ul>
        <div class="assess-cols">
          <div><h3 class="as-h">${esc(S.weakTitle)}</h3>${list(S.weakLinks)}</div>
          <div><h3 class="as-h">${esc(S.changeTitle)}</h3>${list(S.wouldChange)}</div>
        </div>
        <div class="assess-close"><h3 class="as-h">${esc(S.closingTitle)}</h3><p>${rich(S.closing)}</p></div>
      </article>
    </div>`;
}

/* ---------- 7. sources ---------- */

function renderSources() {
  const E = D.evidence, N = D.na28;
  const item = w => `
    <li class="wit"><details>
      <summary>
        <span class="wit-sig">${rich(w.siglum)}</span>
        <span class="wit-name">${rich(w.name)}</span>
        <span class="wit-meta">${esc(w.date)} · ${esc(w.milieu)}</span>
      </summary>
      <div class="wit-more">
        <p><span class="lbl">Key detail</span> ${rich(w.attests)}</p>
        ${w.note ? `<p>${rich(w.note)}</p>` : ''}
        <p class="wit-src"><span class="lbl">Reference</span> ${refLinks(w.source)} ${basisTag(w.basis)}</p>
      </div>
    </details></li>`;
  const all = E.groups.flatMap(g => g.items.map(w => ({ ...w, group: g.id })));

  $('#sources').innerHTML = sectionHead('7', 'Ancient sources', E.summary) + `
    <div class="wrap-wide">
      <h3 class="sub first">What they establish</h3>
      <ol class="takeaways">${E.takeaways.map(t => `<li>${rich(t)}</li>`).join('')}</ol>
      <h3 class="sub">The texts</h3>
      <p class="note">${rich(E.overview)} Select any row to open it.</p>
      <div class="wgrid">${E.groups.map(g => `
        <section class="wgroup">
          <header><h3>${esc(g.title)} <span class="count">${g.items.length}</span></h3><p class="wgroup-reading">${rich(g.summary)}</p></header>
          <ul class="wlist">${g.items.map(item).join('')}</ul>
        </section>`).join('')}</div>
      <h3 class="sub">Timeline</h3>
      ${timeline(all)}
      <div id="na28">
        <h3 class="sub">${esc(N.title)}</h3>
        <p class="app-line">${rich(N.apparatusTranscription)}</p>
        <ol class="howto">${N.howToRead.map(t => `<li>${rich(t)}</li>`).join('')}</ol>
        <p class="credit">${esc(N.credit)}</p>
      </div>
    </div>`;
}

function timeline(items) {
  const rows = [
    { label: 'Israel’s Scriptures', id: 'scripture' },
    { label: 'Jewish contexts', id: 'second-temple' },
    { label: 'Mark (c. 70 CE)', id: 'markan' },
    { label: 'Later readers', id: 'reception' }
  ];
  const W = 1080, L = 180, R = 978;
  // Expand the period around the Gospels on the time axis.
  const x = yr => {
    if (yr < -200) return L + ((yr + 600) / 400) * 140;
    if (yr <= 100) return L + 140 + ((yr + 200) / 300) * 420;
    return L + 560 + ((yr - 100) / 400) * (R - L - 560);
  };
  const ticks = [[-550, 'c. 550 BCE'], [-200, '200 BCE'], [-100, '100 BCE'], [0, '1 CE'], [70, '70 CE'], [200, '200'], [300, '300'], [400, '400'], [500, '500 CE']];
  const rowH = 158, top = 34, H = top + rows.length * rowH + 32;

  let out = '';
  ticks.forEach(([yr, lbl]) => {
    out += `<line x1="${x(yr)}" x2="${x(yr)}" y1="${top - 8}" y2="${H - 28}" class="tl-grid"/><text x="${x(yr)}" y="${H - 10}" class="tl-axis" text-anchor="middle">${lbl}</text>`;
  });
  out += `<rect x="${x(65)}" y="${top - 8}" width="${x(95) - x(65)}" height="${H - 28 - top + 8}" class="tl-band"/><text x="${(x(65) + x(95)) / 2}" y="${top - 14}" class="tl-band-label" text-anchor="middle">Gospels</text>`;

  rows.forEach((row, ri) => {
    const cy = top + ri * rowH + rowH / 2;
    out += `<line x1="${L - 6}" x2="${R}" y1="${top + (ri + 1) * rowH}" y2="${top + (ri + 1) * rowH}" class="tl-rowrule"/><text x="0" y="${cy + 4}" class="tl-row">${esc(row.label)}</text>`;
    const placed = [];
    items.filter(w => w.group === row.id).sort((a, b) => a.year - b.year).forEach(w => {
      const px = x(w.year);
      let py = cy, k = 0;
      while (placed.some(p => px - 10 < p.end && p.y === py)) { k++; py = cy + (k % 2 ? -1 : 1) * 20 * Math.ceil(k / 2); }
      placed.push({ end: px + 18 + 7.6 * w.short.length, y: py });
      out += `<g class="tl-pt" transform="translate(${px - 7} ${py - 7})"><title>${esc(`${w.siglum}: ${w.name} (${w.date})`)}</title>${marker(w.tone, 14).replace('<svg class="mk"', '<svg')}</g><text x="${px + 10}" y="${py + 4}" class="tl-lbl">${esc(w.short)}</text>`;
    });
  });

  return `<figure class="timeline">
    <p class="helper scroll-hint">Scroll sideways to see the whole timeline.</p>
    <div class="scroll-x" tabindex="0" role="region" aria-label="Timeline of ancient sources"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sources plotted by approximate date">${out}</svg></div>
    <figcaption>${['need', 'person', 'both', 'none'].map(toneTag).join(' ')}<span class="helper">Representative dates on a scale that is stretched around the Gospels.</span></figcaption>
  </figure>`;
}

/* ---------- 8–9. corrections, bibliography, footer ---------- */

function renderRest() {
  const C = D.corrections;
  $('#corrections').innerHTML = sectionHead('8', C.title, C.intro) + `
    <div class="wrap-wide"><ol class="corrections">${C.items.map(c => `
      <li><p class="c-claim"><span class="lbl">Often said</span> ${rich(c.claim)}</p><p class="c-fact"><span class="lbl">In fact</span> ${rich(c.fact)}</p></li>`).join('')}
    </ol></div>`;

  $('#bibliography').innerHTML = sectionHead('9', 'Bibliography', 'Commentary links open the passage in Synoptic Canvas. Choose the author in the reader. A badge on a review describes access to that review.') + `
    <div class="wrap-wide">
      <div class="legend">${legendHTML()}</div>
      <ol class="bib">${D.bibliography.map(b => `
        <li id="${slug(b.key)}">
          <span class="bib-key">${esc(b.key)}</span>
          <span class="bib-cite">${rich(b.cite)} ${b.url ? `<a class="bib-url" href="${esc(b.url)}" rel="noopener" target="_blank" aria-label="Open ${esc(b.key)}">link</a>` : ''} ${basisTag(b.basis)}</span>
        </li>`).join('')}
      </ol>
    </div>`;

  $('#footer').innerHTML = `
    <p class="credit">${esc(D.meta.credit)}</p>
    <p class="helper"><a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> · <a href="#top">Back to top</a></p>`;
}

/* ---------- interaction ---------- */

const select = $('#trace-select');
select.innerHTML = `<option value="">no reading</option>
  <optgroup label="David">${D.vocab.david.map(r => `<option value="${r.id}">${esc(r.label)}</option>`).join('')}</optgroup>
  <optgroup label="Son of Man">${D.vocab.son.map(r => `<option value="${r.id}">${esc(r.label)}</option>`).join('')}</optgroup>`;

function applyTrace() {
  select.value = state.trace;
  $$('[data-card]').forEach(c => c.classList.toggle('selected', c.dataset.card === state.trace));
  $$('.model .trace-btn').forEach(b => {
    const on = b.dataset.trace === state.trace;
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? 'Tracing in the arguments' : 'Trace in the arguments';
  });
  const u = new URL(location.href);
  state.trace ? u.searchParams.set('trace', state.trace) : u.searchParams.delete('trace');
  history.replaceState(null, '', u);
  renderArguments();
}

function setTrace(id) {
  state.trace = id;
  state.filter = 'all';
  applyTrace();
}

function flash(el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }

function openArgument(id) {
  state.open.add(id);
  state.filter = 'all';
  renderArguments();
}

select.addEventListener('change', () => setTrace(select.value));

document.addEventListener('click', e => {
  const tr = e.target.closest('[data-trace]');
  if (tr) {
    const inPanel = tr.classList.contains('pick');
    setTrace(state.trace === tr.dataset.trace ? '' : tr.dataset.trace);
    if (inPanel) $(`.pick[data-trace="${tr.dataset.trace}"]`)?.focus({ preventScroll: true });
    return;
  }
  const head = e.target.closest('.arg-head');
  if (head) {
    const id = head.dataset.arg, li = head.parentElement;
    const open = !state.open.has(id);
    open ? state.open.add(id) : state.open.delete(id);
    li.classList.toggle('open', open);
    head.setAttribute('aria-expanded', String(open));
    $('.arg-body', li).hidden = !open;
    return;
  }
  const f = e.target.closest('[data-filter]');
  if (f) { state.filter = f.dataset.filter; renderArguments(); $(`[data-filter="${state.filter}"]`)?.focus({ preventScroll: true }); return; }
  const x = e.target.closest('[data-expand]');
  if (x) {
    state.open = x.dataset.expand === 'all' ? new Set(D.arguments.groups.flatMap(g => g.items.map(a => a.id))) : new Set();
    return renderArguments();
  }
  const a = e.target.closest('a[href^="#"]');
  if (a) {
    const id = a.getAttribute('href').slice(1);
    if (id.startsWith('arg-')) openArgument(id.slice(4));
    const t = document.getElementById(id);
    if (t && !t.matches('section, header, article')) flash(t);
  }
});

const links = $$('.bar-links a');
const io = new IntersectionObserver(entries => {
  entries.forEach(en => {
    if (!en.isIntersecting) return;
    links.forEach(l => l.classList.toggle('current', l.getAttribute('href') === '#' + en.target.id));
  });
}, { rootMargin: '-45% 0px -50% 0px' });

/* ---------- boot ---------- */

renderExchange();
renderDavid();
renderReadings();
renderPositions();
renderAssessment();
renderSources();
renderRest();
applyTrace();
$$('main > section').forEach(s => io.observe(s));

if (location.hash) {
  const renamed = { models: 'readings', evidence: 'sources' };
  const id = decodeURIComponent(location.hash.slice(1));
  if (id.startsWith('arg-')) openArgument(id.slice(4));
  document.getElementById(renamed[id] || id)?.scrollIntoView();
}
