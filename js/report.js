/* 計算書與數量表 (HTML 報表，列印時輸出 PDF) */
'use strict';

const n2 = (v, d = 2) => (v == null || isNaN(v) ? '-' : Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
const OK = (b) => `<b class="${b ? 'ok' : 'ng'}">${b ? 'OK!' : 'NG!'}</b>`;
const kN = (kgf) => kgf * G / 1000;

// ---------- 小型 SVG 圖 ----------
function svgBox(w, h, inner) { return `<svg viewBox="0 0 ${w} ${h}" class="fig" xmlns="http://www.w3.org/2000/svg"><style>text{font-family:"Microsoft JhengHei",sans-serif;font-size:11px;fill:#111}.ax{stroke:#333;stroke-width:1;fill:none}.cv{stroke:#1d4ed8;stroke-width:1.5;fill:rgba(59,130,246,.15)}.cv2{stroke:#b91c1c;stroke-width:1.5;fill:rgba(239,68,68,.12)}.mb{stroke:#111;stroke-width:2.2;fill:none}.mbl{stroke:#888;stroke-width:1;fill:none;stroke-dasharray:3 2}.ar{stroke:#c2410c;stroke-width:1;fill:none}</style>${inner}</svg>`; }

function pressureFigure(d) {
  const pr = d.pr, H = d.p.wall.pourHeight, w = 560, h = 380, top = 30, bot = 340, x0 = 300;
  const sy = (bot - top) / H, maxP = pr.Pt, sx = 200 / maxP;
  const hm = Math.min(pr.hmax * 100, H);
  const pts = [[x0, top], [x0 - maxP * sx, top + hm * sy], [x0 - maxP * sx, bot], [x0, bot]];
  let o = `<polygon points="${pts.map((p) => p.join(',')).join(' ')}" class="cv2"/><line x1="${x0}" y1="${top - 10}" x2="${x0}" y2="${bot + 10}" class="ax"/><line x1="40" y1="${bot}" x2="${x0 + 40}" y2="${bot}" class="ax"/>`;
  o += `<text x="${x0 - maxP * sx + 6}" y="${top + hm * sy + 18}">P=${n2(pr.Pt)} t/m²</text><text x="${x0 - maxP * sx + 6}" y="${top + hm * sy + 32}">=${n2(pr.PkN)} kN/m²</text>`;
  o += `<line x1="${x0 + 30}" y1="${top}" x2="${x0 + 30}" y2="${top + hm * sy}" class="ax"/><text x="${x0 + 36}" y="${top + hm * sy / 2}">h=${n2(hm / 100)} m</text>`;
  o += `<line x1="${x0 + 90}" y1="${top}" x2="${x0 + 90}" y2="${bot}" class="ax"/><text x="${x0 + 96}" y="${(top + bot) / 2}">H=${n2(H / 100)} m</text>`;
  if (pr.type === 'SCC' || d.tbs.length) {
    // 標示各深度側壓與 Top Beam 間距 (間距變化處)
    const Hply = H + d.p.wall.plyExt, ys = [...d.tbs].sort((a, b) => b - a);
    let last = null;
    for (let k = 0; k < ys.length - 1; k++) {
      const s = r2(ys[k] - ys[k + 1], 1), zc = ys[k + 1] - d.p.wall.plyExt;
      if (s !== last && zc > 0 && zc < H) {
        const pz = pressureAt(pr, zc, H) * 10, yy = top + (H - zc) * sy;
        o += `<line x1="${x0 - pz * sx}" y1="${yy}" x2="${x0 + 150}" y2="${yy}" class="mbl"/><text x="${x0 + 152}" y="${yy + 4}">${n2(pz)} t/m² @${n2(s * 10, 0)}mm</text>`;
        last = s;
      }
    }
    void Hply;
  }
  return svgBox(w, h, o);
}

function plotXY(data, key, w, h, title, unit, cls) {
  const xs = data.map((p) => p.x), ys = data.map((p) => p[key]);
  const xmin = Math.min(...xs), xmax = Math.max(...xs), ymax = Math.max(1e-9, ...ys.map(Math.abs));
  const L = 50, R = w - 20, T = 22, B = h - 18, ym = (T + B) / 2;
  const X = (x) => L + (x - xmin) / (xmax - xmin || 1) * (R - L), Y = (y) => ym - y / ymax * (B - T) / 2;
  let o = `<text x="6" y="14" style="font-weight:bold">${title}</text><line x1="${L}" y1="${ym}" x2="${R}" y2="${ym}" class="ax"/>`;
  o += `<polygon points="${X(xmin)},${ym} ${data.map((p) => `${X(p.x).toFixed(1)},${Y(p[key]).toFixed(1)}`).join(' ')} ${X(xmax)},${ym}" class="${cls || 'cv'}"/>`;
  const imax = ys.reduce((bi, v, i) => (Math.abs(v) > Math.abs(ys[bi]) ? i : bi), 0);
  o += `<text x="${X(xs[imax])}" y="${Y(ys[imax]) + (ys[imax] >= 0 ? -4 : 12)}" text-anchor="middle">${n2(ys[imax], 3)} ${unit}</text>`;
  return `<g>${o}</g>`;
}
function beamFigure(res, sup, conv, labels) {
  // conv: {M: f, V: f, d: f}
  const w = 560, h = 120;
  const mom = res.mom.map((m) => ({ x: m.x, M: -conv.M(m.M) }));
  const sh = res.shear.map((m) => ({ x: m.x, V: conv.V(m.V) }));
  const df = res.diag.map((m) => ({ x: m.x, d: conv.d(m.uy) }));
  const xs = res.diag.map((p) => p.x), xmin = Math.min(...xs), xmax = Math.max(...xs);
  const X = (x) => 50 + (x - xmin) / (xmax - xmin || 1) * (w - 70);
  const supSvg = sup.map((s) => `<polygon points="${X(s.x)},62 ${X(s.x) - 5},72 ${X(s.x) + 5},72" fill="#444"/>`).join('');
  return svgBox(w, h * 3 + 10, `<g>${plotXY(mom, 'M', w, h, labels[0], labels[3], 'cv2')}${supSvg}</g><g transform="translate(0,${h})">${plotXY(sh, 'V', w, h, labels[1], labels[4])}</g><g transform="translate(0,${2 * h})">${plotXY(df, 'd', w, h, labels[2], labels[5])}</g>`);
}

/** 背架圖：mode = model | axial | moment | deformed */
function frameFigure(d, mode) {
  const fa = d.fa, fr = fa.fr, geo = d.geo;
  const xs = fr.nodes.map((n) => n.x), ys = fr.nodes.map((n) => n.y);
  const W = 420, H = 520, pad = 50;
  const minx = Math.min(...xs, -60), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const sc = Math.min((W - 2 * pad - 80) / (maxx - minx), (H - 2 * pad) / (maxy - miny));
  const X = (x) => pad + 70 + (x - minx) * sc, Y = (y) => H - pad - (y - miny) * sc;
  let o = '';
  let dsc = 0;
  if (mode === 'deformed') { const umax = Math.max(...fr.nodes.map((_, k) => Math.hypot(fr.U[k * 3], fr.U[k * 3 + 1]))); dsc = 22 / sc / (umax || 1); }
  const Nmax = Math.max(...fa.groups.map((g) => Math.abs(g.N)), 1);
  fa.groups.forEach((g) => {
    g.elems.forEach((ei) => {
      const e = fr.elems[ei], a = fr.nodes[e.i], b = fr.nodes[e.j];
      if (mode === 'deformed') {
        o += `<line x1="${X(a.x)}" y1="${Y(a.y)}" x2="${X(b.x)}" y2="${Y(b.y)}" class="mbl"/>`;
        o += `<line x1="${X(a.x + fr.U[e.i * 3] * dsc)}" y1="${Y(a.y + fr.U[e.i * 3 + 1] * dsc)}" x2="${X(b.x + fr.U[e.j * 3] * dsc)}" y2="${Y(b.y + fr.U[e.j * 3 + 1] * dsc)}" class="mb" style="stroke:#1d4ed8"/>`;
      } else {
        let col = '#111';
        if (mode === 'axial') { const f = fr.forces[ei].Nmax; col = f < 0 ? `rgba(220,38,38,${0.35 + 0.65 * Math.abs(f) / Nmax})` : `rgba(37,99,235,${0.35 + 0.65 * Math.abs(f) / Nmax})`; }
        if (mode === 'moment') { const m = fr.forces[ei].Mmax; const mm = Math.max(...fa.groups.map((gg) => gg.M), 1); col = `rgba(124,58,237,${0.25 + 0.75 * m / mm})`; }
        o += `<line x1="${X(a.x)}" y1="${Y(a.y)}" x2="${X(b.x)}" y2="${Y(b.y)}" class="mb" style="stroke:${col};stroke-width:${mode === 'model' ? 2 : 4}"/>`;
      }
    });
    // 標籤
    const e0 = fr.elems[g.elems[Math.floor(g.elems.length / 2)]], a = fr.nodes[e0.i];
    let lab = '';
    if (mode === 'model') lab = g.id;
    if (mode === 'axial' && Math.abs(g.N) > 1) lab = `${n2(g.N / 1000, 2)}t`;
    if (mode === 'moment' && g.M > 100) lab = `${n2(g.M / 1e5, 2)}t·m`;
    if (lab !== '' && g.role !== 'post') o += `<text x="${X(a.x) + 4}" y="${Y(a.y) - 3}" style="font-size:9.5px;fill:#334155">${lab}</text>`;
  });
  if (mode === 'model') {
    // 側壓載重箭頭
    const H0 = d.p.wall.pourHeight;
    for (let z = 0; z <= Math.min(H0, geo.zTop); z += 20) {
      const w = pressureAt(d.pr, z, H0) * d.trib; if (w <= 0) continue;
      const len = w / (pressureAt(d.pr, 0, H0) * d.trib) * 50;
      o += `<line x1="${X(0) - len}" y1="${Y(z)}" x2="${X(0) - 2}" y2="${Y(z)}" class="ar"/><polygon points="${X(0) - 2},${Y(z)} ${X(0) - 6},${Y(z) - 2} ${X(0) - 6},${Y(z) + 2}" fill="#c2410c"/>`;
    }
    o += `<text x="10" y="20">側壓線載重 w = P × ${n2(d.trib, 1)} cm (最大 ${n2(pressureAt(d.pr, 0, H0) * d.trib, 2)} kgf/cm)</text>`;
    const sp = geo.N[geo.support.pin], sr = geo.N[geo.support.roller];
    o += `<polygon points="${X(sp[0])},${Y(sp[1])} ${X(sp[0]) - 7},${Y(sp[1]) + 11} ${X(sp[0]) + 7},${Y(sp[1]) + 11}" fill="none" stroke="#16a34a" stroke-width="1.5"/>`;
    o += `<circle cx="${X(sr[0])}" cy="${Y(sr[1]) + 6}" r="5" fill="none" stroke="#16a34a" stroke-width="1.5"/>`;
  }
  if (mode === 'axial') o += `<text x="10" y="20">軸力圖 (紅=壓力、藍=拉力，單位 t)</text>`;
  if (mode === 'moment') o += `<text x="10" y="20">彎矩圖 (構件最大彎矩，單位 t·m)</text>`;
  if (mode === 'deformed') o += `<text x="10" y="20">變形圖 (放大顯示)，最大變位 ${n2(fa.dmax, 3)} cm</text>`;
  return svgBox(W, H, o);
}

// 一、設計參考 (預設清單；可於計算書頁「編輯設計參考」修改，存於 p.refs)
const REFS_DEFAULT = [
  '鋼構造建築物鋼結構設計技術規範 (內政部)。',
  '木構造建築物設計及施工技術規範 (內政部)。',
  '混凝土結構設計規範 D附篇 錨栓應用於混凝土結構 (內政部110.3.2台內營字第1100801841號)。',
  '美國混凝土協會 ACI347R-14 Guide to Formwork for Concrete (§4.2.2 混凝土側壓力)。',
  'AISC-ASD89 容許應力設計法 (構件軸力、彎矩互制檢核)。',
  '結構分析：本程式內建 2D 構架直接勁度法 (取代 SAP2000 / WinBeam)。'
];
const refList = (p) => (p.refs && p.refs.length ? p.refs : REFS_DEFAULT).map((r) => `<li>${esc(r)}</li>`).join('');

// ---------- 表格欄寬：拖曳欄線調整、雙擊欄線還原 (存於 p.colW，隨專案儲存，PDF 同步) ----------
let COLW = {};
const tblCols = (tb) => Math.max(0, ...Array.from(tb.rows).map((r) => Array.from(r.cells).reduce((s, c) => s + (c.colSpan || 1), 0)));
const tblKey = (tb) => {
  if (tb.dataset.tk) return tb.dataset.tk;
  const r = tb.rows[0], n = tblCols(tb);
  let k;
  if (tb.classList.contains('qt')) k = 'qty' + n;
  else {
    const cs = r ? Array.from(r.cells) : [], th = cs.filter((c) => c.tagName === 'TH');
    k = 'b' + n + ':' + (th.length ? th : cs.slice(0, 1)).map((c) => c.textContent.replace(/[\s\d.,]+/g, '').slice(0, 10)).join('|');
  }
  return (tb.dataset.tk = k);
};
function applyColW(root) {
  root.querySelectorAll('table.t').forEach((tb) => {
    const w = COLW[tblKey(tb)];
    let cg = tb.querySelector(':scope > colgroup');
    if (!w || w.length !== tblCols(tb)) { if (cg) cg.remove(); tb.style.tableLayout = ''; return; }
    if (!cg) { cg = document.createElement('colgroup'); tb.insertBefore(cg, tb.firstChild); }
    cg.innerHTML = w.map((x) => `<col style="width:${x}%">`).join('');
    tb.style.tableLayout = 'fixed';
  });
}
function measureCols(tb, n) {
  const W = tb.getBoundingClientRect().width;
  const row = Array.from(tb.rows).find((r) => r.cells.length === n);
  if (!row) return Array(n).fill(100 / n);
  return Array.from(row.cells).map((c) => c.getBoundingClientRect().width / W * 100);
}
function enableColResize(root, onDone) {
  if (root._colResize) return; root._colResize = true;
  let drag = null;
  const edge = (e) => {
    const c = e.target.closest && e.target.closest('table.t td, table.t th');
    if (!c || !root.contains(c)) return null;
    const tb = c.closest('table'), r = c.getBoundingClientRect();
    const side = r.right - e.clientX <= 5 ? 'r' : e.clientX - r.left <= 5 ? 'l' : null;
    if (!side) return null;
    let x = 0; for (const cc of c.parentNode.cells) { if (cc === c) break; x += cc.colSpan || 1; }
    const k = side === 'r' ? x + (c.colSpan || 1) - 1 : x - 1, n = tblCols(tb);
    return k >= 0 && k < n - 1 ? { tb, k, n } : null;
  };
  root.addEventListener('mousemove', (e) => { if (!drag) root.style.cursor = edge(e) ? 'col-resize' : ''; });
  root.addEventListener('mousedown', (e) => {
    const h = e.button === 0 && edge(e); if (!h) return;
    e.preventDefault();
    const key = tblKey(h.tb);
    let w = COLW[key];
    if (!w || w.length !== h.n) w = measureCols(h.tb, h.n);
    COLW[key] = w.slice(); applyColW(root);
    drag = { key, k: h.k, x0: e.clientX, w0: w.slice(), W: h.tb.getBoundingClientRect().width };
  });
  window.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const d = (e.clientX - drag.x0) / drag.W * 100, w = drag.w0.slice();
    if (w[drag.k] + d < 3 || w[drag.k + 1] - d < 3) return;
    w[drag.k] += d; w[drag.k + 1] -= d; COLW[drag.key] = w; applyColW(root);
  });
  window.addEventListener('mouseup', () => {
    if (!drag) return;
    COLW[drag.key] = COLW[drag.key].map((x) => Math.round(x * 10) / 10);
    drag = null; root.style.cursor = ''; onDone();
  });
  root.addEventListener('dblclick', (e) => { const h = edge(e); if (!h) return; delete COLW[tblKey(h.tb)]; onDone(); });
}
// ---------- 計算書排版：分頁、頁碼、目錄頁碼、表格對齊 ----------
// 將 calcBook() 的各段落依 A4 實際高度切成多張 (表格可跨頁並重複表頭)，封面、目錄不編頁碼，內文自 1 起編。
function renderBook(target, pagesHtml) {
  const box = document.createElement('div');
  box.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden';
  document.body.appendChild(box);
  const probe = document.createElement('div'); probe.style.height = '100mm'; box.appendChild(probe);
  const mm = probe.getBoundingClientRect().height / 100; probe.remove();
  const LIM = 263 * mm; // 297 − 上下邊距 2×14 − 頁碼列
  const CJK = /[㐀-鿿豈-﫿　-〿＀-￯]/;
  // 表格對齊 (依欄判斷)：說明/名稱欄置左；數值欄 (多數儲存格以數字開頭，或 OK/NG) 置中；表頭維持置中
  const NUM = /^[\s\-−+±~～<>≦≧]*([\d.,]|OK|NG|Ø?\d)/;
  const alignTable = (tb) => {
    const cols = {}, txtCol = {}, TXT = /斷面|構件|組成|說明|部位|桿件|名稱|支承|項目|備註/;
    const pos = Array.from(tb.rows).map((r) => { let x = 0; return Array.from(r.cells).map((c) => { const i = x; x += c.colSpan || 1; return i; }); });
    Array.from(tb.rows).forEach((r, ri) => Array.from(r.cells).forEach((c, ci) => {
      if (c.tagName === 'TH') { if (TXT.test(c.textContent)) txtCol[pos[ri][ci]] = 1; return; }
      const t = c.textContent.trim(); if (!t || t === '-') return;
      const k = pos[ri][ci]; cols[k] = cols[k] || [0, 0]; cols[k][1]++; if (NUM.test(t)) cols[k][0]++;
    }));
    Array.from(tb.rows).forEach((r, ri) => Array.from(r.cells).forEach((c, ci) => {
      if (c.tagName !== 'TD') return;
      const k = pos[ri][ci], s = cols[k];
      const num = s && !txtCol[k] && (k > 0 ? s[0] * 2 >= s[1] : s[0] === s[1]); // 第一欄除非全為編號，否則置左
      c.style.textAlign = num ? 'center' : 'left';
    }));
  };
  const sheets = [], start = []; let cur = null, rh = null;
  const H = () => cur.getBoundingClientRect().height;
  const base = () => (cur.firstElementChild && cur.firstElementChild.classList.contains('rh') ? 1 : 0);
  const newSheet = (cont) => {
    const s = document.createElement('div'); s.className = 'a4 pg';
    const b = document.createElement('div'); b.className = 'pgb'; s.appendChild(b); box.appendChild(s);
    sheets.push(s); cur = b;
    if (cont && rh) b.appendChild(rh.cloneNode(true));
  };
  // 換頁：標題不留在頁尾，連同下一個元素一起移到新頁
  const breakBefore = (el) => {
    if (el.parentNode) el.parentNode.removeChild(el);
    const prev = cur.lastElementChild;
    const carry = prev && /^H[1-4]$/.test(prev.tagName) && cur.children.length > base() + 1 ? prev : null;
    if (carry) cur.removeChild(carry);
    newSheet(true);
    if (carry) cur.appendChild(carry);
    cur.appendChild(el);
  };
  const splitTable = (tb) => {
    const rows = Array.from(tb.rows);
    let nh = rows.findIndex((r) => !Array.from(r.cells).every((c) => c.tagName === 'TH'));
    if (nh < 0) nh = 0;
    const hdr = rows.slice(0, nh);
    const cg = tb.querySelector(':scope > colgroup');
    const mk = () => { const t = tb.cloneNode(false), b = document.createElement('tbody'); if (cg) t.appendChild(cg.cloneNode(true)); t.appendChild(b); hdr.forEach((r) => b.appendChild(r.cloneNode(true))); return t; };
    let t = mk(); cur.appendChild(t); let n = 0;
    for (const r of rows.slice(nh)) {
      t.tBodies[0].appendChild(r);
      if (H() > LIM) {
        if (n > 0) { t.tBodies[0].removeChild(r); t = mk(); newSheet(true); cur.appendChild(t); t.tBodies[0].appendChild(r); n = 0; }
        else if (cur.children.length > base() + 1) breakBefore(t);
      }
      n++;
    }
  };
  const place = (node) => {
    if (node.nodeType === 3 && !node.textContent.trim()) return;
    cur.appendChild(node);
    if (node.nodeType !== 1 || H() <= LIM) return;
    if (node.tagName === 'TABLE' && node.rows.length > 1) { cur.removeChild(node); splitTable(node); return; }
    if (cur.children.length <= base() + 1) return; // 單一元素超過一頁，無法再分
    breakBefore(node);
  };
  pagesHtml.forEach((html) => {
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    // 表格文字：含中文者置左，英文、數字置中
    applyColW(tmp);
    tmp.querySelectorAll('table').forEach(alignTable);
    rh = tmp.querySelector(':scope > .rh');
    start.push(sheets.length);
    newSheet(false);
    Array.from(tmp.childNodes).forEach(place);
  });
  // 頁碼
  const n0 = start[2] != null ? start[2] : 0, total = sheets.length - n0;
  sheets.forEach((s, k) => {
    if (k < n0) return;
    const f = document.createElement('div'); f.className = 'pgf'; f.textContent = `第 ${k - n0 + 1} 頁，共 ${total} 頁`; s.appendChild(f);
  });
  // 目錄頁碼：依目錄項目序號 (一、/ <4-1> / (a)) 依序找對應標題所在頁
  const heads = [];
  sheets.forEach((s, k) => { if (k >= n0) s.querySelectorAll('h2,h3').forEach((h) => heads.push({ t: h.textContent.trim(), pg: k - n0 + 1 })); });
  let last = 0;
  sheets.forEach((s) => s.querySelectorAll('ol.toc li').forEach((li) => {
    const lab = li.querySelector('.tl').textContent.replace(/^[\s　]+/, '');
    let m, key = lab;
    if ((m = lab.match(/^(\S+?、)/))) key = m[1];
    else if ((m = lab.match(/^(\([\w-]+\))/))) key = m[1];
    else if ((m = lab.match(/^(\d+-\d+)/))) key = `<${m[1]}>`;
    let i = heads.findIndex((h, j) => j >= last && h.t.startsWith(key));
    if (i < 0) i = heads.findIndex((h, j) => j >= last && h.t.includes(key));
    if (i >= 0) last = i;
    li.querySelector('.pn').textContent = heads.length ? heads[last].pg : '';
  }));
  sheets.forEach((s) => target.appendChild(s));
  box.remove();
}
const tocHtml = (toc) => `<h1 class="tc">— 目　錄 —</h1><ol class="toc">${toc.map((t) => `<li><span class="tl">${t}</span><span class="dots"></span><span class="pn"></span></li>`).join('')}</ol>`;

