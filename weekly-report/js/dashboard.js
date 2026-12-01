(() => {
  const num = d3.format(',');
  const F = {
    won: (v) => (v == null || !isFinite(v) ? '–' : num(Math.round(v))),
    int: (v) => (v == null || !isFinite(v) ? '–' : num(v)),
    pct: (v) => (v == null || !isFinite(v) ? '–' : d3.format('.1%')(v)),
    g: (v) => (v == null || !isFinite(v) ? '–' : (v > 0 ? '+' : '') + d3.format('.1%')(v)),
    ym: (v) => (v ? Number(v.slice(5)) + '월' : '–'),
    txt: (v) => (v == null ? '' : String(v)),
  };
  const axisFmt = (v) => (Math.abs(v) >= 1e8 ? d3.format('~r')(+(v / 1e8).toFixed(1)) + '억' : Math.abs(v) >= 1e4 ? num(Math.round(v / 1e4)) + '만' : num(v));
  const months = () => { const d = dash.data('monthly_cmp'); return d.status === 'ok' ? d.data.map((r) => r.ym) : []; };
  const cur = () => { const ms = months(); const p = dash.params().month; return ms.includes(p) ? p : ms[ms.length - 1]; };
  const daysIn = (ym) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();
  const tone = (el, fmt, v) => {
    el.classList.remove('es-up', 'es-down', 'es-zero');
    if (fmt === 'g' && v != null && isFinite(v)) el.classList.add(v > 0 ? 'es-up' : v < 0 ? 'es-down' : 'es-zero');
  };

  // 탭
  const tabs = document.querySelectorAll('.es-tabs [data-tab]');
  const show = (id) => {
    tabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === id)));
    document.querySelectorAll('.es-page').forEach((s) => { s.hidden = s.id !== id; });
    dash.setLink(id);
  };
  tabs.forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));
  const h = location.hash.slice(1);
  if ([...tabs].some((b) => b.dataset.tab === h)) show(h);

  // 기준월 선택
  dash.draw('month', (sel) => {
    const ms = months().slice().reverse();
    sel.replaceChildren(...ms.map((m) => new Option(m.slice(0, 4) + '년 ' + Number(m.slice(5)) + '월', m)));
    sel.value = cur() || '';
    sel.onchange = () => dash.setParams({ month: sel.value });
  });

  // 단일 값
  dash.draw('cell', (el) => {
    const d = dash.data(el.dataset.source), m = cur();
    if (d.status !== 'ok' || !m) { el.textContent = '—'; tone(el); return; }
    const where = el.dataset.wt.replace('{m}', m);
    el.dataset.where = where;
    const [k, v] = where.split('=');
    const row = d.data.find((r) => String(r[k]) === v);
    const val = row ? row[el.dataset.field] : null;
    const fmt = el.dataset.fmt;
    el.textContent = F[fmt](val);
    tone(el, fmt, val);
  });

  // 표
  const failRow = (tb, d) => {
    if (d.status !== 'error' && d.status !== 'connect') return;
    const tr = document.createElement('tr'), td = document.createElement('td');
    td.colSpan = 50; td.innerHTML = '<div class="es-fail">Failed to load</div>';
    tr.append(td); tb.append(tr);
  };
  const table = (name, src, filter, cols, opts = {}) => dash.draw(name, (tb) => {
    tb.replaceChildren();
    const d = dash.data(src), m = cur();
    if (d.status !== 'ok' || !m) { failRow(tb, d); return; }
    const nDays = daysIn(m);
    const dowOf = (day) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, day)).getUTCDay();
    if (opts.days) tb.closest('table').querySelectorAll('th.es-day').forEach((th) => {
      const day = Number(th.dataset.day), w = dowOf(day);
      th.style.display = day > nDays ? 'none' : '';
      th.classList.toggle('es-red', day <= nDays && (w === 5 || w === 6 || w === 0));
      th.classList.toggle('es-sun', day <= nDays && w === 0 && day < nDays);
    });
    const rows = d.data.filter((r) => filter(r, m));
    if (opts.months) tb.closest('table').querySelectorAll('th.es-mon').forEach((th) => { th.style.display = Number(th.dataset.mon) > Number(m.slice(5)) ? 'none' : ''; });
    const hideW6 = opts.w6 && !rows.some((r) => r.w6);
    if (opts.w6) tb.closest('table').querySelectorAll('th.es-w6').forEach((th) => { th.style.display = hideW6 ? 'none' : ''; });
    for (const r of rows) {
      const tr = document.createElement('tr');
      tr.dataset.key = r[opts.key || 'key'];
      if (opts.rowClass) tr.className = opts.rowClass(r) || '';
      for (const c of cols) {
        const [f, fmt0, cls0] = c;
        const cls = typeof cls0 === 'function' ? cls0(r) : cls0;
        const fmt = typeof fmt0 === 'function' ? fmt0(r) : fmt0;
        const td = document.createElement('td');
        const v = r[f];
        td.textContent = fmt !== 'txt' && v === 0 ? '-' : F[fmt](v);
        td.className = (fmt === 'txt' ? 'es-txt' : 'es-num') + (cls ? ' ' + cls : '');
        if (fmt !== 'txt' && v === 0) td.classList.add('es-zero');
        tone(td, fmt, v);
        if (opts.days && /^[dq]\d\d$/.test(f)) {
          const day = Number(f.slice(1));
          if (day > nDays) td.style.display = 'none';
          else if (dowOf(day) === 0 && day < nDays) td.classList.add('es-sun');
        }
        if (hideW6 && f === 'w6') td.style.display = 'none';
        tr.append(td);
      }
      tb.append(tr);
    }
  });
  const inMonth = (r, m) => r.ym === m;
  const DAYS = d3.range(1, 32).map((i) => 'd' + String(i).padStart(2, '0'));

  const wkend = (r) => (['금', '토', '일'].includes(r.dow) ? 'es-red' : '');
  table('dailyTable', 'daily_cmp', inMonth, [['date', 'txt', wkend], ['dow', 'txt', wkend], ['list', 'won'], ['sale', 'won'], ['disc', 'pct'], ['voucher', 'won'], ['fdisc', 'pct'], ['py_list', 'won'], ['py_sale', 'won'], ['py_disc', 'pct'], ['py_voucher', 'won'], ['py_fdisc', 'pct'], ['sale_g', 'g']], { key: 'date', rowClass: (r) => (r.dow === '일' ? 'es-week-end' : '') });
  const chanRow = (r) => (r.ch === '전체' ? 'es-total-row' : '');
  table('chanMonth', 'channel_cmp', inMonth, [['ch', 'txt'], ['list', 'won'], ['sale', 'won'], ['disc', 'pct'], ['real', 'won'], ['voucher', 'won'], ['fdisc', 'pct'], ['qty', 'int'], ['py_sale', 'won'], ['sale_g', 'g']], { rowClass: chanRow });
  table('chanYtd', 'channel_cmp', inMonth, [['ch', 'txt'], ['ytd_list', 'won'], ['ytd_sale', 'won'], ['ytd_disc', 'pct'], ['ytd_real', 'won'], ['ytd_voucher', 'won'], ['ytd_fdisc', 'pct'], ['ytd_qty', 'int'], ['pytd_sale', 'won'], ['ytd_sale_g', 'g']], { rowClass: chanRow });
  table('storeMatrix', 'store_month', (r, m) => r.ym === m && (r.level === 'total' || r.m_sale !== 0), [['grp', 'txt', 'es-c1'], ['store', 'txt', 'es-c2'], ...DAYS.map((f) => [f, 'int']), ['m_sale', 'int'], ['py_m_sale', 'int'], ['m_g', 'g'], ['ytd_sale', 'int'], ['pytd_sale', 'int'], ['ytd_g', 'g'], ['m_qty', 'int'], ['py_m_qty', 'int'], ['ytd_qty', 'int'], ['pytd_qty', 'int']], { days: true, rowClass: (r) => (r.level === 'group' ? 'es-sub-row' : r.level === 'total' ? 'es-total-row' : '') });
  const QDAYS = DAYS.map((f) => 'q' + f.slice(1));
  table('storeQty', 'store_month', (r, m) => r.ym === m && (r.level === 'total' || r.m_sale !== 0), [['grp', 'txt', 'es-c1'], ['store', 'txt', 'es-c2'], ...QDAYS.map((f) => [f, 'int']), ['m_qty', 'int'], ['py_m_qty', 'int'], ['m_qg', 'g'], ['ytd_qty', 'int'], ['pytd_qty', 'int'], ['ytd_qg', 'g']], { days: true, rowClass: (r) => (r.level === 'group' ? 'es-sub-row' : r.level === 'total' ? 'es-total-row' : '') });
  const brandRow = (r) => (r.brand === '총 합계' ? 'es-total-row' : '');
  table('brandMonth', 'brand_month', inMonth, [['brand', 'txt'], ['m_sale', 'won'], ['m_qty', 'int'], ['m_share', 'pct'], ['m_avg', 'won'], ['py_m_sale', 'won'], ['py_m_qty', 'int'], ['py_m_share', 'pct'], ['py_m_avg', 'won'], ['m_g', 'g']], { rowClass: brandRow });
  table('brandYtd', 'brand_month', inMonth, [['brand', 'txt'], ['ytd_sale', 'won'], ['ytd_qty', 'int'], ['ytd_share', 'pct'], ['ytd_avg', 'won'], ['pytd_sale', 'won'], ['pytd_qty', 'int'], ['pytd_share', 'pct'], ['pytd_avg', 'won'], ['ytd_g', 'g']], { rowClass: brandRow });
  const bdFmt = (r) => (r.metric === '신장률' ? 'g' : 'int');
  table('brandDaily', 'brand_daily', inMonth, [['brand', 'txt', 'es-c1'], ['metric', 'txt', 'es-c2'], ...DAYS.map((f) => [f, bdFmt]), ['total', bdFmt]], { days: true, rowClass: (r) => (r.brand === '총 합계' ? 'es-total-row' : r.metric === '금년' ? 'es-sub-row' : '') });
  table('modelTable', 'model_month', inMonth, [['brand', 'txt'], ['model', 'txt'], ['m_qty', 'int'], ['m_sale', 'won'], ['ytd_qty', 'int'], ['ytd_sale', 'won'], ['py_m_qty', 'int'], ['py_m_sale', 'won'], ['qty_g', 'g'], ['sale_g', 'g']], { rowClass: (r) => (r.brand === '총 합계' ? 'es-total-row' : '') });
  table('monthModels', 'model_mq', inMonth, [['brand', 'txt'], ['model', 'txt'], ...d3.range(1, 13).map((i) => ['m' + String(i).padStart(2, '0'), 'int', (r) => (r['m' + String(i).padStart(2, '0')] == null ? 'es-hide' : '')]), ['cur', 'int'], ['ytd', 'int']], { months: true, rowClass: (r) => (r.brand === '총 합계' ? 'es-total-row' : r.model === '브랜드 합계' ? 'es-sub-row' : '') });
  table('monthModelsSale', 'model_mq', inMonth, [['brand', 'txt'], ['model', 'txt'], ...d3.range(1, 13).map((i) => ['s' + String(i).padStart(2, '0'), 'int', (r) => (r['s' + String(i).padStart(2, '0')] == null ? 'es-hide' : '')]), ['scur', 'int'], ['sytd', 'int']], { months: true, rowClass: (r) => (r.brand === '총 합계' ? 'es-total-row' : r.model === '브랜드 합계' ? 'es-sub-row' : '') });
  dash.draw('weekModelsYear', (tb) => {
    tb.replaceChildren();
    const d = dash.data('model_wk_year');
    if (d.status !== 'ok') { failRow(tb, d); return; }
    const last = d.data.length ? d3.max(d3.range(1, 54).filter((i) => d.data[0]['w' + String(i).padStart(2, '0')] != null)) || 0 : 0;
    tb.closest('table').querySelectorAll('th.es-wk').forEach((th) => { th.style.display = Number(th.dataset.wk) > last ? 'none' : ''; });
    for (const r of d.data) {
      const tr = document.createElement('tr');
      tr.dataset.key = r.key;
      tr.className = r.brand === '총 합계' ? 'es-total-row' : r.model === '브랜드 합계' ? 'es-sub-row' : '';
      const cells = [['brand', 'txt', 'es-c1'], ['model', 'txt', 'es-c2'], ...d3.range(1, last + 1).map((i) => ['w' + String(i).padStart(2, '0'), 'int']), ['total', 'int']];
      for (const [f, fmt, cls] of cells) {
        const td = document.createElement('td');
        const v = r[f];
        td.textContent = fmt !== 'txt' && v === 0 ? '-' : F[fmt](v);
        td.className = (fmt === 'txt' ? 'es-txt' : 'es-num') + (cls ? ' ' + cls : '') + (fmt !== 'txt' && v === 0 ? ' es-zero' : '');
        tr.append(td);
      }
      tb.append(tr);
    }
  });

  dash.draw('dow', (el) => {
    const m = cur();
    if (!m) { el.textContent = '—'; return; }
    el.textContent = '일월화수목금토'[new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, Number(el.dataset.day))).getUTCDay()];
  });
  dash.draw('weekRanges', (el) => {
    const d = dash.data('month_weeks'), m = cur();
    if (d.status !== 'ok' || !m) { el.textContent = '—'; return; }
    el.textContent = d.data.filter((r) => r.ym === m).map((r) => r.w + '주 ' + r.from + (r.to !== r.from ? '–' + r.to.split('/')[1] : '')).join(' · ');
  });

  // 차트 공통
  const frame = (el, height) => {
    el.replaceChildren();
    const width = Math.max(300, el.clientWidth || 600);
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${width} ${height}`).attr('height', height);
    const tip = d3.select(el).append('div').attr('class', 'es-tip').style('display', 'none');
    return { svg, tip, width, height };
  };
  const yAxisLeft = (svg, y, height, mb) => {
    const g = svg.append('g').attr('class', 'grid');
    const ax = g.call(d3.axisLeft(y).ticks(5).tickFormat(axisFmt).tickSize(0)).attr('font-size', null).attr('font-family', null);
    ax.select('.domain').remove();
    let w = 0;
    ax.selectAll('text').each(function () { w = Math.max(w, this.getComputedTextLength()); });
    return { g: ax, ml: Math.ceil(w) + 10 };
  };
  const failChart = (el, d) => { el.replaceChildren(); if (d.status === 'error' || d.status === 'connect') el.innerHTML = '<div class="es-fail">Failed to load</div>'; };
  const showTip = (tip, el, html, x, y, width) => {
    tip.style('display', null).html(html);
    const tw = tip.node().offsetWidth;
    tip.style('left', Math.max(0, Math.min(width - tw, x + 12)) + 'px').style('top', Math.max(0, y - 10) + 'px');
  };

  // 일자별 매출 차트
  dash.draw('dailyChart', (el) => {
    const d = dash.data('daily_cmp'), m = cur();
    if (d.status !== 'ok' || !m) return failChart(el, d);
    const rows = d.data.filter((r) => r.ym === m);
    const { svg, tip, width, height } = frame(el, 260);
    const mt = 10, mb = 24, mr = 8;
    const max = d3.max(rows, (r) => Math.max(r.sale, r.py_sale)) || 1;
    const y = d3.scaleLinear([Math.min(0, d3.min(rows, (r) => Math.min(r.sale, r.py_sale))), max], [height - mb, mt]).nice();
    const { g: yg, ml } = yAxisLeft(svg, y, height, mb);
    yg.attr('transform', `translate(${ml - 6},0)`);
    yg.selectAll('.tick').append('line').attr('x1', 6).attr('x2', width - ml - mr + 6).attr('stroke', 'var(--cds-chart-grid)');
    const x = d3.scaleBand(rows.map((r) => r.dd), [ml, width - mr]).padding(0.25);
    const step = Math.ceil(rows.length / Math.max(1, Math.floor((width - ml) / 28)));
    svg.append('g').attr('transform', `translate(0,${height - mb})`).call(d3.axisBottom(x).tickSize(0).tickPadding(6).tickValues(x.domain().filter((v, i) => i % step === 0))).attr('font-size', null).attr('font-family', null).select('.domain').attr('stroke', 'var(--cds-chart-axis)');
    svg.append('g').selectAll('rect').data(rows).join('rect')
      .attr('x', (r) => x(r.dd)).attr('width', x.bandwidth()).attr('rx', 2)
      .attr('y', (r) => y(Math.max(0, r.sale))).attr('height', (r) => Math.abs(y(r.sale) - y(0)))
      .attr('fill', dash.colors[0]);
    const line = d3.line().x((r) => x(r.dd) + x.bandwidth() / 2).y((r) => y(r.py_sale));
    svg.append('path').datum(rows).attr('d', line).attr('fill', 'none').attr('stroke', dash.colors[1]).attr('stroke-width', 2).attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round');
    const hover = svg.append('rect').attr('x', ml).attr('y', mt).attr('width', width - ml - mr).attr('height', height - mt - mb).attr('fill', 'transparent');
    hover.on('mousemove', (ev) => {
      const [px, py] = d3.pointer(ev);
      const i = Math.max(0, Math.min(rows.length - 1, Math.floor((px - ml) / x.step())));
      const r = rows[i];
      showTip(tip, el, `<div class="h">${r.date} (${r.dow})</div><div><span class="sw" style="background:${dash.colors[0]}"></span>당월 ${F.won(r.sale)}원</div><div><span class="sw" style="background:${dash.colors[1]}"></span>전년 ${F.won(r.py_sale)}원</div><div>신장률 ${F.g(r.sale_g)}</div>`, px, py, width);
    }).on('mouseleave', () => tip.style('display', 'none'));
  });

  // 브랜드별 당월 매출 차트
  dash.draw('brandChart', (el) => {
    const d = dash.data('brand_month'), m = cur();
    if (d.status !== 'ok' || !m) return failChart(el, d);
    const rows = d.data.filter((r) => r.ym === m && r.brand !== '총 합계' && (r.m_sale || r.py_m_sale));
    const bh = 30;
    const { svg, tip, width, height } = frame(el, Math.max(120, rows.length * bh + 30));
    let ml = 0;
    const tmp = svg.append('g');
    rows.forEach((r) => { ml = Math.max(ml, tmp.append('text').text(r.brand).node().getComputedTextLength()); });
    tmp.remove();
    ml = Math.ceil(ml) + 12;
    const mr = 90;
    const x = d3.scaleLinear([0, d3.max(rows, (r) => Math.max(r.m_sale, r.py_m_sale)) || 1], [ml, width - mr]);
    const y = d3.scaleBand(rows.map((r) => r.brand), [6, height - 24]).padding(0.25);
    svg.append('g').attr('transform', `translate(0,${height - 24})`).call(d3.axisBottom(x).ticks(Math.max(2, Math.floor((width - ml) / 90))).tickFormat(axisFmt).tickSize(0).tickPadding(6)).attr('font-size', null).attr('font-family', null).select('.domain').attr('stroke', 'var(--cds-chart-axis)');
    const g = svg.append('g').selectAll('g').data(rows).join('g');
    g.append('text').attr('x', ml - 8).attr('y', (r) => y(r.brand) + y.bandwidth() / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((r) => r.brand);
    g.append('rect').attr('x', ml).attr('y', (r) => y(r.brand)).attr('height', y.bandwidth() * 0.65).attr('width', (r) => Math.max(0, x(Math.max(0, r.m_sale)) - ml)).attr('rx', 2).attr('fill', dash.colors[0]);
    g.append('rect').attr('x', ml).attr('y', (r) => y(r.brand) + y.bandwidth() * 0.72).attr('height', y.bandwidth() * 0.28).attr('width', (r) => Math.max(0, x(Math.max(0, r.py_m_sale)) - ml)).attr('rx', 1).attr('fill', 'var(--cds-chart-muted)');
    g.append('text').attr('x', (r) => x(Math.max(0, r.m_sale, r.py_m_sale)) + 6).attr('y', (r) => y(r.brand) + y.bandwidth() * 0.33).attr('dy', '0.35em').text((r) => axisFmt(r.m_sale));
    g.append('rect').attr('x', 0).attr('width', width).attr('y', (r) => y(r.brand)).attr('height', y.bandwidth()).attr('fill', 'transparent')
      .on('mousemove', (ev, r) => { const [px, py] = d3.pointer(ev, el); showTip(tip, el, `<div class="h">${r.brand}</div><div><span class="sw" style="background:${dash.colors[0]}"></span>당월 ${F.won(r.m_sale)}원 (${F.pct(r.m_share)})</div><div><span class="sw" style="background:var(--cds-chart-muted)"></span>전년 동월 ${F.won(r.py_m_sale)}원</div><div>신장률 ${F.g(r.m_g)}</div>`, px, py, width); })
      .on('mouseleave', () => tip.style('display', 'none'));
  });

  // 주차별 추이 차트
  const weekChart = (el, brand) => {
    const d = dash.data('weekly_trend');
    if (d.status !== 'ok') return failChart(el, d);
    const rows = d.data.filter((r) => r.brand === brand);
    if (!rows.length) { el.replaceChildren(); return; }
    const { svg, tip, width, height } = frame(el, 260);
    const mt = 14, mb = 24, mr = 56;
    const y = d3.scaleLinear([Math.min(0, d3.min(rows, (r) => Math.min(r.qty || 0, r.py_qty || 0))), d3.max(rows, (r) => Math.max(r.qty || 0, r.py_qty || 0)) || 1], [height - mb, mt]).nice();
    const { g: yg, ml } = yAxisLeft(svg, y, height, mb);
    yg.attr('transform', `translate(${ml - 6},0)`);
    yg.selectAll('.tick').append('line').attr('x1', 6).attr('x2', width - ml - mr + 6).attr('stroke', 'var(--cds-chart-grid)');
    const x = d3.scaleLinear([1, d3.max(rows, (r) => r.week)], [ml, width - mr]);
    svg.append('g').attr('transform', `translate(0,${height - mb})`).call(d3.axisBottom(x).ticks(Math.min(13, Math.floor((width - ml) / 44))).tickFormat((v) => v + '주').tickSize(0).tickPadding(6)).attr('font-size', null).attr('font-family', null).select('.domain').attr('stroke', 'var(--cds-chart-axis)');
    const cur = rows.filter((r) => r.qty != null);
    const mk = (k) => d3.line().defined((r) => r[k] != null).x((r) => x(r.week)).y((r) => y(r[k]));
    svg.append('path').datum(rows).attr('d', mk('py_qty')).attr('fill', 'none').attr('stroke', dash.colors[1]).attr('stroke-width', 2).attr('stroke-dasharray', '4 3');
    svg.append('path').datum(cur).attr('d', mk('qty')).attr('fill', 'none').attr('stroke', dash.colors[0]).attr('stroke-width', 2).attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round');
    const lc = cur[cur.length - 1], lp = rows[rows.length - 1];
    const labels = [];
    if (lc) labels.push({ x: x(lc.week), y: y(lc.qty), t: '2026', c: dash.colors[0] });
    labels.push({ x: x(lp.week), y: y(lp.py_qty), t: '2025', c: dash.colors[1] });
    const lt = svg.append('g').selectAll('text').data(labels).join('text').attr('x', (l) => l.x + 6).attr('y', (l) => l.y).attr('dy', '0.35em').attr('fill', (l) => l.c).text((l) => l.t);
    if (labels.length === 2) {
      const [a, b] = lt.nodes().map((n) => n.getBBox());
      if (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height) {
        const up = labels[1].y < labels[0].y;
        lt.filter((l, i) => i === 1).attr('y', labels[0].y + (up ? -1 : 1) * (a.height + 2));
      }
    }
    const dot = svg.append('circle').attr('r', 4).attr('fill', dash.colors[0]).style('display', 'none');
    const rule = svg.append('line').attr('y1', mt).attr('y2', height - mb).attr('stroke', 'var(--cds-chart-reference)').style('display', 'none');
    svg.append('rect').attr('x', ml).attr('y', mt).attr('width', width - ml - mr).attr('height', height - mt - mb).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [px, py] = d3.pointer(ev);
        const w = Math.round(x.invert(px));
        const r = rows.find((q) => q.week === w);
        if (!r) return;
        rule.style('display', null).attr('x1', x(w)).attr('x2', x(w));
        if (r.qty != null) dot.style('display', null).attr('cx', x(w)).attr('cy', y(r.qty)); else dot.style('display', 'none');
        showTip(tip, el, `<div class="h">${w}주차</div><div><span class="sw" style="background:${dash.colors[0]}"></span>2026년 ${F.int(r.qty)}개</div><div><span class="sw" style="background:${dash.colors[1]}"></span>2025년 ${F.int(r.py_qty)}개</div>`, px, py, width);
      })
      .on('mouseleave', () => { tip.style('display', 'none'); dot.style('display', 'none'); rule.style('display', 'none'); });
  };
  dash.draw('weekTotal', (el) => weekChart(el, '전체'));
  const wbrands = () => {
    const d = dash.data('weekly_trend');
    if (d.status !== 'ok') return [];
    const t = d3.rollup(d.data.filter((r) => r.brand !== '전체'), (v) => d3.sum(v, (r) => (r.qty || 0) + r.py_qty), (r) => r.brand);
    return [...t].filter(([, v]) => v).map(([b]) => b).sort((a, b) => a.localeCompare(b));
  };
  const wbrand = () => { const bs = wbrands(); const p = dash.params().wbrand; return bs.includes(p) ? p : bs[0]; };
  dash.draw('wbrand', (sel) => {
    sel.replaceChildren(...wbrands().map((b) => new Option(b, b)));
    sel.value = wbrand() || '';
    sel.onchange = () => dash.setParams({ wbrand: sel.value });
  });
  dash.draw('weekBrand', (el) => { const b = wbrand(); if (!b) return failChart(el, dash.data('weekly_trend')); weekChart(el, b); });
})();
