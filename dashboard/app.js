// Token Radar (model radar-6): a plain static dashboard. It reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the ranked board, filters, a per-protocol detail drawer with
// the valuation breakdown and farm plan, a live-token reference table and the method in full.
// No network: every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var M = DATA.model;
  var V = DATA.validation;
  var E = DATA.estimator;
  var CENTRE = { median: 'median', winsorized: 'winsorised mean', huber: 'Huber location' };
  var TERMS = (V && V.terms) || { peer: true, growth: true, maturity: true, breadth: true, risk: true };
  var TERM_SHORT = { peer: 'category peer multiple', growth: 'growth', maturity: 'maturity', breadth: 'breadth', risk: 'category risk' };
  var state = { q: '', category: 'all', chain: 'all', confidence: 'all', verdict: 'all', tab: 'pre-token', sort: 'implied', selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtCost(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return '$' + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function round4(n) { return Math.round(n * 1e4) / 1e4; }

  // The model, mirrored from lib/model.ts so the page and board.json are visibly the same
  // arithmetic: impliedOf recomputes a row's value from its own snapshot figures and the stated
  // constants, and the detail view shows it beside the value main.ts wrote.
  function riskOf(category) {
    if (category === null || category === undefined) return 0.95;
    var c = String(category).toLowerCase();
    if (c.indexOf('bridge') >= 0 || c.indexOf('leveraged') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('basis trading') >= 0) return 0.82;
    if (c.indexOf('liquid staking') >= 0 || c.indexOf('restak') >= 0 || c.indexOf('staking') >= 0 || c === 'yield' || c === 'farm') return 0.9;
    return 1;
  }
  function depthOf(tvl) {
    if (tvl >= M.depth_full_usd) return M.depth_full_factor;
    if (tvl >= M.depth_mid_usd) return M.depth_mid_factor;
    return M.depth_low_factor;
  }
  function partsOf(row) {
    var growthPct = Math.min(M.growth_cap, Math.max(M.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var depth = depthOf(row.tvl_usd);
    var growth = TERMS.growth ? round4(1 + (growthPct / 100) * M.growth_weight) : 1;
    var momPct = Math.min(M.momentum_clamp, Math.max(-M.momentum_clamp, row.category_momentum_pct || 0));
    var momentum = round4(1 + (momPct / 100) * M.momentum_weight);
    var age = row.age_days === null || row.age_days === undefined ? M.unknown_age_days : row.age_days;
    var maturity = TERMS.maturity ? round4(M.maturity_floor + (Math.min(Math.max(age, 0), M.maturity_days) / M.maturity_days) * M.maturity_range) : 1;
    var breadth = TERMS.breadth ? round4(1 + M.breadth_per_chain * (Math.min(Math.max(row.chains.length, 1), M.breadth_max_chains) - 1)) : 1;
    return { peer: row.peer_multiple, growth: growth, depth: depth, momentum: momentum, maturity: maturity, breadth: breadth, risk: TERMS.risk ? riskOf(row.category) : 1 };
  }
  function impliedOf(row) {
    var p = partsOf(row);
    return Math.max(1, Math.round(row.tvl_usd * p.peer * p.growth * p.maturity * p.breadth * p.risk));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  var rows = DATA.rows;
  var bySlug = {};
  rows.forEach(function (r) { bySlug[r.slug] = r; });
  var maxImplied = rows.reduce(function (m, r) { return Math.max(m, r.implied_value_usd); }, 1);
  var totalImplied = rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
  var highCount = rows.filter(function (r) { return r.confidence === 'high'; }).length;
  var coveredCount = rows.filter(function (r) { return r.watchlist; }).length;
  var farmCount = rows.filter(function (r) { return r.farm_verdict === 'FARM'; }).length;
  state.compareA = rows.length > 0 ? rows[0].slug : null;
  state.compareB = rows.length > 1 ? rows[1].slug : state.compareA;

  // The cover's self-check, genuinely run here: re-derive every ranked row from its own
  // stored figures (the same arithmetic the detail view shows) and count exact matches
  // against the values main.ts wrote into board.json.
  var fullImpliedMatches = rows.filter(function (r) { return impliedOf(r) === r.implied_value_usd; }).length;
  var fullExpectedMatches = rows.filter(function (r) { return Math.round(r.implied_value_usd * r.launch_odds) === r.expected_value_usd; }).length;

  function adjPhrase() {
    var names = { growth: 'growth', maturity: 'time running token-free', breadth: 'chain breadth', risk: 'category risk' };
    var kept = ['growth', 'maturity', 'breadth', 'risk'].filter(function (k) { return TERMS[k]; });
    return kept.length ? ', adjusted for ' + kept.map(function (k) { return names[k]; }).join(', ') : '';
  }
  function keptTerms() { return Object.keys(TERM_SHORT).filter(function (k) { return TERMS[k]; }); }
  function droppedTerms() { return Object.keys(TERM_SHORT).filter(function (k) { return !TERMS[k]; }); }
  function estimatorVerdict(key) {
    for (var i = 0; i < E.verdicts.length; i++) if (E.verdicts[i].key === key) return E.verdicts[i];
    return null;
  }
  function estimatorSummary() {
    var med = estimatorVerdict('median');
    if (E.estimator === 'median') {
      return ' Peer multiples are centred on the category median: the winsorised-mean and Huber robust variants were scored on the same runs and neither beat it on both (winsorised x' + estimatorVerdict('winsorized').loo_multiple.toFixed(2) + '/x' + estimatorVerdict('winsorized').wf_multiple.toFixed(2) + ', Huber x' + estimatorVerdict('huber').loo_multiple.toFixed(2) + '/x' + estimatorVerdict('huber').wf_multiple.toFixed(2) + ', leave-one-out / walk-forward).';
    }
    var a = estimatorVerdict(E.estimator);
    return ' Peer multiples are centred on the ' + CENTRE[E.estimator] + ', not the median: the robust-centre gate scored all three centres on these same runs and the ' + CENTRE[E.estimator] + ' beat the median on both (leave-one-out x' + a.loo_multiple.toFixed(2) + ' against x' + med.loo_multiple.toFixed(2) + ', walk-forward x' + a.wf_multiple.toFixed(2) + ' against x' + med.wf_multiple.toFixed(2) + '), so the board adopted it. The full comparison is in the method below.';
  }
  function csvCell(v) {
    var s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function downloadCsv() {
    var head = ['rank', 'protocol', 'slug', 'category', 'chains', 'tvl_usd', 'change_7d_pct', 'age_days', 'implied_value_usd', 'range_low_usd', 'range_high_usd', 'launch_odds_est', 'expected_value_usd', 'farm_verdict', 'farm_usd_per_hour', 'confidence', 'confidence_score', 'watchlist'];
    var lines = [head.join(',')];
    rows.forEach(function (r) {
      lines.push([r.rank, r.name, r.slug, r.category || '', r.chains.join('; '), r.tvl_usd, r.change_7d === null ? '' : r.change_7d, r.age_days === null ? '' : r.age_days, r.implied_value_usd, r.range_low_usd, r.range_high_usd, r.launch_odds, r.expected_value_usd, r.farm_verdict, r.farm_usd_per_hour, r.confidence, r.confidence_score, r.watchlist ? 'yes' : 'no'].map(csvCell).join(','));
    });
    var blob = new Blob([lines.join('\n') + '\n'], { type: 'text/csv' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'token-radar-board.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function formulaText() {
    var parts = ['TVL'];
    parts.push(TERMS.peer ? 'peer multiple' : 'global median multiple');
    if (TERMS.growth) parts.push('growth');
    if (TERMS.maturity) parts.push('maturity');
    if (TERMS.breadth) parts.push('breadth');
    if (TERMS.risk) parts.push('category risk');
    return 'implied = ' + parts.join(' x ');
  }

  function uniq(key) {
    var seen = {};
    rows.forEach(function (r) {
      if (key === 'chain') r.chains.forEach(function (c) { seen[c] = 1; });
      else if (r[key]) seen[r[key]] = 1;
    });
    return Object.keys(seen).sort();
  }

  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    var list = rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (state.confidence !== 'all' && r.confidence !== state.confidence) return false;
      if (state.verdict !== 'all' && r.farm_verdict !== state.verdict) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    list.sort(function (a, b) {
      if (key === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (key === 'expected') return b.expected_value_usd - a.expected_value_usd || a.rank - b.rank;
      if (key === 'odds') return b.launch_odds - a.launch_odds || b.expected_value_usd - a.expected_value_usd;
      if (key === 'perhour') return b.farm_usd_per_hour - a.farm_usd_per_hour || a.rank - b.rank;
      if (key === 'growth') return (b.change_7d === null ? -1e9 : b.change_7d) - (a.change_7d === null ? -1e9 : a.change_7d);
      if (key === 'age') return (b.age_days === null ? -1 : b.age_days) - (a.age_days === null ? -1 : a.age_days);
      if (key === 'name') return a.name < b.name ? -1 : 1;
      return a.rank - b.rank;
    });
    return list;
  }

  function fact(value, label) {
    return el('div', { 'class': 'fact' }, el('b', { text: value }), el('span', { text: label }));
  }
  function field(label, node) {
    return el('label', { 'class': 'field' }, el('span', { text: label }), node);
  }
  function select(id, options, value, onchange) {
    var s = el('select', { id: id, onchange: onchange });
    options.forEach(function (o) {
      var opt = el('option', { value: o[0], text: o[1] });
      if (o[0] === value) opt.setAttribute('selected', '');
      s.appendChild(opt);
    });
    return s;
  }

  function controls() {
    var cats = [['all', 'All categories']].concat(uniq('category').map(function (c) { return [c, c]; }));
    var chains = [['all', 'All chains']].concat(uniq('chain').map(function (c) { return [c, c]; }));
    var search = el('input', { id: 'q', type: 'search', placeholder: 'Name, slug or category', value: state.q, oninput: function (e) { state.q = e.target.value; renderTable(); } });
    var tabs = el('div', { 'class': 'tabs', role: 'group', 'aria-label': 'Board view' },
      el('button', { id: 'tab-pre', 'aria-pressed': 'true', onclick: function () { setTab('pre-token'); }, text: 'Pre-token board' }),
      el('button', { id: 'tab-live', 'aria-pressed': 'false', onclick: function () { setTab('live'); }, text: 'Live tokens (reference)' }));
    return el('section', { 'class': 'controls' },
      field('Search', search),
      field('Category', select('f-category', cats, state.category, function (e) { state.category = e.target.value; renderTable(); })),
      field('Chain', select('f-chain', chains, state.chain, function (e) { state.chain = e.target.value; renderTable(); })),
      field('Confidence', select('f-conf', [['all', 'Any confidence'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], state.confidence, function (e) { state.confidence = e.target.value; renderTable(); })),
      field('Farm verdict', select('f-verdict', [['all', 'Any verdict'], ['FARM', 'FARM'], ['THIN', 'THIN'], ['SKIP', 'SKIP']], state.verdict, function (e) { state.verdict = e.target.value; renderTable(); })),
      field('Sort', select('f-sort', [['implied', 'Implied value'], ['expected', 'Expected value'], ['odds', 'Launch odds (est.)'], ['perhour', 'Farm $/hr'], ['tvl', 'TVL'], ['growth', '7d growth'], ['age', 'Age'], ['name', 'Name']], state.sort, function (e) { state.sort = e.target.value; renderTable(); })),
      tabs,
      el('button', { 'class': 'button', id: 'csv-button', onclick: downloadCsv, text: 'Download CSV (all ' + DATA.board_size + ' rows)' }),
      el('span', { 'class': 'count', id: 'count' }));
  }

  function setTab(tab) {
    state.tab = tab;
    document.getElementById('tab-pre').setAttribute('aria-pressed', tab === 'pre-token' ? 'true' : 'false');
    document.getElementById('tab-live').setAttribute('aria-pressed', tab === 'live' ? 'true' : 'false');
    renderTable();
  }

  function renderTable() {
    var panel = document.getElementById('panel');
    var count = document.getElementById('count');
    panel.textContent = '';
    if (state.tab === 'live') {
      count.textContent = DATA.live.length + ' live-token protocols, market values';
      panel.appendChild(liveTable());
      return;
    }
    var list = visibleRows();
    count.textContent = list.length + ' of ' + DATA.board_size + ' protocols';
    if (list.length === 0) {
      panel.appendChild(el('div', { 'class': 'empty' },
        el('h2', { text: 'No protocol matches those filters' }),
        el('p', { text: 'Loosen the search or clear a filter to see the board again.' })));
      return;
    }
    var head = el('tr', null,
      th('#'), th('Protocol'), th('Category'), th('Chains'), th('TVL'), th('7d'), th('Age'), th('Implied value'), th('Odds (est.)'), th('Expected'), th('Farm verdict'), th('Confidence'));
    var body = el('tbody', null, list.map(function (r) { return boardRow(r); }));
    panel.appendChild(el('div', { 'class': 'table-wrap' }, el('table', null, el('thead', null, head), body)));
  }
  function th(text) { return el('th', { text: text }); }

  function confChip(level) {
    return el('span', { 'class': 'chip conf-' + level, text: level });
  }

  function verdictChip(r) {
    return el('span', { 'class': 'chip verdict-' + r.farm_verdict, text: r.farm_verdict + ' ' + fmtCost(r.farm_usd_per_hour) + '/hr' });
  }

  function boardRow(r) {
    var nameCell = el('td', null, el('div', { 'class': 'name' },
      el('b', { text: r.name }),
      el('span', { 'class': 'sub', text: r.slug + (r.watchlist ? ' · watchlist' : ' · early radar') })));
    var bar = el('div', { 'class': 'bar' }, el('i', null));
    bar.firstChild.style.width = Math.max(2, Math.round((r.implied_value_usd / maxImplied) * 100)) + '%';
    return el('tr', { 'data-selected': state.selected === r.slug ? 'true' : 'false', onclick: function () { openDetail(r.slug); } },
      el('td', { 'class': 'num', text: String(r.rank) }),
      nameCell,
      el('td', { text: r.category || '—' }),
      el('td', { 'class': 'sub', text: r.chains.slice(0, 3).join(', ') + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') }),
      el('td', { 'class': 'num', text: fmtUsd(r.tvl_usd) }),
      el('td', { 'class': 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
      el('td', { 'class': 'num', text: fmtAge(r.age_days) }),
      el('td', null, el('div', { 'class': 'implied' }, el('span', { 'class': 'num', text: fmtUsd(r.implied_value_usd) }), bar)),
      el('td', { 'class': 'num', text: (r.launch_odds * 100).toFixed(1) + '%' }),
      el('td', { 'class': 'num', text: fmtUsd(r.expected_value_usd) }),
      el('td', null, verdictChip(r)),
      el('td', null, confChip(r.confidence)));
  }

  function liveTable() {
    var head = el('tr', null, th('Protocol'), th('Category'), th('TVL'), th('Market cap'), th('Mcap / TVL'), th('7d'));
    var body = el('tbody', null, DATA.live.map(function (r) {
      return el('tr', { 'class': 'norow' },
        el('td', null, el('div', { 'class': 'name' }, el('b', { text: r.name }), el('span', { 'class': 'sub', text: r.slug }))),
        el('td', { text: r.category || '—' }),
        el('td', { 'class': 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { 'class': 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { 'class': 'num', text: r.ratio === null ? 'n/a' : r.ratio.toFixed(2) + 'x' }),
        el('td', { 'class': 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }));
    }));
    return el('div', { 'class': 'table-wrap' }, el('table', null, el('thead', null, head), body));
  }

  function compareRow(label, fa, fb, wrap) {
    function cell(text) { return wrap ? el('td', { text: text }) : el('td', { 'class': 'num', text: text }); }
    return el('tr', { 'class': 'norow' }, el('td', { text: label }), cell(fa), cell(fb));
  }
  function compareSection() {
    var options = rows.map(function (r) { return [r.slug, '#' + r.rank + ' ' + r.name]; });
    return el('section', { 'class': 'panel compare', id: 'compare' },
      el('h2', { text: 'Compare two protocols' }),
      el('div', { 'class': 'compare-controls' },
        field('First', select('cmp-a', options, state.compareA, function (e) { state.compareA = e.target.value; renderCompare(); })),
        field('Second', select('cmp-b', options, state.compareB, function (e) { state.compareB = e.target.value; renderCompare(); }))),
      el('div', { id: 'compare-body' }));
  }
  function renderCompare() {
    var wrap = document.getElementById('compare-body');
    if (!wrap) return;
    var a = bySlug[state.compareA];
    var b = bySlug[state.compareB];
    wrap.textContent = '';
    if (!a || !b) return;
    var head = el('tr', null, th(''), th(a.name), th(b.name));
    var body = el('tbody', null, [
      compareRow('Rank', '#' + a.rank, '#' + b.rank),
      compareRow('Category', a.category || '\u2014', b.category || '\u2014', true),
      compareRow('Chains', a.chains.join(', ') || '\u2014', b.chains.join(', ') || '\u2014', true),
      compareRow('TVL', fmtUsd(a.tvl_usd), fmtUsd(b.tvl_usd)),
      compareRow('Age', fmtAge(a.age_days), fmtAge(b.age_days)),
      compareRow('Implied value', fmtUsd(a.implied_value_usd), fmtUsd(b.implied_value_usd)),
      compareRow('Implied range (peer p25\u2013p75)', fmtUsd(a.range_low_usd) + ' \u2013 ' + fmtUsd(a.range_high_usd), fmtUsd(b.range_low_usd) + ' \u2013 ' + fmtUsd(b.range_high_usd)),
      compareRow('Launch odds (estimate)', (a.launch_odds * 100).toFixed(1) + '%', (b.launch_odds * 100).toFixed(1) + '%'),
      compareRow('Expected value', fmtUsd(a.expected_value_usd), fmtUsd(b.expected_value_usd)),
      compareRow('Farm verdict', a.farm_verdict, b.farm_verdict),
      compareRow('Farm $/hr', fmtCost(a.farm_usd_per_hour) + '/hr', fmtCost(b.farm_usd_per_hour) + '/hr'),
      compareRow('Confidence', a.confidence + ' (' + a.confidence_score + '/8)', b.confidence + ' (' + b.confidence_score + '/8)')
    ]);
    wrap.appendChild(el('div', { 'class': 'table-wrap' }, el('table', null, el('thead', null, head), body)));
  }

  function methodItem(title, text) {
    return el('div', { 'class': 'method-item' }, el('h3', { text: title }), el('p', { text: text }));
  }
  function methodSection() {
    var A = DATA.accounting;
    var O = DATA.odds;
    var F = DATA.farm_constants;
    var verdictText = V.verdicts.map(function (t) {
      return TERM_SHORT[t.key] + ': ' + (t.kept ? 'kept' : 'DROPPED') + ' (leave-one-out x' + t.loo_full.toFixed(2) + ' with vs x' + t.loo_ablated.toFixed(2) + ' without; walk-forward x' + t.wf_full.toFixed(2) + ' vs x' + t.wf_ablated.toFixed(2) + ')';
    }).join(' · ');
    var bandText = O.bands.map(function (b) {
      return b.label + ' ' + (b.rate * 100).toFixed(1) + '% (of ' + b.protocols + ' protocols, ' + b.tokenised + ' record a token)';
    }).join(' · ');
    var estText = E.verdicts.map(function (t) {
      return t.label + ': leave-one-out x' + t.loo_multiple.toFixed(2) + ' \u00b7 walk-forward x' + t.wf_multiple.toFixed(2) + ' \u2014 ' + t.note;
    }).join(' \u00b7 ');
    return el('section', { 'class': 'panel model' },
      el('h2', { text: 'How the value is derived (model ' + DATA.model_version + ')' }),
      el('p', { 'class': 'formula', text: formulaText() }),
      el('div', { 'class': 'method-grid' },
        methodItem('1 · Peer anchor', 'For each category, the ' + CENTRE[E.estimator] + ' of the tokenised protocols\u2019 market-cap / TVL ratios in this snapshot (ratios clamped to 0.02-2.5), shrunk toward the global ' + CENTRE[E.estimator] + ' of ' + DATA.global_multiple + 'x with a prior of 4 peers. A category with no tokenised peer uses the global ' + CENTRE[E.estimator] + '. Multiples are computed from the snapshot on every run; nothing is priced by name. Which centre the board uses is itself a held-out decision \u2014 item 4.'),
        methodItem('2 · Peer range', 'The same peer ratios give a 25th and a 75th percentile per category, shrunk the same way. Each row\u2019s implied range runs its TVL through those two multiples with every other factor held fixed: the width of the range is the width of the peer evidence. Measured held-out (leave-one-out), ' + E.range_coverage_pct.toFixed(1) + '% of this snapshot\u2019s ' + E.range_coverage_tested + ' priced peers\u2019 actual market caps fell inside the range the board would have shown them \u2014 the band is peer dispersion, not a confidence interval, and this is how often that dispersion bracketed the truth out of sample.'),
        methodItem('3 · Held-out validation', 'The model is refitted on this snapshot\u2019s ' + V.fit_peers + ' priced peers and tested two ways: leave-one-out (each peer predicted from a peer table fitted without it) and walk-forward (peer table fitted on the older-listed ' + V.wf_fit_peers + ' of the dated peers, tested on the newer ' + V.wf_test_peers + ', ordered by the listed_at date the snapshot records). The error multiple is the geometric mean fold error. The board\u2019s surviving model scores leave-one-out x' + V.board_loo_multiple.toFixed(2) + ' and walk-forward x' + V.board_wf_multiple.toFixed(2) + ' (the full five-term model under the median centre: x' + V.loo_multiple.toFixed(2) + ' and x' + V.wf_multiple.toFixed(2) + '). Each term was ablated in turn and dropped only when BOTH runs preferred the model without it \u2014 at these peer counts one run\u2019s preference is noise. Verdicts: ' + verdictText + '.'),
        methodItem('4 · The robust centre, gated', 'The peer anchor\u2019s centre is a choice, and the board makes it the same way it makes the term choices: held-out, twice, unanimity required. Three centre estimators were scored with the board\u2019s surviving terms on the same two runs: ' + estText + '. A robust variant replaces the median only when it beats it on both runs; if both qualify, the lower combined error wins. The 25th\u201375th percentile range is not a candidate and never moves. This board centres its multiples on the ' + CENTRE[E.estimator] + '.'),
        methodItem('5 · The adjustment terms', 'Growth would be 1 + clamp(7-day TVL change, -40%, +60%) x 0.6 (an unreported change is neutral). Maturity is 0.70 + 0.30 x min(age, 3 years) / 3 years; an unknown listing date counts as 1 year and costs confidence. Breadth would add 4% per extra chain up to five. Category risk would price bridge, leveraged, derivatives and basis categories at 0.82x, staking-family categories at 0.90x and uncategorised protocols at 0.95x. This board multiplies in only the terms the validation kept (' + (keptTerms().map(function (k) { return TERM_SHORT[k]; }).join(', ') || 'none') + '); a dropped term\u2019s multiplier is 1 in every row and its would-be figure is not hidden \u2014 the verdicts above are the reason.'),
        methodItem('6 · Context, not in the value', 'Two figures are computed for every row and shown in its detail view, but the model multiplies neither into the value: the category momentum (the category median 7-day change stated as a would-be multiplier, 1 + clamp(median, -20%, +20%) x 0.3, neutral when fewer than 3 protocols report) and the growth depth factor (1.0 at $500M+ TVL, 0.75 at $50M+, 0.5 below).'),
        methodItem('7 · Launch odds (estimates)', 'For each age band, the share of this snapshot\u2019s protocols that record a token, shrunk toward the overall share of ' + (O.global_rate * 100).toFixed(1) + '% with a prior of 24 protocols: ' + bandText + '. A row\u2019s odds are its band\u2019s shrunk share \u2014 a same-age track-record frequency from this one snapshot, labelled an estimate everywhere, not a launch forecast. Scored held-out (fitted on alternating halves of the snapshot, by slug order), the estimator\u2019s Brier score is ' + O.brier_model.toFixed(4) + ' against ' + O.brier_base.toFixed(4) + ' for predicting the overall rate for everyone: it earns its place only by beating the base rate out of sample. Expected value = implied value x odds; the board still ranks by implied value.'),
        methodItem('8 · Farm verdicts', 'Every plan ends in a $/hour call. Expected reward = implied value x launch odds x an early-user pool of ' + (F.pool_share * 100) + '% of value x one genuine wallet\u2019s ' + (F.wallet_pool_share * 100) + '% share of that pool, at the plan\u2019s own deposit. Charged against it is the plan\u2019s itemised gas on its own chain at the high end of the chain\u2019s band (the deposit itself is capital, not a cost). Net over the plan\u2019s active minutes \u2014 the hold is locked time, counted separately \u2014 gives $/hour: FARM at or above the $' + F.wage_benchmark_usd + '/hour benchmark, THIN above $0, SKIP at or below. The detail view shows the deposit that flips the row to FARM, with the reward assumed to scale with deposit up to ' + F.reward_scale_cap + 'x the plan\u2019s deposit; beyond that, no deposit flips it.'),
        methodItem('9 · Confidence', 'A separate score (0-8) for evidence thickness: TVL depth, known and long listing age, reported growth, at least 5 priced peers, at least 3 chains, and a category momentum backed by at least 3 reporters. High is 5+, medium 3-4, low under 3. Confidence never moves the value; it grades how much of it is evidence.'),
        methodItem('Coverage', A.snapshot_total + ' protocols accounted for: ' + A.ranked + ' ranked on this board (all ' + A.watchlist_covered + ' of ' + A.watchlist_size + ' watchlist protocols among them), ' + A.live_reference + ' already record a token and sit in the Live tab as the reference lane, and ' + A.excluded_pretoken + ' pre-token products are excluded by the watchlist product rule (' + A.excluded_product_category + ' product categories, ' + A.excluded_versioned_name + ' versioned names, ' + A.excluded_product_word + ' wrapped or staked names, ' + A.excluded_exchange_prefix + ' exchange names), so wrapped or staked products of traded tokens never pose as launches.')));
  }

  function eq(label, value) {
    return el('div', null, el('span', { text: label }), el('b', { text: value }));
  }
  function peerTableEl(figs) {
    var head = el('tr', null, th('Peer'), th('TVL'), th('Market cap'), th('Mcap / TVL'));
    var body = el('tbody', null, figs.map(function (f) {
      return el('tr', { 'class': 'norow' },
        el('td', { text: f.name }),
        el('td', { 'class': 'num', text: fmtUsd(f.tvl_usd) }),
        el('td', { 'class': 'num', text: fmtUsd(f.mcap_usd) }),
        el('td', { 'class': 'num', text: f.multiple.toFixed(4) + 'x' }));
    }));
    return el('div', { 'class': 'table-wrap peers-wrap' }, el('table', { 'class': 'peers' }, el('thead', null, head), body));
  }
  function openDetail(slug) {
    var r = bySlug[slug];
    if (!r) return;
    state.selected = slug;
    renderTable();
    var p = partsOf(r);
    var check = impliedOf(r);
    detail.textContent = '';
    detail.appendChild(el('div', { 'class': 'detail-head' },
      el('div', null,
        el('span', { 'class': 'sub', text: 'Rank #' + r.rank + ' · ' + (r.watchlist ? 'watchlist' : 'early radar') + ' · records no token' }),
        el('h2', { text: r.name }),
        el('span', { 'class': 'sub', text: (r.category || 'Uncategorised') + ' · ' + (r.chains.join(', ') || 'chain unreported') })),
      el('button', { 'class': 'close', onclick: closeDetail, text: 'Close' })));
    var catRows = rows.filter(function (x) { return x.category === r.category; });
    var catFigs = TERMS.peer ? DATA.peer_figures.by_category[r.category || ''] : undefined;
    var figs = catFigs || DATA.peer_figures.global;
    var catRank = catRows.filter(function (x) { return x.implied_value_usd > r.implied_value_usd; }).length + 1;
    var momNote = r.momentum_reporters >= M.momentum_min_reporters
      ? 'category median 7d ' + fmtPct(r.category_momentum_pct) + ' across ' + r.momentum_reporters + ' reporting protocols'
      : 'category momentum neutral (fewer than ' + M.momentum_min_reporters + ' reporters)';
    detail.appendChild(el('section', { 'class': 'detail-section' },
      el('h3', { text: 'Implied value ' + fmtUsd(r.implied_value_usd) }),
      el('div', { 'class': 'equation' },
        eq('TVL (snapshot)', fmtUsd(r.tvl_usd)),
        eq(TERMS.peer ? 'Peer multiple (' + r.peer_count + ' priced peers, ' + CENTRE[E.estimator] + ')' : 'Global ' + CENTRE[E.estimator] + ' multiple (category anchor dropped by validation)', p.peer.toFixed(4) + 'x'),
        eq('Growth (7d ' + fmtPct(r.change_7d) + ')' + (TERMS.growth ? '' : ' \u2014 dropped by validation'), p.growth.toFixed(4) + 'x'),
        eq('Maturity (age ' + fmtAge(r.age_days) + ')' + (TERMS.maturity ? '' : ' \u2014 dropped by validation'), p.maturity.toFixed(4) + 'x'),
        eq('Breadth (' + r.chains.length + ' chains)' + (TERMS.breadth ? '' : ' \u2014 dropped by validation'), p.breadth.toFixed(4) + 'x'),
        eq('Category risk' + (TERMS.risk ? '' : ' \u2014 dropped by validation'), p.risk.toFixed(2) + 'x'),
        eq('Implied range (peer p25\u2013p75)', fmtUsd(r.range_low_usd) + ' \u2013 ' + fmtUsd(r.range_high_usd)),
        eq('Recomputed on this page', fmtUsd(check) + (check === r.implied_value_usd ? ' · matches board' : ' · differs from board')),
        eq('Launch odds (estimate, ' + r.odds_band + ')', (r.launch_odds * 100).toFixed(1) + '%'),
        eq('Expected value (implied x odds)', fmtUsd(r.expected_value_usd)),
        eq('Confidence', r.confidence + ' (' + r.confidence_score + '/8)')),
      el('h4', { text: 'Peer set behind the multiple (' + figs.length + ' priced peer' + (figs.length === 1 ? '' : 's') + ', each peer\u2019s own figures)' }),
      peerTableEl(figs),
      el('p', { 'class': 'sub', text: 'Within ' + (r.category || 'Uncategorised') + ': #' + catRank + ' of ' + catRows.length + ' by implied value · ' + momNote + '.' }),
      el('p', { 'class': 'sub', text: 'Context only, not in the value: category momentum ' + p.momentum.toFixed(4) + 'x and growth depth factor ' + p.depth + ' at this TVL. Radar-6 states both figures and multiplies neither.' }),
      el('p', { 'class': 'sub', text: 'Model check: this board\u2019s model scored leave-one-out x' + V.board_loo_multiple.toFixed(2) + ' \u00b7 walk-forward x' + V.board_wf_multiple.toFixed(2) + ' held-out on the snapshot\u2019s ' + V.fit_peers + ' priced peers' + (droppedTerms().length ? '; dropped by that validation: ' + droppedTerms().map(function (k) { return TERM_SHORT[k]; }).join(', ') : '') + '. Launch odds are estimates (Brier ' + DATA.odds.brier_model.toFixed(4) + ' vs base rate ' + DATA.odds.brier_base.toFixed(4) + ', held-out).' }),
      el('p', { 'class': 'thesis', text: r.thesis })));
    var F = DATA.farm_constants;
    var flipText = r.farm_flip_deposit_usd === null
      ? 'no deposit up to ' + F.reward_scale_cap + 'x the plan deposit (' + fmtUsd(r.farm_capital_usd * F.reward_scale_cap) + ') flips this row to FARM'
      : r.farm_verdict === 'FARM'
        ? 'the smallest deposit that still clears the benchmark is ' + fmtUsd(r.farm_flip_deposit_usd)
        : 'a deposit of ' + fmtUsd(r.farm_flip_deposit_usd) + ' would flip this row to FARM';
    detail.appendChild(el('section', { 'class': 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('div', { 'class': 'equation' },
        eq('Verdict', r.farm_verdict),
        eq('Expected reward at the plan deposit', fmtCost(r.farm_reward_usd)),
        eq('Gas, itemised in the steps (charged at the high end)', fmtCost(r.farm_gas_low_usd) + ' \u2013 ' + fmtCost(r.farm_gas_high_usd)),
        eq('Net of gas', fmtCost(r.farm_net_usd)),
        eq('Active time (hold of ' + r.farm_hold_days + ' days counted apart)', r.farm_active_minutes + ' min'),
        eq('Net per active hour (benchmark $' + F.wage_benchmark_usd + ')', fmtCost(r.farm_usd_per_hour) + '/hr'),
        eq('Flip deposit', flipText)),
      el('p', { 'class': 'sub', text: 'Reward = implied value x launch odds (estimate) x ' + (F.pool_share * 100) + '% early-user pool x ' + (F.wallet_pool_share * 100) + '% one-wallet share, at the plan\u2019s ' + fmtUsd(r.farm_capital_usd) + ' deposit; the deposit itself is capital, not a cost. The reward is assumed to scale with deposit up to ' + F.reward_scale_cap + 'x the plan deposit.' }),
      el('p', { 'class': 'farm-total', text: 'Plan total: about ' + fmtCost(r.farm_cost_low_usd) + ' \u2013 ' + fmtCost(r.farm_cost_high_usd) + ' all-in (capital plus gas, the weekly repeat counted once) \u00b7 about ' + r.farm_active_minutes + ' minutes of actions plus a ' + r.farm_hold_days + '-day hold.' }),
      el('ol', { 'class': 'steps' }, r.farm_steps.map(function (s) { return el('li', { text: s }); })),
      el('p', { 'class': 'sub', text: 'Listed by DefiLlama since ' + (r.listed_at || 'an unreported date') + '. Steps position the wallet as a genuine early user; they promise no airdrop or return.' })));
    detail.removeAttribute('hidden');
  }
  function closeDetail() {
    state.selected = null;
    detail.setAttribute('hidden', '');
    renderTable();
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDetail(); });

  // ---- frame ---------------------------------------------------------------
  var detail = el('aside', { 'class': 'detail', hidden: '' });
  var main = el('div', { 'class': 'shell' },
    el('header', { 'class': 'top' },
      el('div', { 'class': 'brand' }, el('span', { 'class': 'mark' }), el('span', { 'class': 'brand-name', text: 'TOKEN RADAR · ' + DATA.model_version.toUpperCase() })),
      el('div', { 'class': 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'Sealed DefiLlama data · no network' }),
        el('span', { text: 'Implied values are this board\u2019s own claims' }))),
    el('section', { 'class': 'lede' },
      el('div', null,
        el('h1', { text: 'Pre-token protocols, ranked by what a token would be worth' }),
        el('p', { text: 'Every protocol here records no token on DefiLlama. The board prices each one from the market\u2019s own evidence: what tokenised protocols in the same category are worth per dollar of TVL, with every adjustment term kept or dropped by held-out validation on the snapshot\u2019s own priced peers \u2014 and bracketed by the range those peers\u2019 own spread implies. Each row also carries fitted launch odds (estimates), an expected value at those odds, and a farm verdict in dollars per hour. Protocols whose token already trades sit in the Live tab as the measuring stick, never in the ranking.' })),
      el('div', { 'class': 'facts' },
        fact(fmtUsd(totalImplied), 'total implied value'),
        fact(String(DATA.board_size), 'protocols ranked'),
        fact(coveredCount + ' / ' + DATA.watchlist_size, 'watchlist coverage'),
        fact(String(DATA.peer_protocols), 'tokenised peers priced'),
        fact(String(farmCount), 'FARM verdicts'),
        fact(String(highCount), 'high-confidence rows'))),
    el('section', { 'class': 'formula-strip' },
      el('p', { 'class': 'formula', text: formulaText().replace('implied', 'Implied value') }),
      el('p', { 'class': 'sub', text: 'Held-out validation on the snapshot\u2019s ' + V.fit_peers + ' priced peers: leave-one-out x' + V.board_loo_multiple.toFixed(2) + ' \u00b7 walk-forward x' + V.board_wf_multiple.toFixed(2) + ' for the board\u2019s model. Kept: ' + (keptTerms().map(function (k) { return TERM_SHORT[k]; }).join(', ') || 'none') + (droppedTerms().length ? '. Dropped (both runs preferred the model without them): ' + droppedTerms().map(function (k) { return TERM_SHORT[k]; }).join(', ') : '') + '.' + estimatorSummary() }),
      el('p', { 'class': 'sub', text: 'Each row also carries an implied range: its TVL run through the category peers\u2019 25th\u201375th percentile multiples, everything else held fixed. Held-out coverage, measured leave-one-out: ' + E.range_coverage_pct.toFixed(1) + '% of the ' + E.range_coverage_tested + ' priced peers\u2019 actual market caps fell inside the range the board would have shown them. Protocols whose token already trades are the measuring stick for every multiple \u2014 they sit in the Live tab and are never ranked.' })),
    el('section', { 'class': 'formula-strip accounting' },
      el('p', { 'class': 'formula', text: 'Accounting: ' + DATA.accounting.snapshot_total + ' / ' + DATA.accounting.snapshot_total + ' protocols accounted for' }),
      el('p', { 'class': 'sub', text: DATA.accounting.ranked + ' ranked on this board \u00b7 ' + DATA.accounting.live_reference + ' already record a token (reference lane, top ' + DATA.live_size + ' by market cap in the Live tab) \u00b7 ' + DATA.accounting.excluded_pretoken + ' pre-token products excluded (' + DATA.accounting.excluded_product_category + ' product categories, ' + DATA.accounting.excluded_versioned_name + ' versioned names, ' + DATA.accounting.excluded_product_word + ' wrapped or staked names, ' + DATA.accounting.excluded_exchange_prefix + ' exchange names). Watchlist coverage ' + DATA.accounting.watchlist_covered + ' / ' + DATA.accounting.watchlist_size + '.' }),
      el('p', { 'class': 'sub', text: 'Self-check: this page re-derived all ' + rows.length + ' ranked rows in your browser from their own stored figures \u2014 ' + fullImpliedMatches + ' of ' + rows.length + ' implied values and ' + fullExpectedMatches + ' of ' + rows.length + ' expected values match board.json exactly. Every detail view re-derives its own row the same way.' })),
    controls(),
    el('div', { 'class': 'panel', id: 'panel' }),
    compareSection(),
    el('section', { 'class': 'howto' },
      el('h2', { text: 'How to read this board' }),
      el('p', { text: 'Implied value is what a protocol\u2019s token would be worth if it priced like its tokenised category peers per dollar of TVL' + adjPhrase() + '. It is a claim built from this snapshot\u2019s figures, not a prediction that a token will be issued.' }),
      el('p', { text: 'The range beside each value runs the same TVL through the peers\u2019 25th and 75th percentile multiples: a narrow range means the peers agree on price, a wide one means they scatter.' }),
      el('p', { text: 'Everything on this page comes from the one sealed snapshot named at the top \u2014 no live prices, no outside data, and no protocol is priced by name or by hand.' }),
      el('p', { text: 'Confidence grades the evidence behind a row, not the size of the prize: a high value on low confidence is a thin-ice claim, and the detail view shows every figure behind both.' }),
      el('p', { text: 'Launch odds are estimates \u2014 the share of same-age protocols in this snapshot that record a token, fitted per age band and scored held-out against the base rate \u2014 and expected value is the implied value at those odds. Farm verdicts net each plan\u2019s expected reward against its own chain\u2019s gas at a $25/hour benchmark for active work; the hold is locked time, not work, and is counted separately.' })),
    methodSection(),
    el('p', { 'class': 'foot', text: 'Farming plans position a wallet as a genuine early user. Nothing here promises an airdrop, a launch date or a return: that a protocol records no token is all DefiLlama\u2019s record says, and whether or when one is issued is not predicted.' }));
  app.appendChild(main);
  app.appendChild(detail);
  app.removeAttribute('aria-busy');
  renderTable();
  renderCompare();
})();