// J 型螺桿預埋深度：完整計算式 (混凝土結構設計規範 附篇D D.6.2)
function jboltHtml(p, bk) {
  const a = p.anchor, h = bk.hef, s = bk.s, n = bk.n, F = bk.forces || [];
  const single = a.demandMode === 'single', Fmax = F.length ? Math.max(...F) : 0;
  const psiEc0 = 1 / (1 + 2 * bk.e / (3 * h));
  let o = `<p>根據 混凝土結構設計規範 附篇D 錨栓應用於混凝土結構 D.6.2，群組錨栓之標稱混凝土拉破強度：Ncbg = (ANc / ANco) · ψec,N · ψed,N · ψc,N · Nb</p>`;
  o += `<div class="eq"><b>1. 設計參數</b><br>f'c = ${a.fc} kg/cm²；有效埋入深度 hef = ${h} cm；錨栓數 n = ${n} 支；間距 s = ${s} cm；最小邊距 Ca,min = ${a.caMin} cm<br>kc = ${a.kc} (預埋式錨栓)；ψc,N = ${a.psiC}；強度折減因數 ø = ${a.phi}；載重因數 = ${a.loadFactor}</div>`;
  o += `<div class="eq"><b>2. 單一錨栓破壞錐投影面積 ANco (D.6.2.1)</b><br>ANco = 9 · hef² = 9 × ${h}² = <b>${n2(bk.ANco, 0)} cm²</b></div>`;
  o += `<div class="eq"><b>3. 群組錨栓破壞錐投影面積 ANc</b><br>` + (n > 1
    ? `ANc = (3hef + (n − 1) · s) × 3hef = (3 × ${h} + (${n} − 1) × ${s}) × (3 × ${h})<br>= ${n2(3 * h + (n - 1) * s, 1)} × ${n2(3 * h, 1)} = <b>${n2(bk.ANc, 0)} cm²</b>`
    : `ANc = 3hef × 3hef = (3 × ${h}) × (3 × ${h}) = <b>${n2(bk.ANc, 0)} cm²</b>`) + `</div>`;
  o += `<div class="eq"><b>4. 邊距修正因數 ψed,N (D.6.2.5)</b><br>` + (a.caMin >= 1.5 * h
    ? `Ca,min = ${a.caMin} cm ≧ 1.5hef = 1.5 × ${h} = ${n2(1.5 * h, 1)} cm ⇒ ψed,N = <b>1.000</b>`
    : `Ca,min = ${a.caMin} cm &lt; 1.5hef = 1.5 × ${h} = ${n2(1.5 * h, 1)} cm<br>ψed,N = 0.7 + 0.3 × Ca,min / (1.5hef) = 0.7 + 0.3 × ${a.caMin} / ${n2(1.5 * h, 1)} = <b>${n2(bk.psiEd, 3)}</b>`) + `</div>`;
  o += `<div class="eq"><b>5. 偏心修正因數 ψec,N (D.6.2.4)</b><br>各錨栓拉力 N₁～N${n > 1 ? 'ₙ' : '₁'} = ${F.map((x) => n2(x, 1)).join('、')} kg；ΣN = ${n2(bk.sum, 1)} kg<br>` + (n > 1
    ? `拉力合力位置 (以第 1 支錨栓為原點) x̄ = ΣNi·xi / ΣNi = (${F.map((x, i) => `${n2(x, 1)}×${n2(i * s, 1)}`).join(' + ')}) / ${n2(bk.sum, 1)} = ${n2(bk.xr, 2)} cm<br>群組形心 xc = (n − 1) · s / 2 = (${n} − 1) × ${s} / 2 = ${n2(bk.xc, 2)} cm<br>偏心距 e'N = |x̄ − xc| = |${n2(bk.xr, 2)} − ${n2(bk.xc, 2)}| = ${n2(bk.e, 2)} cm<br>`
    : `單支錨栓，偏心距 e'N = 0 cm<br>`)
    + `ψec,N = 1 / (1 + 2e'N / (3hef)) = 1 / (1 + 2 × ${n2(bk.e, 2)} / (3 × ${h})) = ${n2(psiEc0, 3)}${psiEc0 > 1 ? ' &gt; 1.0，取 1.0' : ' ≦ 1.0'} ⇒ ψec,N = <b>${n2(bk.psiEc, 3)}</b></div>`;
  o += `<div class="eq"><b>6. 開裂修正因數 ψc,N (D.6.2.6)</b><br>預埋式錨栓${a.psiC === 1.25 ? "，使用載重下混凝土不開裂" : ""} ⇒ ψc,N = <b>${a.psiC}</b></div>`;
  o += `<div class="eq"><b>7. 單一錨栓基本混凝土拉破強度 Nb (D.6.2.2)</b><br>Nb = kc · √f'c · hef^1.5 = ${a.kc} × √${a.fc} × ${h}^1.5 = ${a.kc} × ${n2(Math.sqrt(a.fc), 3)} × ${n2(h ** 1.5, 2)} = <b>${n2(bk.Nb, 1)} kg</b></div>`;
  o += `<div class="eq"><b>8. 群組錨栓標稱混凝土拉破強度 Ncbg</b><br>Ncbg = (ANc / ANco) · ψec,N · ψed,N · ψc,N · Nb<br>= (${n2(bk.ANc, 0)} / ${n2(bk.ANco, 0)}) × ${n2(bk.psiEc, 3)} × ${n2(bk.psiEd, 3)} × ${a.psiC} × ${n2(bk.Nb, 1)}<br>= ${n2(bk.ANc / bk.ANco, 3)} × ${n2(bk.psiEc, 3)} × ${n2(bk.psiEd, 3)} × ${a.psiC} × ${n2(bk.Nb, 1)} = <b>${n2(bk.Ncbg, 1)} kg</b></div>`;
  o += `<div class="eq"><b>9. 設計強度</b><br>øNcbg = ø × Ncbg = ${a.phi} × ${n2(bk.Ncbg, 1)} = <b>${n2(bk.phiN, 1)} kg</b></div>`;
  o += `<div class="eq"><b>10. 設計拉力及檢核</b><br>Nu = ${a.loadFactor} × ${single ? '單支最大拉力 max(Ni)' : '群組總拉力 ΣNi'} = ${a.loadFactor} × ${n2(single ? Fmax : bk.sum, 1)} = <b>${n2(bk.demand, 1)} kg</b><br>∵ øNcbg = ${n2(bk.phiN, 1)} kg ${bk.ok ? '≧' : '&lt;'} Nu = ${n2(bk.demand, 1)} kg　(比值 ${n2(bk.demand / bk.phiN, 3)})<br>∴ 埋入深度 hef = ${h} cm ${OK(bk.ok)}</div>`;
  return o;
}

