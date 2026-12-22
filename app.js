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
const reGreek = new RegExp(`[${GREEK}](?:[${GREEK}\\u0300-\\u036F\\s·.,;:…’᾿-]*[${GREEK}])?`, 'g');
const reHebrew = /[\u0590-\u05FF](?:[\u0590-\u05FF\s\u05B0-\u05C7]*[\u0590-\u05FF])?/g;

function rich(s) {
  return esc(s)
    .replace(reHebrew, m => `<span lang="he" dir="rtl" class="heb">${m}</span>`)
    .replace(reGreek, m => `<span lang="grc">${m}</span>`);
}

const READING_LABEL = {
  christ: 'christological / messianic',
  anthro: 'anthropological / generic',
  both: 'layered / composite',
  none: 'control / method',
  open: 'open / composite'
};
const readingClass = r => ({ open: 'both', method: 'none', genetic: 'none' }[r] || r);

function marker(reading, size = 14) {
  const r = readingClass(reading);
  const s = size, h = s / 2;
  let inner;
  if (r === 'christ') inner = `<rect x="${h * 0.32}" y="${h * 0.32}" width="${s * 0.68}" height="${s * 0.68}" transform="rotate(45 ${h} ${h})" fill="var(--christ)"/>`;
  else if (r === 'anthro') inner = `<circle cx="${h}" cy="${h}" r="${h * 0.86}" fill="var(--anthro)"/>`;
  else if (r === 'both') inner = `<path d="M${h} ${h * 0.14} A${h * 0.86} ${h * 0.86} 0 0 0 ${h} ${s - h * 0.14} Z" fill="var(--christ)"/><path d="M${h} ${h * 0.14} A${h * 0.86} ${h * 0.86} 0 0 1 ${h} ${s - h * 0.14} Z" fill="var(--anthro)"/>`;
  else inner = `<circle cx="${h}" cy="${h}" r="${h * 0.7}" fill="none" stroke="var(--neutral)" stroke-width="${Math.max(1.6, s * 0.14)}"/>`;
  return `<svg class="mk" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true">${inner}</svg>`;
}
const readingTag = (reading, label) =>
  `<span class="rtag r-${readingClass(reading)}">${marker(reading, 12)}<span>${esc(label ?? READING_LABEL[reading] ?? reading)}</span></span>`;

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

const sectionHead = (n, title, intro) => `
  <header class="sec-head wrap-wide">
    <p class="sec-num">${n}</p>
    <h2>${esc(title)}</h2>
    ${intro ? `<p class="sec-intro">${rich(intro)}</p>` : ''}
  </header>`;

/* ---------- state ---------- */

const MODELS = ['A', 'B', 'C', 'D', 'E'];
const state = {
  model: new URLSearchParams(location.search).get('model') || '',
  filter: 'all',
  sort: 'order',
  open: new Set()
};
if (!MODELS.includes(state.model)) state.model = '';

/* ---------- masthead ---------- */

document.title = `${D.meta.title} ${D.passage.reference}`;
$('#kicker').textContent = D.passage.reference;
$('#title').textContent = D.meta.title;
$('#subtitle').innerHTML = rich(D.meta.subtitle);
$('#lede').innerHTML = rich(D.meta.lede);

const legendHTML = () => `
  <span class="legend-title">How each item was checked</span>
  ${Object.entries(BASIS).map(([k, v]) => `<span class="legend-item">${basisTag(k)} ${esc(v)}</span>`).join('')}`;
$('#basis-legend').innerHTML = legendHTML();

/* ---------- 1. the passage ---------- */

function highlight(s) {
  return s.split(/(\[(?:christ|anthro|both):[^\]]+\])/).map(part => {
    const m = part.match(/^\[(christ|anthro|both):([^\]]+)\]$/);
    if (!m) return rich(part);
    return `<span class="hl hl-${m[1]}">${rich(m[2])}</span>`;
  }).join('');
}

