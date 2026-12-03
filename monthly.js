/* Monthly business review deck ("Closed and expected closures", from HONO_Sales_Pipeline___Closed__Expected_Closures.pptx):
   builds a PowerPoint in the browser from data/details.json, separate from the weekly review (report.js).
   One slide for SEA overall, then one per country. Columns = fiscal-year quarters to date (FY = April–March):
   finished quarters list closed-won deals; the current quarter is "Expected" = deals already closed in it plus
   open deals (On-Hold excluded) whose close date falls in it, at full value. */
(() => {
  const BTN = document.querySelector('#mbr-btn');
  if (!BTN) return;
  const COUNTRIES = ['Thailand', 'Malaysia', 'Philippines'];
  const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const QN = ['AMJ', 'JAS', 'OND', 'JFM'];                     // fiscal Q1..Q4
  const QCOL = ['1EC0F2', '79C8A0', 'F17FA8', 'FEC30E'];       // template colours; the Expected column is always yellow
  const EXP = 'FEC30E';
  const P = {ink: '360A63', eyebrow: '7A5BA6', label: '4A4A4A', card: 'F7F5FA', line: 'CBCBCB', mute: '6B6B6B', body: '222222'};
  const FONT = 'Arial';

  const loadLib = () => window.PptxGenJS ? Promise.resolve() : new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'vendor/pptxgen.bundle.js'; s.onload = ok; s.onerror = () => no(new Error('could not load the PowerPoint library')); document.head.appendChild(s);
  });
  const getJSON = (u) => fetch(u, {cache: 'no-cache'}).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
  const n0 = (v) => v == null || isNaN(v) ? '—' : Math.round(v).toLocaleString('en-US');
  const dt = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return d + ' ' + MN[m - 1] + ' ' + y; };
  const dm = (s) => { const [, m, d] = s.slice(0, 10).split('-').map(Number); return d + ' ' + MN[m - 1]; };
  const val = (r) => r.year1_total != null ? r.year1_total : (r.amount || 0);
  const sum = (a) => a.reduce((t, r) => t + (val(r) || 0), 0);
  const stageLbl = (s) => s === 'Demo/Developing' ? 'Demo' : s;
  const pad = (n) => String(n).padStart(2, '0');

  // country null = SEA overall
  function model(D, country) {
    const inScope = (r) => !country || r.country === country;
    const asof = new Date(Date.parse(D.generated_at) + 7 * 36e5).toISOString().slice(0, 10); // Bangkok date
    const [ay, am] = asof.split('-').map(Number);
    const fy0 = am >= 4 ? ay : ay - 1;
    const curQ = Math.floor(((am + 8) % 12) / 3);              // Apr–Jun = 0 … Jan–Mar = 3
    const quarters = [];
    for (let q = 0; q <= curQ; q++) {
      const m0 = 4 + q * 3, y = m0 > 12 ? fy0 + 1 : fy0, mm = m0 > 12 ? m0 - 12 : m0;
      const start = y + '-' + pad(mm) + '-01', endM = mm + 3, end = (endM > 12 ? y + 1 : y) + '-' + pad(endM > 12 ? endM - 12 : endM) + '-01';
      const closed = D.closures.filter((r) => inScope(r) && r.close_date >= start && r.close_date < end)
        .sort((a, b) => a.close_date.localeCompare(b.close_date) || val(b) - val(a));
      const expected = q === curQ;
      const open = expected ? D.active.filter((r) => inScope(r) && r.stage !== 'On-Hold' && r.close_date && r.close_date >= start && r.close_date < end)
        .sort((a, b) => val(b) - val(a)) : [];
      quarters.push({q, label: QN[q] + ' ' + y, start, end, expected, closed, open, color: expected ? EXP : QCOL[q],
        closedTotal: sum(closed), openTotal: sum(open), total: sum(closed) + sum(open)});
    }
    const cur = quarters[curQ];
    // open deals whose close date is already past and before this quarter: not shown in any column, so flag them
    const stale = D.active.filter((r) => inScope(r) && r.stage !== 'On-Hold' && r.close_date && r.close_date < cur.start);
    return {country, label: country || 'SEA overall', asof, fy0, fy: 'FY' + String(fy0 + 1).slice(2), quarters, stale};
  }

  function build(models) {
    const M0 = models[0];
    const pres = new window.PptxGenJS();
    pres.layout = 'LAYOUT_WIDE';                                 // 13.33 × 7.5 in, same as the template
    pres.theme = {headFontFace: FONT, bodyFontFace: FONT};
    pres.title = 'SEA Monthly Business Review – Closed and expected closures ' + M0.asof;
    pres.author = 'HONO';
    pres.defineSlideMaster({title: 'Closures', background: {color: 'FFFFFF'},
      slideNumber: {x: 12.35, y: 7.05, w: 0.5, h: 0.3, fontSize: 9, color: P.mute, align: 'right', fontFace: FONT}, objects: []});
    models.forEach((M) => slide(pres, M));
    return pres;
  }

  function slide(pres, M) {
    const s = pres.addSlide({masterName: 'Closures'});
    const L = 0.889, R = 12.445, GAP = 0.166, n = M.quarters.length;
    const W = (R - L - GAP * (n - 1)) / n;
    s.addText(('Sales pipeline · ' + M.fy + ' (Apr ' + M.fy0 + ' – Mar ' + (M.fy0 + 1) + ') · ' + M.label).toUpperCase(),
      {x: L, y: 0.667, w: 10.2, h: 0.212, fontSize: 9.8, bold: true, charSpacing: 2, color: P.eyebrow, fontFace: FONT, margin: 0, isTextBox: true});
    s.addText('Closed and expected closures – ' + M.label, {x: L, y: 0.906, w: 10.2, h: 0.4, fontSize: 20.6, bold: true, color: P.ink, fontFace: FONT, margin: 0, isTextBox: true});
    s.addImage({path: 'assets/hono_logo_tagline.png', x: 11.333, y: 0.583, w: 1.111, h: 1.111 * 303 / 1075, altText: 'HONO logo'});

    M.quarters.forEach((Q, i) => {
      const x = L + i * (W + GAP);
      // headline card: coloured left edge, light panel
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, {x, y: 1.442, w: W, h: 0.802, rectRadius: 0.1, fill: {color: Q.color}, line: {type: 'none'}});
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, {x: x + 0.05, y: 1.442, w: W - 0.05, h: 0.802, rectRadius: 0.1, fill: {color: P.card}, line: {type: 'none'}});
      const nA = Q.closed.length + Q.open.length;
      const lab = Q.expected ? 'Expected · ' + Q.label + ' · ' + Q.closed.length + ' closed + ' + Q.open.length + ' open'
        : 'Closed · ' + Q.label + ' · ' + nA + ' account' + (nA === 1 ? '' : 's');
      s.addText(lab, {x: x + 0.25, y: 1.595, w: W - 0.35, h: 0.193, fontSize: 8.7, color: P.label, fontFace: FONT, margin: 0, isTextBox: true});
      s.addText('USD ' + n0(Q.total), {x: x + 0.25, y: 1.788, w: W - 0.35, h: 0.331, fontSize: 15.9, bold: true, color: P.ink, fontFace: FONT, margin: 0, isTextBox: true});
      // section heading
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, {x, y: 2.517, w: 0.097, h: 0.097, rectRadius: 0.02, fill: {color: Q.color}, line: {type: 'none'}});
      s.addText(Q.label + ' · ' + (Q.expected ? 'Expected' : 'Closed'), {x: x + 0.18, y: 2.449, w: W - 0.2, h: 0.261, fontSize: 14, bold: true, color: P.ink, fontFace: FONT, margin: 0, isTextBox: true});
      table(s, Q, x, W, n);
    });

    const notes = [];
    if (M.stale.length) notes.push(M.stale.length + ' open deal' + (M.stale.length === 1 ? ' has a' : 's have a') + ' close date before ' + M.quarters[M.quarters.length - 1].label + ' and ' + (M.stale.length === 1 ? 'is' : 'are') + ' not shown: update the close date in HubSpot');
    s.addText((notes.length ? notes.join(' · ') + '\n' : '') + 'Source: HubSpot SEA Sales Pipeline – closed-won deals by close date; Expected = deals closed so far this quarter plus open deals (On-Hold excluded) with a close date in the quarter, full value; deal amount in USD · data as of ' + dt(M.asof),
      {x: L, y: 6.8, w: 11.2, h: 0.5, fontSize: 8.5, color: P.mute, fontFace: FONT, margin: 0, valign: 'bottom', isTextBox: true});

    const cur = M.quarters[M.quarters.length - 1];
    s.addNotes(M.label + ', ' + M.fy + '. ' + M.quarters.filter((Q) => !Q.expected).map((Q) => 'Closed in ' + Q.label + ': ' + Q.closed.length + ' account' + (Q.closed.length === 1 ? '' : 's') + ', USD ' + n0(Q.total) + '.').join(' ') +
      ' Expected in ' + cur.label + ': USD ' + n0(cur.total) + ' (' + cur.closed.length + ' closed so far, USD ' + n0(cur.closedTotal) + '; ' + cur.open.length + ' open, USD ' + n0(cur.openTotal) + '). Totals are calculated from the deal values listed.');
  }

  function table(s, Q, x, W, n) {
    const thin = {type: 'solid', pt: 0.75, color: P.line};
    const tw = W - 0.028, c0 = tw * (n >= 4 ? 0.58 : 0.62), c1 = tw - c0;
    const hdr = (t, align) => ({text: t, options: {bold: true, color: 'FFFFFF', fill: {color: Q.color}, align, valign: 'middle', fontSize: n >= 4 ? 11 : 12.75}});
    const items = Q.closed.map((r) => ({r, closed: true})).concat(Q.open.map((r) => ({r, closed: false})));
    const two = Q.expected;                                      // Expected rows carry a status line under the account
    const fs = n >= 4 || items.length > 6 ? 10.5 : 12;
    const name = (o) => o.r.company || o.r.deal;
    // estimated height of a row once the account name wraps (Arial: ~0.45 em average character width, wrapped word by word)
    const cpl = Math.max(8, Math.floor((c0 - 0.2) / (fs * 0.45 / 72)));
    const lines = (t) => { let n = 1, w = 0;
      t.split(/\s+/).forEach((wd) => { const L = wd.length; if (!w) w = L; else if (w + 1 + L <= cpl) w += 1 + L; else { n++; w = L; } while (w > cpl) { n++; w -= cpl; } });
      return n; };
    const lineH = fs * 1.2 / 72;
    const est = (o) => Math.max(two ? 0.46 : 0.36, lines(name(o)) * lineH + (two ? (fs - 2.5) * 1.2 / 72 : 0) + 0.1);
    // body rows + total must end above the source line: table body starts at 3.21 in, source line from ~6.9 in
    const ROOM = 3.6, TOTAL = 0.38, MORE = 0.36;
    let shown = [], used = TOTAL, more = null;
    for (let i = 0; i < items.length; i++) {
      const h = est(items[i]), last = i === items.length - 1;
      if (used + h + (last ? 0 : MORE) > ROOM) { const rest = items.slice(i); more = {n: rest.length, v: sum(rest.map((o) => o.r))}; break; }
      shown.push([items[i], h]); used += h;
    }
    const acct = (o) => { if (!two) return name(o);
      const st = o.closed ? 'Closed ' + dm(o.r.close_date) : stageLbl(o.r.stage) + ' · close ' + dm(o.r.close_date);
      return [{text: name(o), options: {breakLine: true}}, {text: st, options: {fontSize: fs - 2.5, color: o.closed ? '2E8B57' : P.mute, bold: o.closed}}]; };
    const cell = (t, align, o = {}) => ({text: t, options: Object.assign({align, valign: 'middle', color: P.body, fill: {color: 'FFFFFF'}}, o)});
    const rows = [[hdr('Account', 'left'), hdr('Value (USD)', 'right')]], hs = [0.43];
    shown.forEach(([o, h]) => { rows.push([cell(acct(o), 'left'), cell(n0(val(o.r)), 'right')]); hs.push(h); });
    if (more) { rows.push([cell('+ ' + more.n + ' more account' + (more.n === 1 ? '' : 's'), 'left', {italic: true, color: P.mute}), cell(n0(more.v), 'right', {italic: true, color: P.mute})]); hs.push(MORE); }
    if (!items.length) { rows.push([cell(Q.expected ? 'No closed or open deals in ' + Q.label : 'No closures in ' + Q.label, 'left', {italic: true, color: P.mute, colspan: 2})]); hs.push(0.43); }
    rows.push([cell('Total', 'left', {bold: true, color: P.ink, fill: {color: P.card}}), cell(n0(Q.total), 'right', {bold: true, color: P.ink, fill: {color: P.card}})]); hs.push(TOTAL);
    s.addTable(rows, {x: x + 0.014, y: 2.777, w: tw, colW: [c0, c1], fontSize: fs, fontFace: FONT,
      rowH: hs, border: thin, margin: [0.03, 0.1, 0.03, 0.1], autoPage: false});
  }

  BTN.addEventListener('click', async () => {
    const label = BTN.textContent; BTN.disabled = true; BTN.textContent = 'Building…';
    try {
      const [D] = await Promise.all([getJSON('data/details.json'), loadLib()]);
      const models = [model(D, null)].concat(COUNTRIES.map((c) => model(D, c)));
      window.SEA_MONTHLY_MODELS = models; // for tests
      await build(models).writeFile({fileName: 'SEA_Monthly_Business_Review_' + models[0].asof + '.pptx'});
    } catch (e) { alert('Could not build the monthly review: ' + e.message); }
    finally { BTN.disabled = false; BTN.textContent = label; }
  });
})();
