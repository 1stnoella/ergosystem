(function(){const OWN = '에르고시스템';
const num = (v) => Number(v);
dash.calc('competitor_adj', {
  title: '동업계 매출 (자사는 판매처별 매출로 대체)',
  description: '동업계 엑셀 값에서 에르고시스템 매출만 2026년 11월 판매처별 매출(2번 탭과 같은 판매가 합계, 데이터 마지막 날까지)로 바꿉니다. 백만원, 소수 첫째 자리.',
  inputs: ['competitor_sales', 'lines'],
  fn: (competitor_sales, lines) => {
    const MONTH = '2026-11';
    const MAP = { 센텀시티: '신세계 센텀점', 대구: '신세계 대구점', '본점(신세계)': '신세계 본점', 본점: '현대 본점', 판교: '현대 판교', 킨텍스: '현대 킨텍스', 잠실점: '롯데 잠실', 인천점: '롯데 인천', 동탄: '롯데 동탄', 타임월드: '갤러리아 타임월드', 광교: '갤러리아 광교' };
    const sum = new Map();
    for (const r of lines) if (r.y === 2026 && r.ym === MONTH) sum.set(r.store, (sum.get(r.store) || 0) + r.sale);
    return competitor_sales.map((r) => {
      if (r.브랜드 !== OWN || !MAP[r.매장]) return { 백화점: r.백화점, 매장: r.매장, 브랜드: r.브랜드, 매출: Number(r.매출) };
      const won = sum.get(MAP[r.매장]) || 0;
      return { 백화점: r.백화점, 매장: r.매장, 브랜드: r.브랜드, 매출: Math.round(won / 1e5) / 10 };
    });
  }
});
dash.calc('cmp_store_rank', {
  title: '매장별 브랜드 매출 순위',
  description: '매장마다 브랜드 매출을 높은 순으로 정렬하고 순위를 붙입니다.',
  inputs: ['competitor_adj'],
  fn: (competitor_adj) => {
    const out = [];
    const by = new Map();
    competitor_adj.forEach((r) => { if (!by.has(r.매장)) by.set(r.매장, []); by.get(r.매장).push(r); });
    by.forEach((rows) => {
      rows.slice().sort((a, b) => Number(b.매출) - Number(a.매출)).forEach((r, i) => {
        out.push({ 백화점: r.백화점, 매장: r.매장, 브랜드: r.브랜드, 매출: Number(r.매출), 순위: i + 1 });
      });
    });
    return out;
  }
});
dash.calc('cmp_brand_avg', {
  title: '브랜드 평균 매출 순위',
  description: '브랜드별로 매출이 0보다 큰 입점 점포의 평균 매출을 구해 높은 순으로 순위를 매깁니다.',
  inputs: ['competitor_adj'],
  fn: (competitor_adj) => {
    const g = new Map();
    competitor_adj.forEach((r) => { const v = Number(r.매출); if (!(v > 0)) return; const o = g.get(r.브랜드) || { n: 0, s: 0 }; o.n += 1; o.s += v; g.set(r.브랜드, o); });
    const rows = [...g].map(([b, o]) => ({ 브랜드: b, 점포수: o.n, 평균: Math.round(o.s / o.n * 10) / 10 }));
    rows.sort((a, b) => b.평균 - a.평균 || b.점포수 - a.점포수);
    rows.forEach((r, i) => { r.순위 = i > 0 && rows[i - 1].평균 === r.평균 ? rows[i - 1].순위 : i + 1; });
    return rows;
  }
});
dash.calc('cmp_store_summary', {
  title: '매장별 경쟁사 평균과 자사 차이',
  description: '매장마다 에르고시스템을 뺀 브랜드(매출 0 제외)의 평균 매출, 자사 매출, 그 차이를 구합니다.',
  inputs: ['competitor_adj'],
  fn: (competitor_adj) => {
    const by = new Map();
    competitor_adj.forEach((r) => { if (!by.has(r.매장)) by.set(r.매장, []); by.get(r.매장).push(r); });
    return [...by].map(([store, rows]) => {
      const comp = rows.filter((r) => r.브랜드 !== '에르고시스템' && Number(r.매출) > 0).map((r) => Number(r.매출));
      const own = rows.find((r) => r.브랜드 === '에르고시스템');
      const avg = Math.round(comp.reduce((a, b) => a + b, 0) / comp.length * 10) / 10;
      const ownV = own ? Number(own.매출) : 0;
      return { 매장: store, 평균: avg, 자사매출: ownV, 차이: Math.round((ownV - avg) * 10) / 10 };
    });
  }
});
dash.calc('cmp_kpi', {
  title: '에르고시스템 요약',
  description: '에르고시스템의 총매출, 매장당 평균, 평균 매출 순위, 경쟁사 평균을 넘은 매장 수입니다.',
  inputs: ['cmp_brand_avg', 'cmp_store_summary'],
  fn: (cmp_brand_avg, cmp_store_summary) => {
    const me = cmp_brand_avg.find((r) => r.브랜드 === '에르고시스템') || {};
    const total = cmp_store_summary.reduce((a, r) => a + r.자사매출, 0);
    return [{
      자사총매출: Math.round(total * 10) / 10,
      자사평균: me.평균,
      자사순위: me.순위,
      브랜드수: cmp_brand_avg.length,
      매장수: cmp_store_summary.length,
      평균초과매장: cmp_store_summary.filter((r) => r.차이 > 0).length
    }];
  }
});

const f1 = d3.format(',.1f');
const enc = (s) => encodeURIComponent(s);
const cell = (text, cls) => { const td = document.createElement('td'); td.textContent = text; if (cls) td.className = cls; return td; };

dash.draw('cmpVal', (el) => {
  const id = el.dataset.source;
  const g = dash.data(id);
  el.classList.remove('cmp-pos', 'cmp-neg');
  if (g.status !== 'ok') { el.textContent = '—'; return; }
  let row;
  if (el.dataset.row != null) row = g.data[Number(el.dataset.row)];
  else if (el.dataset.where) {
    const [k, v] = el.dataset.where.split('=');
    row = g.data.find((r) => String(r[k]) === v);
  }
  const v = row ? row[el.dataset.field] : undefined;
  if (v == null || Number.isNaN(Number(v))) { el.textContent = '—'; return; }
  const n = Number(v);
  const isInt = ['자사순위', '브랜드수', '매장수', '평균초과매장'].includes(el.dataset.field);
  if (el.dataset.sign) {
    el.textContent = (n > 0 ? '+' : '') + f1(n);
    el.classList.add(n >= 0 ? 'cmp-pos' : 'cmp-neg');
  } else el.textContent = isInt ? d3.format(',')(n) : f1(n);
});

dash.draw('cmpStore', (tb) => {
  const g = dash.data('cmp_store_rank');
  if (g.status !== 'ok') { tb.replaceChildren(); return; }
  const st = tb.dataset.store;
  tb.replaceChildren(...g.data.filter((r) => r.매장 === st).map((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = enc(r.매장) + ',' + enc(r.브랜드);
    if (r.브랜드 === OWN) tr.className = 'cmp-own';
    tr.append(cell(String(r.순위), 'cmp-num'), cell(r.브랜드), cell(f1(r.매출), 'cmp-num'));
    return tr;
  }));
});

dash.draw('cmpRank', (tb) => {
  const g = dash.data('cmp_brand_avg');
  if (g.status !== 'ok') { tb.replaceChildren(); return; }
  const max = d3.max(g.data, (r) => r.평균) || 1;
  tb.replaceChildren(...g.data.map((r) => {
    const tr = document.createElement('tr');
    if (r.브랜드 === OWN) tr.className = 'cmp-own';
    const td = document.createElement('td');
    const wrap = document.createElement('div'); wrap.className = 'cmp-barcell';
    const bar = document.createElement('span'); bar.className = 'cmp-bar';
    bar.style.width = Math.max(2, Math.round(r.평균 / max * 64)) + 'px';
    bar.style.background = dash.colors[0];
    const t = document.createElement('span'); t.textContent = f1(r.평균);
    wrap.append(bar, t); td.append(wrap);
    tr.append(cell(String(r.순위), 'cmp-num'), cell(r.브랜드), cell(String(r.점포수), 'cmp-num'), td);
    return tr;
  }));
});
})();