// ---------- 計算書 ----------
function calcBook(d) {
  const p = d.p, pr = d.pr, P = p.project, tbr = d.tbr, fa = d.fa, pb = d.pb, bk = d.bk;
  const pages = [];
  const head = (t) => `<div class="rh"><span>DESIGN CALCULATION SHEET</span><span>${esc(P.name || '')}</span></div><h2>${t}</h2>`;
  const W = p.wall.panelWidth * 10, Hs = (p.wall.pourHeight / 100).toFixed(2);
  // 封面
  pages.push(`<div class="cover"><div class="c1">${esc(P.name || '工程名稱')}</div><div class="c2">${esc(P.subName || '')}</div><div class="c3">系 統 模 板 結 構 計 算 書</div><div class="c4">- 單 面 牆 模 -</div><div class="c5">H${Hs}m × W${(W / 1000).toFixed(2)}m</div><div class="c6">${esc(P.client || '')}</div><div class="c7">${esc(P.date)}</div></div>`);
  // 目錄
  const toc = ['一、設計參考', '二、設計範圍', '三、材料性質及容許應力表', `四、${Hs}m高單面牆模計算`, '　　側壓力計算', '　　4-1 檢核六分板', '　　4-2 檢核上頂梁 (Top Beam)', '　　4-3 檢核三角背撐架 (2D構架分析)', '　　　(a) 分析模型及載重', '　　　(b) 支承反力', '　　　(c) 桿件內力及應力比', '　　　(d) 變形', '　　　(e) 萬向牛角調整座容許荷載', '　　　(f) 檢核壓梁', '　　　(g) 預埋螺桿之容許荷載', '五、檢核螺桿預埋深度(J 型螺桿)', '六、總變形量 (參考)', '七、檢核結果總表', '八、移模安全評估', '　　8-1 單面牆重量', '　　8-2 重心位置評估', '　　8-3 移模機具：堆高機之建議', '　　8-4 傾倒分析', '　　8-5 配重塊安全計算'];
  pages.push(tocHtml(toc));
  // 一、二、三
  const S = SECTIONS;
  pages.push(head('一、設計參考') + `<ol class="ref">${refList(p)}</ol>
  <p>設計載重：</p><table class="t"><tr><td>混凝土單位重</td><td>${p.load.gamma} t/m³</td></tr>${pr.type === 'RC' ? `<tr><td>混凝土澆置速度 (R)</td><td>${pr.R} m/hr</td></tr><tr><td>澆置溫度 (T)</td><td>${pr.T} °C (${pr.TF} °F)</td></tr><tr><td>Cw / Cc</td><td>${pr.Cw} / ${pr.Cc}</td></tr>` : `<tr><td>側壓計算高度</td><td>${n2(pr.head)} m</td></tr>`}<tr><td>施工平台活載重</td><td>${p.load.persons}人 × (${p.load.personW}+${p.load.toolW}) kg</td></tr></table>`
    + `<h2>二、設計範圍</h2><p>本計算資料內容針對單面牆模結構設計，牆模為 ${(W / 1000).toFixed(2)}m × ${Hs}m 高，混凝土單位重取 ${p.load.gamma * 1000} kg/m³，以${pr.type === 'RC' ? '一般混凝土 (Reinforced Concrete，簡稱RC)' : '自充填混凝土 (Self-compacting Concrete，簡稱SCC)'}澆置，依規範 ACI347R-14 計算側壓力，其計算範圍包含六分板、Top Beam、三角背撐架、萬向牛角調整座、壓梁、預埋螺桿及 J 型螺桿預埋深度。</p>`
    + `<h2>三、材料性質及容許應力表</h2><table class="t"><tr><th>構件</th><th>斷面</th><th>A (cm²)</th><th>I (cm⁴)</th><th>Z (cm³)</th><th>E (kg/cm²)</th><th>Fb (kg/cm²)</th><th>Fv (kg/cm²)</th></tr>
    <tr><td>六分板</td><td>t=${p.ply.t * 10}mm (寬100cm)</td><td>${n2(100 * p.ply.t, 1)}</td><td>${n2(100 * p.ply.t ** 3 / 12, 1)}</td><td>${n2(100 * p.ply.t ** 2 / 6, 1)}</td><td>${p.ply.E}</td><td>${p.ply.Fb}</td><td>${p.ply.Fv}</td></tr>
    <tr><td>上頂梁 (Top Beam) (SGH490)</td><td>135×50×t2.3</td><td>${p.tb.A}</td><td>${p.tb.I}</td><td>${p.tb.Z}</td><td>${p.tb.E}</td><td>${p.tb.Fb}</td><td>${p.tb.Fv}</td></tr>
    ${['DC150', 'DC125', 'REC125', 'SQ60'].map((k) => `<tr><td>三角背撐架</td><td>${S[k].name}</td><td>${S[k].A}</td><td>${S[k].I}</td><td>${S[k].Z}</td><td>${S[k].E}</td><td>${n2(0.66 * S[k].Fy, 0)} (0.66Fy)</td><td>${n2(0.4 * S[k].Fy, 0)} (0.4Fy)</td></tr>`).join('')}
    <tr><td>壓梁</td><td>${(d.pbSec || PB_SECTIONS[0]).name}</td><td>${p.pbeam.A}</td><td>${p.pbeam.I}</td><td>${p.pbeam.Z}</td><td>${p.pbeam.E}</td><td>${p.pbeam.Fb}</td><td>${p.pbeam.Fv}</td></tr></table>
    <p>Top Beam 容許彎矩 Ma=${p.tb.Ma} kN·m、容許剪力 Va=${p.tb.Va} kN；預埋螺桿 Ø26 (SCM440) 試驗破壞荷重 ${n2(p.anchor.breaking / 1000, 3)} t，安全係數 ${p.anchor.sf}；萬向牛角調整座容許荷載 ${n2(p.jack.allow, 0)} kg。</p>`);
  // 側壓力
  let prHtml = head(`四、${Hs}m高單面牆模計算`);
  if (pr.type === 'RC') {
    const Tk = n2(pr.T + 17.8, 1);
    const cond = pr.case === 'A' ? `澆置速度 R=${pr.R} m/hr &lt; 2.1 m/hr 且澆置高度 ${n2(pr.Hpour)} m ≤ 4.2 m`
      : pr.case === 'B' ? (pr.R < 2.1 ? `澆置速度 R=${pr.R} m/hr &lt; 2.1 m/hr，但澆置高度 ${n2(pr.Hpour)} m &gt; 4.2 m` : `澆置速度 2.1 ≤ R=${pr.R} ≤ 4.5 m/hr`)
      : `澆置速度 R=${pr.R} m/hr &gt; 4.5 m/hr`;
    prHtml += `<p>RC側壓力計算採<b>ACI347R-14</b>規範 (§4.2.2.1)，假設混凝土澆注速度(R) <b>${pr.R} M/hr</b>，澆注溫度(T) <b>${pr.T}°C</b> (${pr.TF}°F)，C<sub>W</sub>=${pr.Cw}，C<sub>C</sub>=${pr.Cc}；${cond}，則側壓力P為：</p>`;
    if (pr.case === 'A') prHtml += `<div class="eq">P = C<sub>W</sub>·C<sub>C</sub>【 7.2 + 785R ÷ (T + 17.8) 】 (kPa)<br>= ${pr.Cw} × ${pr.Cc} × 【 7.2 + 785 × ${pr.R} / ${Tk} 】<br>= ${pr.Cw} × ${pr.Cc} × 【 7.2 + ${n2(785 * pr.R / (pr.T + 17.8))} 】 = <b>${n2(pr.PkN0)} kN/m²</b> (= ${n2(pr.PkN0 / G * 1000, 0)} kg/m²)</div>`;
    else if (pr.case === 'B') prHtml += `<div class="eq">P = C<sub>W</sub>·C<sub>C</sub>【 7.2 + 1156 ÷ (T + 17.8) + 244R ÷ (T + 17.8) 】 (kPa)<br>= ${pr.Cw} × ${pr.Cc} × 【 7.2 + 1156 / ${Tk} + ${n2(244 * pr.R, 1)} / ${Tk} 】<br>= ${pr.Cw} × ${pr.Cc} × 【 7.2 + ${n2(1156 / (pr.T + 17.8))} + ${n2(244 * pr.R / (pr.T + 17.8))} 】 = <b>${n2(pr.PkN0)} kN/m²</b> (= ${n2(pr.PkN0 / G * 1000, 0)} kg/m²)</div>`;
    else prHtml += `<div class="eq">R &gt; 4.5 m/hr，依規範以液壓計：P = ρgh = ${p.load.gamma} t/m³ × ${n2(pr.Hpour)} m = <b>${n2(pr.PkN0)} kN/m²</b></div>`;
    if (pr.case !== 'C') prHtml += `<div class="eq">Pmin = 30C<sub>W</sub> = ${n2(pr.Pmin)} kN/m²；Pmax = ρgh = ${p.load.gamma} t/m³ × ${n2(pr.Hpour)} m = ${n2(pr.Pmax)} kN/m²<br>P 不得小於 30C<sub>W</sub> 且不大於 ρgh ⇒ 採用 P = <b>${n2(pr.PkN)} kN/m² = ${n2(pr.Pt)} t/m²</b> (${pr.govern}) ${OK(true)}</div>`;
    prHtml += `<div class="eq">最大側向壓力之高度 = ${n2(pr.Pt)} t/m² ÷ ${p.load.gamma} t/m³ = <b>${n2(pr.hmax)} m</b></div>`;
  } else {
    prHtml += `<p>SCC側壓力計算採<b>ACI347R-14</b>規範 (以液壓計)，側壓力P為：</p><div class="eq">P = B × H = ${p.load.gamma} t/m³ × ${n2(pr.head)} m = <b>${n2(pr.Pt)} t/m² = ${n2(pr.PkN)} kN/m²</b><br>最大側向壓力之高度 = ${n2(pr.hmax)} m</div>`;
  }
  prHtml += `<p>側向壓力分佈示意如下：</p>${pressureFigure(d)}`;
  pages.push(prHtml);
  // 4-1 六分板
  const gp = tbr.govPly;
  pages.push(head('&lt;4-1&gt; 檢核六分板') + `<table class="t"><tr><td>剖面模數 Z = bh²/6 = 100 × ${p.ply.t}² / 6</td><td>${n2(gp.Z)} cm³</td></tr><tr><td>慣性矩 I = bh³/12 = 100 × ${p.ply.t}³ / 12</td><td>${n2(gp.I)} cm⁴</td></tr><tr><td>斷面積 A = b × h</td><td>${n2(gp.A)} cm²</td></tr><tr><td>E / Fb / Fv</td><td>${p.ply.E} / ${p.ply.Fb} / ${p.ply.Fv} kg/cm²</td></tr></table>
  <p>控制跨：Top Beam 間距 L = ${n2(gp.s, 1)} cm，側壓 w = ${n2(gp.p * 10)} t/m² × 1 m = ${n2(gp.w)} kg/cm</p>
  <div class="eq">彎矩 M = wL²/8 = ${n2(gp.w)} × ${n2(gp.L, 1)}² / 8 = ${n2(gp.M)} kg-cm<br>彎曲應力 fb = M/Z = ${n2(gp.M)} / ${n2(gp.Z)} = <b>${n2(gp.fb)}</b> kg/cm² &lt; ${p.ply.Fb} kg/cm² ${OK(gp.okB)}</div>
  <div class="eq">剪應力 fv = 0.5W/A = 0.5 × ${n2(gp.W)} / ${n2(gp.A)} = <b>${n2(gp.fv)}</b> kg/cm² &lt; ${p.ply.Fv} kg/cm² ${OK(gp.okV)}</div>
  <div class="eq">撓度 δ = wL⁴/128EI = ${n2(gp.w)} × ${n2(gp.L, 1)}⁴ / (128 × ${p.ply.E} × ${n2(gp.I)}) = <b>${n2(gp.d, 4)}</b> cm &lt; ${p.ply.defLimit} cm ${OK(gp.okD)}</div>
  <p>各跨檢核結果：</p><table class="t sm"><tr><th>跨</th><th>高程 (cm)</th><th>間距 (cm)</th><th>側壓 (t/m²)</th><th>fb</th><th>fv</th><th>δ (cm)</th><th>結果</th></tr>${tbr.plies.map((x, k) => `<tr><td>${k + 1}</td><td>${n2(x.y1, 1)}~${n2(x.y2, 1)}</td><td>${n2(x.s, 1)}</td><td>${n2(x.p * 10)}</td><td>${n2(x.fb)}</td><td>${n2(x.fv)}</td><td>${n2(x.d, 4)}</td><td>${OK(x.ok)}</td></tr>`).join('')}</table>`);
  // 4-2 Top Beam
  const gt = tbr.govTb;
  pages.push(head('&lt;4-2&gt; 檢核上頂梁 (Top Beam) H135mm×W50mm×t2.3mm') + `<p>Top Beam 長 ${tbr.len / 100} m，支承於三角背撐架 (位置 ${d.frames.map((x) => n2(x, 1)).join('、')} cm)。<br>控制 Top Beam 高程 ${n2(gt.y, 1)} cm，受壓寬度 ${n2(gt.trib, 1)} cm，側壓 ${n2(gt.p * 10)} t/m²。</p>
  <div class="eq">線載重 w = ${n2(gt.p * 10)} t/m² × ${n2(gt.trib / 100, 3)} m = ${n2(gt.w)} kg/cm = ${n2(gt.w * G / 10, 2)} kN/m</div>
  ${beamFigure(gt.res, gt.res.sup, { M: (m) => m * G / 1e5, V: (v) => v * G / 1000, d: (u) => u * 10 }, ['Moment (kN-m)', 'Shear (kN)', 'Deflection (mm)', 'kN·m', 'kN', 'mm'])}
  <div class="eq">Mmax = ${n2(gt.MkN, 3)} kN-m ≦ ${p.tb.Ma} kN-m；fb = M/Z = ${n2(gt.fb)} kg/cm² ≦ ${p.tb.Fb} kg/cm² ${OK(gt.okM)}</div>
  <div class="eq">Vmax = ${n2(gt.VkN, 3)} kN ≦ ${p.tb.Va} kN；fv = V/Aw = ${n2(gt.fv)} kg/cm² ≦ ${p.tb.Fv} kg/cm² ${OK(gt.okV)}</div>
  <div class="eq">δmax = ${n2(gt.d, 4)} cm ≦ L/${p.tb.defRatio} = ${n2(gt.Lspan, 1)}/${p.tb.defRatio} = ${n2(gt.dAllow, 4)} cm ${OK(gt.okD)}</div>
  <p>六分板接縫 (自模板底起算，cm)：${tbr.joints.map((y) => n2(y, 1)).join('、') || '無'}，接縫處均須壓 Top Beam ${OK(!tbr.missingJoints.length)}${tbr.missingJoints.length ? ` (缺 ${tbr.missingJoints.map((y) => n2(y, 1)).join('、')})` : ''}。</p>
  <p>Top Beam 配置 (自模板底起算，cm)：${d.tbs.map((y) => n2(y, 1)).join('、')}，共 ${d.tbs.length} 支；全部 Top Beam 檢核 ${OK(tbr.beams.every((b) => b.ok))}</p>`);
  // 4-3 背架
  const c = COMBOS[d.comboKey];
  pages.push(head('&lt;4-3&gt; 檢核三角背撐架') + `<p>三角背撐架組合：<b>${c.label}</b>，底寬 ${c.base} cm。<br>背架受壓寬度取 Top Beam 連續梁最大支承反力換算 = <b>${n2(d.trib, 1)} cm</b>。</p>
  <div class="eq">最大承載側壓力：${n2(pr.PkN)} kN/m² × ${n2(d.trib / 100, 3)} m = ${n2(pr.PkN * d.trib / 100)} kN/m = ${n2(pr.Pt * 0.1 * d.trib)} kg/cm</div>
  <div class="eq">施工平台活載：${p.load.persons}人 × (${p.load.personW}+${p.load.toolW}) kg ÷ (${p.load.platformWidth / 100} × ${p.wall.panelWidth / 100}) m² = ${n2(d.wLiveArea * 10, 3)} t/m²；× ${n2(d.trib / 100, 3)} m = ${n2(d.wLive)} kg/cm</div>
  <h3>(a) 分析模型及載重 (載重組合 COMB1 = 側壓 + 活載)</h3><div class="two">${frameFigure(d, 'model')}${frameFigure(d, 'deformed')}</div>
  <p class="sm">分析模型同 SAP2000：桿件為剛接並計入剪力變形；底部角撐鋼板以平面應力三角形板 (t=20mm) 模擬；前柱底為鉸支承，後端為滾支承。</p>`);
  const rows = fa.groups.filter((g) => g.role !== 'post' && g.role !== 'plate').map((g) => `<tr><td>${g.id}</td><td>${esc(g.name)}</td><td>${SECTIONS[g.sec].sap}</td><td>${n2(g.L, 1)}</td><td>${n2(g.KLr, 1)}</td><td>${n2(g.N / 1000, 3)}</td><td>${n2(g.M / 1e5, 3)}</td><td>${n2(g.V / 1000, 3)}</td><td>${n2(g.Fa, 0)}</td><td>${n2(g.Fb, 0)}</td><td>${n2(g.ratio, 3)}</td><td>${OK(g.ratio <= p.frame.limitRatio)}</td></tr>`).join('');
  pages.push(head('(b)~(d) 背架分析結果') + `<h3>(b) Joint Reaction (支承反力)</h3><table class="t"><tr><th>支承</th><th>水平力 (kg)</th><th>垂直力 (kg)</th><th>合力 (kg)</th></tr><tr><td>前支承 (預埋件+萬向牛角調整座 (前))</td><td>${n2(Math.abs(d.Rh), 1)}</td><td>${n2(d.Rv, 1)} ${d.Rv > 0 ? '(上拔)' : '(下壓)'}</td><td>${n2(d.Rres, 1)}</td></tr><tr><td>後支承 (萬向牛角調整座 (後))</td><td>0</td><td>${n2(d.RrearV, 1)}</td><td>${n2(Math.abs(d.RrearV), 1)}</td></tr></table>
  <div class="two">${frameFigure(d, 'axial')}${frameFigure(d, 'moment')}</div>
  <h3>(c) Steel P-M Interaction Ratios (AISC-ASD89)</h3><table class="t sm"><tr><th>No</th><th>構件</th><th>斷面</th><th>L (cm)</th><th>KL/r</th><th>N (t)</th><th>M (t·m)</th><th>V (t)</th><th>Fa</th><th>Fb</th><th>應力比</th><th>結果</th></tr>${rows}</table>
  <p>支撐架各構件之最大應力比為 <b>${n2(d.maxFrameRatio, 4)}</b> (&lt; ${p.frame.limitRatio}) ${OK(d.maxFrameRatio <= p.frame.limitRatio)}；應力比 = fa/Fa + fb/Fb (壓力構件 fa/Fa&gt;0.15 時，fb 乘以放大係數 1/(1-fa/F'e))。</p>
  <h3>(d) Deformed Shape</h3><p>三角背撐架最大變位為 <b>${n2(fa.dmax, 4)} cm</b>。</p>`);
  // (e)(f)(g)
  const allowA = d.allowA, k = d.pb.k;
  pages.push(head('(e) 萬向牛角調整座容許荷載 / (f) 檢核壓梁') + `<h3>(e) 萬向牛角調整座容許荷載 (Ø60.2mm × L450mm)</h3><div class="eq">P = Fy × A = 2500 × 28.46 = 71,150 kg；設安全係數 2 ⇒ 容許荷載 = ${n2(p.jack.allow, 0)} kg<br>單支調整座最大荷載 = ${n2(d.jackLoad, 1)} kg &lt; ${n2(p.jack.allow, 0)} kg ${OK(d.jackLoad <= p.jack.allow)}</div>
  <h3>(f) 檢核壓梁 (${(d.pbSec || PB_SECTIONS[0]).name}，L=${pb.len / 100} m)</h3>
  <div class="eq">每支背架作用於壓梁之合力 R = √(${n2(Math.abs(d.Rh), 1)}² + ${n2(d.Rv, 1)}²) = ${n2(d.Rres, 1)} kg，分佈於 ${p.pbeam.bearing} cm 寬：w = ${n2(d.Rres / p.pbeam.bearing, 1)} kg/cm</div>
  <div class="eq">螺桿彈簧係數：K = AE/L = (π×${p.anchor.dia}²/4) × ${p.anchor.Erod} / ${p.anchor.rodLen} = ${n2(k, 0)} kg/cm (${n2(k * G / 1000 / 10, 2)} kN/mm)；每支背架 ${pb.nA} 組，間距 ${p.anchor.spacing} cm</div>
  ${beamFigure(pb.res, pb.sup, { M: (m) => m * G / 1e5, V: (v) => v * G / 1000, d: (u) => u * 10 }, ['Moment (kN-m)', 'Shear (kN)', 'Deflection (mm)', 'kN·m', 'kN', 'mm'])}
  <div class="eq">Mmax = ${n2(pb.res.Mmax * G / 1e5, 3)} kN-m；fb = M/Z = ${n2(pb.fb)} kg/cm² ≦ ${p.pbeam.Fb} kg/cm² ${OK(pb.okB)}<br>Vmax = ${n2(pb.res.Vmax * G / 1000, 3)} kN；fv = V/A = ${n2(pb.fv)} kg/cm² ≦ ${p.pbeam.Fv} kg/cm² ${OK(pb.okV)}<br>δmax = ${n2(pb.res.dmax, 4)} cm ≦ ${n2(pb.dAllow, 4)} cm ${OK(pb.okD)}</div>
  <p>預埋螺桿反力 (kN)：${pb.res.sup.map((s) => n2(kN(s.R), 3)).join('、')}</p>`);
  pages.push(head('(g) 預埋螺桿之容許荷載 / 五、J 型螺桿預埋深度') + `<h3>(g) 預埋螺桿 Ø26 之容許荷載</h3><div class="eq">根據分析結果，最大荷載為 ${n2(kN(pb.Tmax), 3)} kN = ${n2(pb.Tmax, 0)} kg<br>依據 Ø26 螺桿試驗報告：破壞荷重 ${n2(p.anchor.breaking / 1000, 3)} t，安全係數 ${p.anchor.sf} ⇒ 容許荷載 = ${n2(allowA, 0)} kg<br>∴ ${n2(pb.Tmax, 0)} kg &lt; ${n2(allowA, 0)} kg ${OK(pb.Tmax <= allowA)}</div>
  <h3>五、檢核高拉力鋼棒預埋深度 (J 型螺桿)</h3>${jboltHtml(p, bk)}`);
  // 總變形 + 總表
  const sum = d.checks.map((c2) => `<tr><td>${c2.name}</td><td>${OK(c2.ok)}</td></tr>`).join('');
  pages.push(head('六、總變形量 (參考) / 七、檢核結果總表') + `<div class="eq">δALL = δ六分板 + δTop Beam + δ背架 = ${n2(d.dPly, 4)} + ${n2(d.dTb, 4)} + ${n2(d.fa.dmax, 4)} = <b>${n2(d.dTot, 4)} cm</b>　(參考值；限值 ${p.frame.defLimit} cm ${d.dTot <= p.frame.defLimit ? '符合' : '超過，請注意'})</div>
  <table class="t"><tr><th>檢核項目</th><th>結果</th></tr>${sum}</table>
  <p>配置摘要：模板寬 ${W} mm、澆置高 ${p.wall.pourHeight * 10} mm、${c.label}、背架 ${d.frames.length} 支/片 (位置 ${d.frames.map((x) => n2(x * 10, 0)).join('、')} mm)、Top Beam ${d.tbs.length} 支/片、預埋件 ${pb.nA} 組/背架、壓梁 L=${pb.len / 100} m。</p>
  ${d.warnings.length ? `<p class="warn">${d.warnings.map(esc).join('<br>')}</p>` : ''}`);
  if (typeof moveAnalysis === 'function') pages.push(...movePages(d, d.mv || moveAnalysis(d, typeof state !== 'undefined' ? state.items : ITEMS), false));
  return pages;
}

