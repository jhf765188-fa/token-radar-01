// Token Radar (model radar-4): a plain static dashboard. It reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the ranked board, filters, a per-protocol detail drawer with
// the valuation breakdown and farm plan, a live-token reference table and the method in full.
// No network: every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var M = DATA.model;
  var state = { q: '', category: 'all', chain: 'all', confidence: 'all', tab: 'pre-token', sort: 'implied', selected: null };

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
    var growth = round4(1 + (growthPct / 100) * M.growth_weight);
    var momPct = Math.min(M.momentum_clamp, Math.max(-M.momentum_clamp, row.category_momentum_pct || 0));
    var momentum = round4(1 + (momPct / 100) * M.momentum_weight);
    var age = row.age_days === null || row.age_days === undefined ? M.unknown_age_days : row.age_days;
    var maturity = round4(M.maturity_floor + (Math.min(Math.max(age, 0), M.maturity_days) / M.maturity_days) * M.maturity_range);
    var breadth = round4(1 + M.breadth_per_chain * (Math.min(Math.max(row.chains.length, 1), M.breadth_max_chains) - 1));
    return { peer: row.peer_multiple, growth: growth, depth: depth, momentum: momentum, maturity: maturity, breadth: breadth, risk: riskOf(row.category) };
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
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    list.sort(function (a, b) {
      if (key === 'tvl') return b.tvl_usd - a.tvl_usd;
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
      field('Sort', select('f-sort', [['implied', 'Implied value'], ['tvl', 'TVL'], ['growth', '7d growth'], ['age', 'Age'], ['name', 'Name']], state.sort, function (e) { state.sort = e.target.value; renderTable(); })),
      tabs,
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
      th('#'), th('Protocol'), th('Category'), th('Chains'), th('TVL'), th('7d'), th('Age'), th('Implied value'), th('Confidence'));
    var body = el('tbody', null, list.map(function (r) { return boardRow(r); }));
    panel.appendChild(el('div', { 'class': 'table-wrap' }, el('table', null, el('thead', null, head), body)));
  }
  function th(text) { return el('th', { text: text }); }

  function confChip(level) {
    return el('span', { 'class': 'chip conf-' + level, text: level });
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

  function methodItem(title, text) {
    return el('div', { 'class': 'method-item' }, el('h3', { text: title }), el('p', { text: text }));
  }
  function methodSection() {
    return el('section', { 'class': 'panel model' },
      el('h2', { text: 'How the value is derived (model ' + DATA.model_version + ')' }),
      el('p', { 'class': 'formula', text: 'implied = TVL x peer multiple x growth x maturity x breadth x risk' }),
      el('div', { 'class': 'method-grid' },
        methodItem('1 · Peer anchor', 'For each category, the median market-cap / TVL of the tokenised protocols in this snapshot (ratios clamped to 0.02-2.5), shrunk toward the global median of ' + DATA.global_multiple + 'x with a prior of 4 peers. A category with no tokenised peer uses the global median. Multiples are computed from the snapshot on every run; nothing is priced by name.'),
        methodItem('2 · Peer range', 'The same peer ratios give a 25th and a 75th percentile per category, shrunk the same way. Each row\u2019s implied range runs its TVL through those two multiples with every other factor held fixed: the width of the range is the width of the peer evidence.'),
        methodItem('3 · Growth', '1 + clamp(7-day TVL change, -40%, +60%) x 0.6. An unreported change is neutral (the multiplier is 1) and costs confidence instead of inventing momentum.'),
        methodItem('4 · Context, not in the value', 'Two figures are computed for every row and shown in its detail view, but radar-4 multiplies neither into the value: the category momentum (the category median 7-day change stated as a would-be multiplier, 1 + clamp(median, -20%, +20%) x 0.3, neutral when fewer than 3 protocols report) and the growth depth factor (1.0 at $500M+ TVL, 0.75 at $50M+, 0.5 below). Radar-3 let both into the value for one version; radar-4 restored radar-2\u2019s headline formula and kept the figures as context.'),
        methodItem('5 · Maturity', '0.70 + 0.30 x min(age, 3 years) / 3 years. Years run with no token recorded is evidence of demand; an unknown listing date counts as 1 year and costs confidence.'),
        methodItem('6 · Breadth and risk', 'Each extra chain up to five adds 4%. Bridge, leveraged, derivatives and basis categories are priced at 0.82x, staking-family categories at 0.90x and uncategorised protocols at 0.95x, for risks TVL alone hides.'),
        methodItem('7 · Confidence', 'A separate score (0-8) for evidence thickness: TVL depth, known and long listing age, reported growth, at least 5 priced peers, at least 3 chains, and a category momentum backed by at least 3 reporters. High is 5+, medium 3-4, low under 3. Confidence never moves the value; it grades how much of it is evidence.'),
        methodItem('Coverage', DATA.board_size + ' protocols ranked: all ' + DATA.watchlist_size + ' watchlist protocols (TVL at or above ' + fmtUsd(DATA.floor_usd) + ', no token recorded) plus ' + DATA.early_size + ' early protocols below the floor. Product exclusions follow the watchlist rule, so wrapped or staked products of traded tokens never pose as launches.')));
  }

  function eq(label, value) {
    return el('div', null, el('span', { text: label }), el('b', { text: value }));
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
    var catRank = catRows.filter(function (x) { return x.implied_value_usd > r.implied_value_usd; }).length + 1;
    var momNote = r.momentum_reporters >= M.momentum_min_reporters
      ? 'category median 7d ' + fmtPct(r.category_momentum_pct) + ' across ' + r.momentum_reporters + ' reporting protocols'
      : 'category momentum neutral (fewer than ' + M.momentum_min_reporters + ' reporters)';
    detail.appendChild(el('section', { 'class': 'detail-section' },
      el('h3', { text: 'Implied value ' + fmtUsd(r.implied_value_usd) }),
      el('div', { 'class': 'equation' },
        eq('TVL (snapshot)', fmtUsd(r.tvl_usd)),
        eq('Peer multiple (' + r.peer_count + ' priced peers)', p.peer.toFixed(4) + 'x'),
        eq('Growth (7d ' + fmtPct(r.change_7d) + ')', p.growth.toFixed(4) + 'x'),
        eq('Maturity (age ' + fmtAge(r.age_days) + ')', p.maturity.toFixed(4) + 'x'),
        eq('Breadth (' + r.chains.length + ' chains)', p.breadth.toFixed(4) + 'x'),
        eq('Category risk', p.risk.toFixed(2) + 'x'),
        eq('Implied range (peer p25\u2013p75)', fmtUsd(r.range_low_usd) + ' \u2013 ' + fmtUsd(r.range_high_usd)),
        eq('Recomputed on this page', fmtUsd(check) + (check === r.implied_value_usd ? ' · matches board' : ' · differs from board')),
        eq('Confidence', r.confidence + ' (' + r.confidence_score + '/8)')),
      el('p', { 'class': 'sub', text: 'Within ' + (r.category || 'Uncategorised') + ': #' + catRank + ' of ' + catRows.length + ' by implied value · ' + momNote + '.' }),
      el('p', { 'class': 'sub', text: 'Context only, not in the value: category momentum ' + p.momentum.toFixed(4) + 'x and growth depth factor ' + p.depth + ' at this TVL. Radar-4 states both figures and multiplies neither.' }),
      el('p', { 'class': 'thesis', text: r.thesis })));
    detail.appendChild(el('section', { 'class': 'detail-section' },
      el('h3', { text: 'Farm plan' }),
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
        el('p', { text: 'Every protocol here records no token on DefiLlama. The board prices each one from the market\u2019s own evidence: what tokenised protocols in the same category are worth per dollar of TVL, adjusted for growth, time running token-free, chain breadth and category risk \u2014 with the category\u2019s momentum and the growth\u2019s depth shown as context and never multiplied in \u2014 and bracketed by the range those peers\u2019 own spread implies. Protocols whose token already trades sit in the Live tab as the measuring stick, never in the ranking. Wrapped or staked products of traded tokens (WBTC, exchange staked ETH, USDT0) are excluded by the same product rule that built the watchlist.' })),
      el('div', { 'class': 'facts' },
        fact(fmtUsd(totalImplied), 'total implied value'),
        fact(String(DATA.board_size), 'protocols ranked'),
        fact(coveredCount + ' / ' + DATA.watchlist_size, 'watchlist coverage'),
        fact(String(DATA.peer_protocols), 'tokenised peers priced'),
        fact(String(highCount), 'high-confidence rows'))),
    el('section', { 'class': 'formula-strip' },
      el('p', { 'class': 'formula', text: 'Implied value = TVL \u00d7 peer multiple \u00d7 growth \u00d7 maturity \u00d7 breadth \u00d7 category risk' }),
      el('p', { 'class': 'sub', text: 'Each row also carries an implied range: its TVL run through the category peers\u2019 25th\u201375th percentile multiples, everything else held fixed. Protocols whose token already trades are the measuring stick for every multiple \u2014 they sit in the Live tab and are never ranked.' })),
    el('section', { 'class': 'howto' },
      el('h2', { text: 'How to read this board' }),
      el('p', { text: 'Implied value is what a protocol\u2019s token would be worth if it priced like its tokenised category peers per dollar of TVL, adjusted for growth, age, chain breadth and category risk. It is a claim built from this snapshot\u2019s figures, not a prediction that a token will be issued.' }),
      el('p', { text: 'The range beside each value runs the same TVL through the peers\u2019 25th and 75th percentile multiples: a narrow range means the peers agree on price, a wide one means they scatter.' }),
      el('p', { text: 'Everything on this page comes from the one sealed snapshot named at the top \u2014 no live prices, no outside data, and no protocol is priced by name or by hand.' }),
      el('p', { text: 'Confidence grades the evidence behind a row, not the size of the prize: a high value on low confidence is a thin-ice claim, and the detail view shows every figure behind both.' })),
    controls(),
    el('div', { 'class': 'panel', id: 'panel' }),
    methodSection(),
    el('p', { 'class': 'foot', text: 'Farming plans position a wallet as a genuine early user. Nothing here promises an airdrop, a launch date or a return: that a protocol records no token is all DefiLlama\u2019s record says, and whether or when one is issued is not predicted.' }));
  app.appendChild(main);
  app.appendChild(detail);
  app.removeAttribute('aria-busy');
  renderTable();
})();