function renderPassage() {
  const P = D.passage;
  const hero = `
    <div class="hero wrap-wide">
      ${P.readings.map(r => `
        <article class="reading r-${r.id}">
          <p class="reading-label">${marker(r.id, 18)} ${esc(r.label)}</p>
          <p class="reading-greek" lang="grc">${esc(r.greek)}</p>
          <p class="reading-translit">${esc(r.translit)}</p>
          <p class="reading-gloss">“${esc(r.gloss)}”</p>
          <dl class="reading-meta">
            <div><dt>Anchor</dt><dd>${rich(r.anchor)}</dd></div>
            <div><dt>Defended by</dt><dd>${esc(r.defendedBy)}</dd></div>
          </dl>
        </article>`).join('<div class="hero-or" aria-hidden="true">or</div>')}
    </div>`;

  const verses = `
    <div class="block wrap-wide">
      <h3>The Greek text, Mark 2:23–28 <span class="src">(${esc(P.source)})</span></h3>
      <ol class="passage">
        ${P.verses.map(v => `
          <li class="verse${v.focus ? ' focus' : ''}">
            <span class="vnum">${v.n}</span>
            <p class="v-greek">${highlight(v.greek)}</p>
            <p class="v-eng">${highlight(v.english)}</p>
            ${v.note ? `<p class="v-note">${rich(v.note)}</p>` : ''}
          </li>`).join('')}
      </ol>
      <p class="helper" style="margin-top:.8rem">Compare live in <a href="https://bible-canvas.app/?verse=mark-2-23" target="_blank" rel="noopener">Synoptic Canvas</a> · <a href="https://bible-canvas.app/?verse=mark-2-23&amp;view=1&amp;lang=opengnt&amp;interlinear=1">Interlinear</a> · <a href="https://bible-canvas.app/?verse=mark-2-27&amp;reader=apparatus&amp;unit=41.2.27/1" target="_blank" rel="noopener">NA28 apparatus at v. 27</a></p>
    </div>`;

  const R = P.davidRetelling;
  const retell = R ? `
    <div class="block wrap-wide" id="david-retelling">
      <h3>${esc(R.title)}</h3>
      <p class="note" style="margin-top:0;margin-bottom:.9rem">${rich(R.intro)}</p>
      <div class="scroll-x">
        <table class="syn retell-tbl">
          <thead><tr>${R.columns.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
          <tbody>
            ${R.rows.map(r => `
              <tr>
                <th scope="row">${esc(r.head)}</th>
                <td>${rich(r.ot)}</td>
                <td>${rich(r.mark)}</td>
                <td>${rich(r.effect)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <p class="retell-sum">${rich(R.conclusion)}</p>
      ${R.unsaid ? `
        <h4 class="unsaid-head">${esc(R.unsaid.title)}</h4>
        <ul class="unsaid">${R.unsaid.items.map(u => `<li><strong>${esc(u.head)}</strong> — ${rich(u.text)}</li>`).join('')}</ul>` : ''}
      ${R.ref ? `<p class="helper" style="margin-top:.7rem">${refLinks(R.ref)}</p>` : ''}
    </div>` : '';

  const syn = `
    <div class="block wrap-wide">
      <h3>Mark beside 1 Samuel 21, Matthew 12 and Luke 6</h3>
      ${synTable(P.comparisonTable)}
      <p class="note">${rich(P.comparisonNote)}</p>
    </div>`;

  const N = P.na28;
  const na28 = `
    <div class="block wrap-wide" id="na28">
      <h3>The textual hinge: Nestle–Aland 28 at verses 26–27</h3>
      <h4>Apparatus summary</h4>
      <p class="app-line">${rich(N.apparatusTranscription)}</p>
      <h4 style="margin-top:1.2rem">What the manuscripts actually show</h4>
      <ol class="howto">${N.howToRead.map(t => `<li>${rich(t)}</li>`).join('')}</ol>
      <p class="credit">${esc(N.credit)}</p>
    </div>`;

  $('#passage').innerHTML = sectionHead('1', 'The hinge text') + hero + verses + retell + syn + na28;
}

/* ---------- 2. primary evidence ---------- */

function renderEvidence() {
  const E = D.evidence;
  const item = w => `
    <li class="wit">
      <details>
        <summary>
          <span class="wit-sig">${rich(w.siglum)}</span>
          <span class="wit-name">${rich(w.name)}</span>
          <span class="wit-meta">${esc(w.date)} · ${esc(w.milieu)}</span>
        </summary>
        <div class="wit-more">
          ${w.attests ? `<p><span class="lbl">Key detail</span> ${rich(w.attests)}</p>` : ''}
          ${w.note ? `<p>${rich(w.note)}</p>` : ''}
          <p class="wit-src"><span class="lbl">Reference</span> ${refLinks(w.source)} ${basisTag(w.basis)}</p>
        </div>
      </details>
    </li>`;

  const group = grp => `
    <section class="wgroup r-${readingClass(grp.tone)}">
      <header>
        <h3>${marker(grp.tone, 16)} ${esc(grp.title)} <span class="count">${grp.items.length}</span></h3>
        <p class="wgroup-reading">${rich(grp.summary)}</p>
      </header>
      <ul class="wlist">${grp.items.map(item).join('')}</ul>
    </section>`;

  const all = E.groups.flatMap(grp => grp.items.map(w => ({ ...w, group: grp.id, tone: w.tone || grp.tone })));

  $('#evidence').innerHTML = sectionHead('2', 'Primary evidence', E.summary) + `
    <div class="wrap-wide">
      <p class="count-line">${rich(E.overview)}</p>
      <p class="helper">Select any row to expand.</p>
      <div class="wgrid">${E.groups.map(group).join('')}</div>
      <h3 class="sub">Chronology of the evidence</h3>
      ${timeline(all)}
      <h3 class="sub">What the primary dossier establishes</h3>
      <ol class="takeaways">${E.takeaways.map(t => `<li>${rich(t)}</li>`).join('')}</ol>
    </div>`;
}

function timeline(items) {
  const rows = [
    { label: 'Hebrew Bible / LXX', test: g => g === 'scripture' },
    { label: 'Jewish contexts', test: g => g === 'second-temple' },
    { label: 'Mark (c. 70 CE)', test: g => g === 'markan' },
    { label: 'Reception', test: g => g === 'reception' }
  ];
  const W = 1080, L = 180, R = 978;
  // Expand the period around the Gospels on the time axis.
  const x = yr => {
    if (yr < -200) return L + ((yr + 600) / 400) * 140;
    if (yr <= 100) return L + 140 + ((yr + 200) / 300) * 420;
    return L + 560 + ((yr - 100) / 400) * (R - L - 560);
  };
  const ticks = [
    { yr: -550, lbl: 'c. 550 BCE' },
    { yr: -200, lbl: '200 BCE' },
    { yr: -100, lbl: '100 BCE' },
    { yr: 0, lbl: '1 CE' },
    { yr: 70, lbl: '70 CE' },
    { yr: 200, lbl: '200' },
    { yr: 300, lbl: '300' },
    { yr: 400, lbl: '400' },
    { yr: 500, lbl: '500 CE' }
  ];
  const rowH = 150, top = 34;
  const H = top + rows.length * rowH + 32;

  let out = '';
  ticks.forEach(t => {
    out += `<line x1="${x(t.yr)}" x2="${x(t.yr)}" y1="${top - 8}" y2="${H - 28}" class="tl-grid"/>`;
    out += `<text x="${x(t.yr)}" y="${H - 10}" class="tl-axis" text-anchor="middle">${t.lbl}</text>`;
  });
  out += `<rect x="${x(65)}" y="${top - 8}" width="${x(95) - x(65)}" height="${H - 28 - top + 8}" class="tl-band"/>`;
  out += `<text x="${(x(65) + x(95)) / 2}" y="${top - 14}" class="tl-band-label" text-anchor="middle">Gospels</text>`;

  rows.forEach((row, ri) => {
    const cy = top + ri * rowH + rowH / 2;
    out += `<line x1="${L - 6}" x2="${R}" y1="${top + (ri + 1) * rowH}" y2="${top + (ri + 1) * rowH}" class="tl-rowrule"/>`;
    out += `<text x="0" y="${cy + 4}" class="tl-row">${esc(row.label)}</text>`;
    const placed = [];
    items.filter(w => row.test(w.group) && typeof w.year === 'number').sort((a, b) => a.year - b.year).forEach(w => {
      const px = x(w.year);
      let py = cy, k = 0;
      while (placed.some(p => px < p.end && p.y === py)) {
        k++; py = cy + (k % 2 ? -1 : 1) * 20 * Math.ceil(k / 2);
      }
      placed.push({ end: px + 26 + 8 * (w.short || w.siglum).length, y: py });
      const tip = `${w.siglum} — ${w.name} (${w.date})`;
      out += `<g class="tl-pt" transform="translate(${px - 7} ${py - 7})"><title>${esc(tip)}</title>${marker(w.tone, 14).replace('<svg class="mk"', '<svg')}</g>`;
      out += `<text x="${px + 10}" y="${py + 4}" class="tl-lbl">${esc(w.short || w.siglum)}</text>`;
    });
  });

  const legend = ['christ', 'anthro', 'both', 'none'].map(r => readingTag(r)).join(' ');
  return `<figure class="timeline">
    <p class="helper scroll-hint">Scroll sideways to see the whole timeline.</p>
    <div class="scroll-x"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Primary controls plotted by approximate date">${out}</svg></div>
    <figcaption>${legend}<span class="helper">Representative dates on a non-linear scale. Each marker identifies a source or group of sources.</span></figcaption>
  </figure>`;
}

/* ---------- 3. models ---------- */

function wrapText(s, max) {
  const words = s.split(/\s+/); const lines = []; let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; }
    else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

function stemma(st) {
  const nodes = st.nodes.map(n => ({ ...n, parents: [], children: [] }));
  const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
  st.edges.forEach(([a, b]) => { byId[a].children.push(b); byId[b].parents.push(a); });
  const depth = id => byId[id].parents.length ? 1 + Math.max(...byId[id].parents.map(depth)) : 0;
  nodes.forEach(n => n.layer = depth(n.id));
  const layers = [];
  nodes.forEach(n => (layers[n.layer] ||= []).push(n));

  const W = 380, padX = 8, lh = 15, markerR = 7;
  layers.forEach((layer, li) => {
    if (li > 0) {
      layer.forEach((n, i) => {
        const px = n.parents.map(p => byId[p]._order);
        n._bary = px.reduce((a, b) => a + b, 0) / px.length + i * 1e-3;
      });
      layer.sort((a, b) => a._bary - b._bary);
    }
    const colW = (W - padX * 2) / layer.length;
    layer.forEach((n, i) => {
      n._order = i;
      n.x = padX + colW * (i + 0.5);
      n.lines = wrapText(n.label, Math.max(13, Math.floor(colW / 7.2)));
    });
  });
  let y = 14;
  layers.forEach(layer => {
    const h = Math.max(...layer.map(n => n.lines.length)) * lh + (layer.some(n => n.date) ? lh : 0);
    layer.forEach(n => { n.y = y; n.bottom = y + markerR + 6 + h; });
    y += markerR * 2 + h + 30;
  });
  const H = y - 16;

  let edges = '';
  st.edges.forEach(([a, b]) => {
    const p = byId[a], c = byId[b];
    const x1 = p.x, y1 = p.bottom + 2, x2 = c.x, y2 = c.y - markerR - 3;
    const my = (y1 + y2) / 2;
    edges += `<path d="M${x1} ${y1} C${x1} ${my}, ${x2} ${my}, ${x2} ${y2}" class="st-edge${c.layer - p.layer > 1 ? ' st-skip' : ''}"/>`;
  });
  const ns = nodes.map(n => {
    const text = n.lines.map((l, i) => `<tspan x="${n.x}" dy="${i ? lh : 0}">${esc(l)}</tspan>`).join('');
    return `<g class="st-node">
      <g transform="translate(${n.x - markerR} ${n.y - markerR})">${marker(n.reading, markerR * 2).replace('<svg class="mk"', '<svg')}</g>
      <text class="st-label" x="${n.x}" y="${n.y + markerR + 14}" text-anchor="middle">${text}</text>
      ${n.date ? `<text class="st-date" x="${n.x}" y="${n.y + markerR + 14 + n.lines.length * lh}" text-anchor="middle">${esc(n.date)}</text>` : ''}
    </g>`;
  }).join('');
  return `<svg class="stemma" viewBox="0 0 ${W} ${H}" role="img" aria-label="Explanatory trajectory">${edges}${ns}</svg>`;
}

function renderModels() {
  const M = D.models;
  const legend = ['christ', 'anthro', 'both', 'none'].map(r => readingTag(r)).join(' ');
  $('#models').innerHTML = sectionHead('3', 'Explanatory models', M.intro) + `
    <div class="wrap-wide">
      <p class="legend-row">${legend}</p>
      <div class="models">
        ${M.items.map(m => `
          <article class="model" data-model-card="${m.id}">
            <header class="model-head">
              <span class="model-letter">${m.id}</span>
              <h3>${rich(m.title)}</h3>
              <button type="button" class="trace-btn" data-model-select="${m.id}">Trace model ${m.id}</button>
            </header>
            <p class="model-short">${rich(m.short)}</p>
            ${(m.davidRole || m.sonOfManRole) ? `
              <dl class="model-halves">
                ${m.davidRole ? `<div><dt>David (vv. 25–26)</dt><dd>${rich(m.davidRole)}</dd></div>` : ''}
                ${m.sonOfManRole ? `<div><dt>Maxim &amp; Son of Man (vv. 27–28)</dt><dd>${rich(m.sonOfManRole)}</dd></div>` : ''}
              </dl>` : ''}
            <div class="model-stemma">${stemma(m.stemma)}</div>
            <div class="model-explains"><h4>What it explains</h4><ul>${m.explains.map(t => `<li>${rich(t)}</li>`).join('')}</ul></div>
            <div class="model-costs"><h4>What it costs</h4><ul>${m.costs.map(t => `<li>${rich(t)}</li>`).join('')}</ul></div>
            <div class="model-holders"><h4>Related readings</h4>
              <ul class="holders">${[...m.holders].sort((a, b) => a.year - b.year).map(h => `
                <li><span class="h-year">${h.year}</span><span class="h-body"><span class="h-name"><a href="#${slug(h.bib)}">${esc(h.name)}</a></span> ${basisTag(h.basis)}${h.note ? `<span class="h-note">${rich(h.note)}</span>` : ''}</span></li>`).join('')}
              </ul>
            </div>
            ${m.note ? `<aside class="variant-note"><h4>Key distinction</h4><p>${rich(m.note)}</p></aside>` : ''}
          </article>`).join('')}
      </div>
    </div>`;
}

/* ---------- 4. arguments ---------- */

const BEAR = {
  supports: { sym: '+', label: 'supports' },
  strains: { sym: '−', label: 'strains' },
  neutral: { sym: '·', label: 'neutral for' }
};
const bearTag = (b, m) => `<span class="bear bear-${b}"><span class="bear-sym" aria-hidden="true">${BEAR[b].sym}</span>${m ? BEAR[b].label + ' ' + m : b}</span>`;

function point(p) {
  return `<li>${rich(p.text)}${p.ref ? ` <span class="ref">— ${refLinks(p.ref)}</span>` : ''} ${basisTag(p.basis)}</li>`;
}

function argItem(a) {
  const open = state.open.has(a.id);
  const bear = state.model ? a.bearsOn[state.model] : null;
  const favLabel = { christ: 'favours christological', anthro: 'favours anthropological', both: 'favours layered', open: 'favours neither' }[a.favours] || a.favours;
  return `
  <li class="arg${open ? ' open' : ''}${bear ? ' has-bear bear-row-' + bear : ''}" id="arg-${a.id}">
    <button type="button" class="arg-head" aria-expanded="${open}" aria-controls="argb-${a.id}" data-arg="${a.id}">
      <span class="arg-id">${a.id}</span>
      <span class="arg-main">
        <span class="arg-title">${rich(a.title)}</span>
        <span class="arg-claim">${rich(a.claim)}</span>
      </span>
      <span class="arg-tags">
        ${readingTag(a.favours, favLabel)}
        ${bear ? bearTag(bear, state.model) : ''}
      </span>
      <span class="arg-chev" aria-hidden="true"></span>
    </button>
    <div class="arg-body" id="argb-${a.id}" ${open ? '' : 'hidden'}>
      <div class="procon">
        <div class="pro"><h4>For</h4>${a.pro.length ? `<ul>${a.pro.map(point).join('')}</ul>` : '<p class="empty">—</p>'}</div>
        <div class="contra"><h4>Against</h4>${a.contra.length ? `<ul>${a.contra.map(point).join('')}</ul>` : '<p class="empty">None listed.</p>'}</div>
      </div>
      ${a.rejoinder ? `<div class="rejoinder"><h4>Rejoinder</h4><ul>${a.rejoinder.map(point).join('')}</ul></div>` : ''}
      <p class="status"><span class="lbl">Where it stands</span> ${rich(a.status)}</p>
      <p class="bears-all"><span class="lbl">Bearing on the models</span> ${MODELS.map(m => bearTag(a.bearsOn[m], m)).join(' ')}</p>
    </div>
  </li>`;
}

function synTable(t) {
  return `<p class="helper scroll-hint">Scroll sideways to see the whole table.</p><div class="scroll-x" id="synoptic-table"><table class="syn">
    <caption>${esc(t.caption)} <span class="src">(${esc(t.basis)})</span></caption>
    <thead><tr>${t.columns.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${t.rows.map(r => `<tr>${r.map((c, i) => i === 0 ? `<th scope="row">${esc(c)}</th>` : `<td>${rich(c)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}

function renderArguments() {
  const A = D.arguments;
  const all = A.groups.flatMap(g => g.items);
  const m = state.model;
  const rank = { supports: 0, neutral: 1, strains: 2 };

  let tally = '';
  if (m) {
    const c = { supports: 0, strains: 0, neutral: 0 };
    all.forEach(a => c[a.bearsOn[m]]++);
    const model = D.models.items.find(x => x.id === m);
    tally = `<p class="tally"><b>Model ${m}</b>: ${rich(model.title)}. <span class="tally-n">${bearTag('supports', '')} ${c.supports}</span> <span class="tally-n">${bearTag('strains', '')} ${c.strains}</span> <span class="tally-n">${bearTag('neutral', '')} ${c.neutral}</span></p>`;
  }

  const controls = `
    <div class="arg-controls">
      ${m ? `
        <div class="seg" role="group" aria-label="Filter by bearing on model ${m}">
          <span class="seg-label">Show</span>
          ${['all', 'supports', 'strains', 'neutral'].map(f => `<button type="button" data-filter="${f}" aria-pressed="${state.filter === f}">${f}</button>`).join('')}
        </div>
        <div class="seg" role="group" aria-label="Order">
          <span class="seg-label">Order</span>
          <button type="button" data-sort="order" aria-pressed="${state.sort === 'order'}">as argued</button>
          <button type="button" data-sort="supports" aria-pressed="${state.sort === 'supports'}">supports first</button>
          <button type="button" data-sort="strains" aria-pressed="${state.sort === 'strains'}">strains first</button>
        </div>` : `<p class="helper">Pick model A, B, C, D or E in the bar above to trace how every argument bears on it.</p>`}
      <div class="seg">
        <button type="button" data-expand="all">expand all</button>
        <button type="button" data-expand="none">collapse all</button>
      </div>
    </div>`;

  const groups = A.groups.map(g => {
    let items = [...g.items];
    if (m && state.filter !== 'all') items = items.filter(a => a.bearsOn[m] === state.filter);
    if (m && state.sort !== 'order') {
      const dir = state.sort === 'supports' ? 1 : -1;
      items.sort((a, b) => dir * (rank[a.bearsOn[m]] - rank[b.bearsOn[m]]));
    }
    return `
      <section class="agroup" id="group-${g.id}">
        <header class="agroup-head">
          <h3>${esc(g.title)}</h3>
          <p>${rich(g.question)}</p>
        </header>
        ${items.length ? `<ol class="args">${items.map(argItem).join('')}</ol>` : `<p class="empty">No arguments in this group match the filter.</p>`}
      </section>`;
  }).join('');

  $('#arguments').innerHTML = sectionHead('4', 'Arguments', A.intro) + `
    <div class="wrap-wide">${tally}${controls}${groups}</div>`;
}

/* ---------- 5. positions ---------- */

function renderPositions() {
  const P = D.positions;
  $('#positions').innerHTML = sectionHead('5', 'Who stands where', P.intro) + `
    <div class="wrap-wide">
      <div class="pos-key" aria-hidden="true"><span>${readingTag('christ')}</span><span>${readingTag('both', 'layered / composite')}</span><span>${readingTag('anthro')}</span></div>
      <div class="pos-grid">
        ${P.groups.map(g => {
          const items = [...g.items].sort((a, b) => a.year - b.year);
          const n = s => items.filter(i => i.side === s).length;
          const total = items.length;
          const bar = ['christ', 'both', 'anthro'].map(s => n(s) ? `<span class="pb pb-${s}" style="flex:${n(s)}" title="${READING_LABEL[s]}: ${n(s)}">${n(s)}</span>` : '').join('');
          const entry = i => `<span class="p-name"><a href="#${slug(i.bib)}">${esc(i.name)}</a> ${basisTag(i.basis)}</span>${i.note ? `<span class="p-note">${rich(i.note)}</span>` : ''}`;
          return `
          <section class="pos">
            <h3>${esc(g.title)}</h3>
            ${g.url ? `<p class="helper"><a href="${esc(g.url)}">Open commentaries in Synoptic Canvas ↗</a></p>` : ''}
            <div class="pos-bar" role="img" aria-label="${n('christ')} christological/messianic, ${n('both')} layered/composite, ${n('anthro')} anthropological, of ${total}">${bar}</div>
            ${g.url ? `<ol class="commentary-list">${items.map(i => `
              <li>${marker(i.side)}<span class="sr">${READING_LABEL[i.side]}</span>
                <span class="pc-year">${i.year}</span><div>${entry(i)}</div></li>`).join('')}</ol>` : `
            <div class="pos-cols" aria-hidden="true"><span>${marker('christ', 11)} christological</span><span>year</span><span>${marker('anthro', 11)} anthropological</span></div>
            <ol class="pos-rows">
              ${items.map(i => `
                <li class="prow side-${i.side}">
                  <span class="pc pc-christ">${i.side === 'christ' ? entry(i) : ''}</span>
                  <span class="pc pc-year">${i.year}</span>
                  <span class="pc pc-anthro">${i.side === 'anthro' ? entry(i) : ''}</span>
                  ${i.side === 'both' ? `<span class="pc pc-open">${marker('both', 10)} ${entry(i)} <span class="p-open">layered</span></span>` : ''}
                  <span class="sr">${READING_LABEL[i.side]}</span>
                </li>`).join('')}
            </ol>`}
          </section>`;
        }).join('')}
      </div>
    </div>`;
}

/* ---------- 6–8. corrections, assessment, bibliography ---------- */

function renderRest() {
  const C = D.corrections;
  $('#corrections').innerHTML = sectionHead('6', C.title, C.intro) + `
    <div class="wrap-wide">
      <ol class="corrections">
        ${C.items.map(c => `
          <li>
            <p class="c-claim"><span class="lbl">Often said</span> ${rich(c.claim)}</p>
            <p class="c-fact"><span class="lbl">In fact</span> ${rich(c.fact)}</p>
          </li>`).join('')}
      </ol>
    </div>`;

  const S = D.assessment;
  $('#assessment').innerHTML = `
    <div class="wrap-wide">
      <article class="assess">
        <span class="sec-num">7 </span><p class="assess-label">${esc(S.label)}</p>
        <h2>${esc(S.title)}</h2>
        <p class="assess-verdict">${rich(S.verdict)}</p>
        <p class="assess-odds">${rich(S.odds)}</p>
        ${S.halves ? `
          <div class="assess-halves">
            ${S.halves.map(h => `
              <div class="assess-half">
                <h3>${esc(h.title)} <span class="ah-where">${esc(h.where)}</span></h3>
                <ul>${h.points.map(pt => `<li><strong>${esc(pt.head)}</strong> ${rich(pt.text)}</li>`).join('')}</ul>
                ${h.limits ? `<p class="ah-limits"><strong>What he isn’t saying:</strong> ${rich(h.limits)}</p>` : ''}
              </div>`).join('')}
          </div>` : ''}
        <ol class="assess-steps">${S.steps.map(s => `
          <li class="r-${esc(s.reading)}"><span class="st-when">${esc(s.when)}</span><span class="st-text">${rich(s.text)}</span></li>`).join('')}
        </ol>
        <div class="assess-cols">
          <div><h3>Where this reading is weakest</h3><ul>${S.weakLinks.map(q => `<li>${rich(q)}</li>`).join('')}</ul></div>
          <div><h3>What would change it</h3><ul>${S.wouldChange.map(q => `<li>${rich(q)}</li>`).join('')}</ul></div>
        </div>
        <div class="assess-close">
          <h3>${esc(S.closingTitle)}</h3>
          ${S.closing.map(p => `<p>${rich(p)}</p>`).join('')}
        </div>
      </article>
    </div>`;

  $('#bibliography').innerHTML = sectionHead('8', 'Bibliography', 'Commentary links open the passage. Choose the author in the reader. A badge on a review describes access to that review.') + `
    <div class="wrap-wide">
      <ol class="bib">
        ${D.bibliography.map(b => `
          <li id="${slug(b.key)}">
            <span class="bib-key">${esc(b.key)}</span>
            <span class="bib-cite">${rich(b.cite)} ${b.url ? `<a class="bib-url" href="${esc(b.url)}" rel="noopener" target="_blank">link</a>` : ''} ${basisTag(b.basis)}</span>
          </li>`).join('')}
      </ol>
    </div>`;

  $('#footer').innerHTML = `
    <div class="legend">${legendHTML()}</div>
    <p class="credit">${esc(D.meta.credit)}</p>
    <p class="helper"><a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> · <a href="#top">Back to top</a></p>`;
}

/* ---------- interaction ---------- */

function applyModel() {
  $$('.model-picker button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.model === state.model)));
  $$('[data-model-card]').forEach(c => c.classList.toggle('selected', c.dataset.modelCard === state.model));
  $$('[data-model-select]').forEach(b => {
    const on = b.dataset.modelSelect === state.model;
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? `Tracing model ${b.dataset.modelSelect}` : `Trace model ${b.dataset.modelSelect}`;
  });
  document.body.dataset.model = state.model;
  const u = new URL(location.href);
  state.model ? u.searchParams.set('model', state.model) : u.searchParams.delete('model');
  history.replaceState(null, '', u);
  renderArguments();
}

function setModel(m) {
  state.model = m;
  if (!m) { state.filter = 'all'; state.sort = 'order'; }
  applyModel();
}

document.addEventListener('click', e => {
  const pick = e.target.closest('.model-picker button');
  if (pick) return setModel(pick.dataset.model);
  const sel = e.target.closest('[data-model-select]');
  if (sel) return setModel(state.model === sel.dataset.modelSelect ? '' : sel.dataset.modelSelect);

  const head = e.target.closest('.arg-head');
  if (head && !e.target.closest('a')) {
    const id = head.dataset.arg;
    const li = head.parentElement, body = li.querySelector('.arg-body');
    const open = !state.open.has(id);
    open ? state.open.add(id) : state.open.delete(id);
    li.classList.toggle('open', open);
    head.setAttribute('aria-expanded', String(open));
    body.hidden = !open;
    return;
  }
  const f = e.target.closest('[data-filter]');
  if (f) { state.filter = f.dataset.filter; return renderArguments(); }
  const s = e.target.closest('[data-sort]');
  if (s) { state.sort = s.dataset.sort; return renderArguments(); }
  const x = e.target.closest('[data-expand]');
  if (x) {
    const ids = D.arguments.groups.flatMap(g => g.items.map(a => a.id));
    state.open = x.dataset.expand === 'all' ? new Set(ids) : new Set();
    return renderArguments();
  }
  const a = e.target.closest('a[href^="#"]');
  if (a) {
    const t = document.getElementById(a.getAttribute('href').slice(1));
    if (t) {
      t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash');
    }
  }
});

$('.model-picker').addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const btns = $$('.model-picker button');
  const i = btns.findIndex(b => b.dataset.model === state.model);
  const n = btns[(i + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length];
  setModel(n.dataset.model); n.focus(); e.preventDefault();
});

const links = $$('.bar-links a');
const io = new IntersectionObserver(entries => {
  entries.forEach(en => {
    if (en.isIntersecting) links.forEach(l => l.classList.toggle('current', l.getAttribute('href') === '#' + en.target.id));
  });
}, { rootMargin: '-45% 0px -50% 0px' });

/* ---------- boot ---------- */

renderPassage();
renderEvidence();
renderModels();
renderPositions();
renderRest();
applyModel();
$$('main > section').forEach(s => io.observe(s));
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