// ---------- 數量表 ----------
function qtyTable(d, q, editable) {
  const P = d.p.project;
  const rows = q.rows.map((r, i) => `<tr${(r.basis === 'pbeam240' || r.basis === 'pbeamX') ? ' class="hl" title="預設壓梁 2.2m 不足，已加長或加大斷面"' : ''}><td>${i + 1}</td><td>${esc(r.code)}</td>${(() => { const c = editable && typeof catalogMismatch === 'function' ? catalogMismatch(r) : null, o = editable && typeof catalogOld === 'function' ? catalogOld(r) : ''; const on = o ? `<div class="oldnote">舊名：${esc(o)}</div>` : ''; return c ? `<td class="l catng" title="與型錄 p.${c.page}「${esc(c.name)}」名稱不同，請確認${c.note ? '：' + esc(c.note) : ''}">${esc(r.name)}<div class="catnote">型錄：${esc(c.name)} (p.${c.page})${c.note ? '｜' + esc(c.note) : ''}</div>${on}</td>` : `<td class="l">${esc(r.name)}${on}</td>`; })()}<td class="l">${esc(r.spec)}</td><td>${r.perPanel > 0 ? n2(r.perPanel, r.perPanel % 1 ? 1 : 0) : '—'}</td><td>${editable ? `<input class="qo" data-id="${r.id}" value="${r.qty}">` : n2(r.qty, r.qty % 1 ? 1 : 0)}</td><td>${n2(r.w)}</td><td>${n2(r.total)}</td></tr>`).join('');
  return `<div class="qhead"><div class="logo"><b>實固股份有限公司</b><br>臺中市西屯區台灣大道四段1836號<br>TEL:04-23598338 FAX:04-23598480</div><div class="qd">日期：${esc(P.date)}</div></div>
  <table class="qi"><tr><td>客戶名稱：${esc(P.client || '')}</td><td>業務：${esc(P.sales || '')}</td></tr><tr><td>工程名稱：${esc(P.name || '')}<br>單面牆數量 (${q.nP}片，H=${d.p.wall.pourHeight / 100}m，${d.p.wall.concrete} W=${d.p.wall.panelWidth * 10})</td><td>製表：${esc(P.drafter || '')}</td></tr></table>
  <h3 class="tc">三 角 背 撐 架 單 面 牆 模 － 重 量 計 算</h3>
  <table class="t qt"><tr><th>No</th><th>編號</th><th>品　名</th><th>規　格</th><th>每片數量</th><th>總數量<br>(×${q.nP}片)</th><th>單重</th><th>總重</th></tr>${rows}<tr><td colspan="5" class="tc">合計</td><td colspan="3" class="tc"><b>${n2(q.sum, 0)} kg</b></td></tr></table><p>∴總數量 = 每片數量 × ${q.nP} 片 (轉角、端部配件依實際個數計，不按片數)。<br>∴本數量表不含自攻螺絲等。</p>`;
}

if (typeof module !== 'undefined') module.exports = { calcBook, qtyTable };
