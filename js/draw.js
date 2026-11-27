/* 配置圖繪製 (SVG，A3 橫式圖紙，單位 mm) */
'use strict';

const SC_LIST = [5, 10, 15, 20, 25, 30, 40, 45, 50, 60, 75, 100, 120, 150, 200, 250, 300, 400, 500, 600, 750, 1000];
function fitScale(w, h, bw, bh) { for (const s of SC_LIST) if (w / s <= bw && h / s <= bh) return s; return SC_LIST[SC_LIST.length - 1]; }
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const f0 = (v) => Math.round(v);

/** 繪圖畫布：將實際尺寸 (mm, y 向上) 映射到圖紙 (mm, y 向下) */
class View {
  constructor(ox, oy, scale) { this.ox = ox; this.oy = oy; this.s = scale; this.o = []; }
  X(x) { return +(this.ox + x / this.s).toFixed(3); }
  Y(y) { return +(this.oy - y / this.s).toFixed(3); }
  line(x1, y1, x2, y2, cls, extra) { this.o.push(`<line x1="${this.X(x1)}" y1="${this.Y(y1)}" x2="${this.X(x2)}" y2="${this.Y(y2)}" class="${cls || 'l'}" ${extra || ''}/>`); }
  rect(x, y, w, h, cls, extra) { const X1 = this.X(Math.min(x, x + w)), Y1 = this.Y(Math.max(y, y + h)); this.o.push(`<rect x="${X1}" y="${Y1}" width="${(Math.abs(w) / this.s).toFixed(3)}" height="${(Math.abs(h) / this.s).toFixed(3)}" class="${cls || 'l'}" ${extra || ''}/>`); }
  poly(pts, cls, extra) { this.o.push(`<polygon points="${pts.map((p) => `${this.X(p[0])},${this.Y(p[1])}`).join(' ')}" class="${cls || 'l'}" ${extra || ''}/>`); }
  pline(pts, cls, extra) { this.o.push(`<polyline points="${pts.map((p) => `${this.X(p[0])},${this.Y(p[1])}`).join(' ')}" class="${cls || 'l'}" ${extra || ''}/>`); }
  circle(x, y, rmm, cls) { this.o.push(`<circle cx="${this.X(x)}" cy="${this.Y(y)}" r="${rmm}" class="${cls || 'l'}"/>`); }
  text(x, y, t, size, anchor, extra) { this.o.push(`<text x="${this.X(x)}" y="${this.Y(y)}" font-size="${size || 2.2}" text-anchor="${anchor || 'start'}" ${extra || ''}>${esc(t)}</text>`); }
  /** 粗線構件 (寬度=實際深度) */
  member(x1, y1, x2, y2, depth, cls, extra) {
    const L = Math.hypot(x2 - x1, y2 - y1); if (L < 1e-6) return;
    const nx = -(y2 - y1) / L * depth / 2, ny = (x2 - x1) / L * depth / 2;
    this.poly([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]], cls || 'mb', extra);
  }
  /** 尺寸線：水平 (dir='h') 或垂直 (dir='v')；off=偏移 (圖紙 mm) */
  dim(x1, y1, x2, y2, dir, off, label, size) {
    size = size || 2;
    if (dir === 'h') {
      const yy = this.Y(y1) + off;
      const a = this.X(x1), b = this.X(x2);
      this.o.push(`<line x1="${a}" y1="${this.Y(y1)}" x2="${a}" y2="${yy + (off > 0 ? 1 : -1)}" class="dm"/><line x1="${b}" y1="${this.Y(y2)}" x2="${b}" y2="${yy + (off > 0 ? 1 : -1)}" class="dm"/>`);
      this.o.push(`<line x1="${a}" y1="${yy}" x2="${b}" y2="${yy}" class="dm"/>${tick(a, yy)}${tick(b, yy)}`);
      if (label !== '') this.o.push(`<text x="${(a + b) / 2}" y="${yy - 0.6}" font-size="${size}" text-anchor="middle">${esc(label == null ? f0(Math.abs(x2 - x1)) : label)}</text>`);
    } else {
      const xx = this.X(x1) + off;
      const a = this.Y(y1), b = this.Y(y2);
      this.o.push(`<line x1="${this.X(x1)}" y1="${a}" x2="${xx + (off > 0 ? 1 : -1)}" y2="${a}" class="dm"/><line x1="${this.X(x2)}" y1="${b}" x2="${xx + (off > 0 ? 1 : -1)}" y2="${b}" class="dm"/>`);
      this.o.push(`<line x1="${xx}" y1="${a}" x2="${xx}" y2="${b}" class="dm"/>${tick(xx, a)}${tick(xx, b)}`);
      if (label !== '') { const ym = (a + b) / 2; this.o.push(`<text x="${xx - 0.6}" y="${ym}" font-size="${size}" text-anchor="middle" transform="rotate(-90 ${xx - 0.6} ${ym})">${esc(label == null ? f0(Math.abs(y2 - y1)) : label)}</text>`); }
    }
  }
  /** 引出線標註 (lx,ly 為圖紙座標偏移) */
  leader(x, y, dx, dy, lines, size) {
    size = size || 2.3;
    const X0 = this.X(x), Y0 = this.Y(y), X1 = X0 + dx, Y1 = Y0 + dy;
    const w = Math.max(...lines.map((t) => textW(t, size)));
    const dirR = dx >= 0;
    const X2 = dirR ? X1 + w : X1 - w;
    this.o.push(`<circle cx="${X0}" cy="${Y0}" r="0.5" class="dot"/><polyline points="${X0},${Y0} ${X1},${Y1} ${X2},${Y1}" class="ld"/>`);
    lines.forEach((t, k) => this.o.push(`<text x="${dirR ? X1 : X2}" y="${Y1 - 0.7 + k * (size + 0.6) + (k ? 0.6 : 0)}" font-size="${k ? size * 0.85 : size}" ${k === 0 ? 'class="u"' : ''}>${esc(t)}</text>`));
  }
  /** 自動排列標註：先收集 (tag)，再以 flushTags 排成左右兩欄 (在圖與尺寸線外側)，依高度由上而下排列不重疊 */
  tag(x, y, side, lines, size) { (this.tags || (this.tags = [])).push({ x, y, side, lines: lines.filter(Boolean), size: size || 2.3 }); }
  flushTags(xL, xR, yMin, yMax) {
    const gap = 1.2;
    ['L', 'R'].forEach((side) => {
      const ts = (this.tags || []).filter((t) => t.side === side).map((t) => {
        const h = t.size + (t.lines.length - 1) * (t.size * 0.85 + 0.6) + 0.8;
        return { ...t, X0: this.X(t.x), Y0: this.Y(t.y), h, w: Math.max(...t.lines.map((s, k) => textW(s, k ? t.size * 0.85 : t.size))) };
      }).sort((a, b) => a.Y0 - b.Y0);
      let prev = yMin;
      ts.forEach((t) => { t.yb = Math.max(t.Y0 + t.size * 0.5, prev + t.size); prev = t.yb - t.size + t.h + gap; });
      let next = yMax;
      for (let i = ts.length - 1; i >= 0; i--) { const t = ts[i]; if (t.yb - t.size + t.h > next) t.yb = next - t.h + t.size; next = t.yb - t.size - gap; }
      ts.forEach((t) => {
        const xc = side === 'R' ? xR : xL, x2 = side === 'R' ? xc + t.w : xc - t.w, tx = side === 'R' ? xc : x2, Y1 = t.yb + 0.7;
        this.o.push(`<circle cx="${t.X0}" cy="${t.Y0}" r="0.5" class="dot"/><polyline points="${t.X0},${t.Y0} ${xc},${Y1} ${x2},${Y1}" class="ld"/>`);
        t.lines.forEach((s, k) => this.o.push(`<text x="${tx}" y="${t.yb + k * (t.size + 0.6) + (k ? 0.6 : 0)}" font-size="${k ? t.size * 0.85 : t.size}" ${k === 0 ? 'class="u"' : ''}>${esc(s)}</text>`));
      });
    });
    this.tags = [];
  }
  svg() { return this.o.join('\n'); }
}
function tick(x, y) { return `<line x1="${x - 0.7}" y1="${y + 0.7}" x2="${x + 0.7}" y2="${y - 0.7}" class="tk"/>`; }
function textW(t, size) { let w = 0; for (const ch of String(t)) w += /[\x00-\xff]/.test(ch) ? 0.55 : 1; return w * size; }
function hatch(id) { return `<pattern id="${id}" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="2" stroke="#666" stroke-width="0.15"/></pattern>`; }

const SVG_STYLE = `<style>
.l{fill:none;stroke:#111;stroke-width:0.2}.thin{fill:none;stroke:#333;stroke-width:0.12}.dash{fill:none;stroke:#555;stroke-width:0.15;stroke-dasharray:1.2 0.8}
.cc{fill:#e9e9e9;stroke:#333;stroke-width:0.18}.hat{fill:url(#hat);stroke:#333;stroke-width:0.18}.ply{fill:#f3d9a4;stroke:#7a5a1d;stroke-width:0.15}
.tb{fill:#3d7fd6;stroke:#1d4f99;stroke-width:0.12}.mb{fill:#d6dbe3;stroke:#1f2937;stroke-width:0.2}.mbo{fill:#c7cfdb;stroke:#1f2937;stroke-width:0.2}
.ch{fill:#7b8794;stroke:#333;stroke-width:0.12}.chs{fill:#dc2626;stroke:#7f1d1d;stroke-width:0.12}.chn{fill:#dc2626;stroke:#7f1d1d;stroke-width:0.12}.clamp{fill:#16a34a;stroke:#14532d;stroke-width:0.15}.swv{fill:#f59e0b;stroke:#78350f;stroke-width:0.15}.jk{fill:#9aa5b1;stroke:#222;stroke-width:0.15}.an{fill:none;stroke:#b42318;stroke-width:0.45}
.dm{stroke:#c0392b;stroke-width:0.12;fill:none}.tk{stroke:#c0392b;stroke-width:0.25}.ld{fill:none;stroke:#222;stroke-width:0.13}.dot{fill:#222}
.frm{fill:none;stroke:#000;stroke-width:0.5}.frm2{fill:none;stroke:#000;stroke-width:0.25}text{font-family:"Microsoft JhengHei","PMingLiU",sans-serif;fill:#111}
.u{text-decoration:underline}.ttl{font-weight:bold}.hz{fill:rgba(0,0,0,0);stroke:none;cursor:pointer}.hz:hover{fill:rgba(245,158,11,.38);stroke:#b45309;stroke-width:0.25}.hit{cursor:pointer}.hit:hover{fill:#f59e0b !important;stroke:#b45309}.sel{fill:#ef4444 !important}
.jok{fill:none;stroke:#7a5a1d;stroke-width:0.18;stroke-dasharray:1.5 0.8}.jbad{fill:none;stroke:#dc2626;stroke-width:0.5;stroke-dasharray:1.5 0.8}.ngt{fill:#dc2626;font-weight:bold}
.anc{fill:#dc2626;stroke:#7f1d1d;stroke-width:0.15}.platg{fill:none;stroke:#2563eb;stroke-width:0.25;stroke-dasharray:1 0.6}.platgt{fill:#2563eb;font-weight:bold}
.gd{fill:none;stroke:#555;stroke-width:0.3}.plat{fill:#e5e7eb;stroke:#333;stroke-width:0.15}.wall{fill:#eef2f7;stroke:#333;stroke-width:0.18}
</style>`;

// ======================= 圖框與標題欄 =======================
function sheetFrame(d, title, sheetNo, scaleTxt, totalSheets) {
  const P = d.p.project, o = [];
  o.push(`<rect x="5" y="5" width="410" height="287" class="frm"/>`);
  const ty = 266, th = 26;
  o.push(`<line x1="5" y1="${ty}" x2="415" y2="${ty}" class="frm2"/>`);
  // 注意事項
  o.push(`<text x="7" y="${ty + 3.5}" font-size="2">注意事項 Notes：</text>`);
  ['此設計圖面為本公司產品之工程技術資料，僅適用於圖面註明之條件。', '使用者應依實際施工狀況檢討，並遵守相關職業安全衛生法規。', '未經本公司同意，不得擅自修改構件或以其他產品替代。', '混凝土澆置應分層均勻澆置，澆置速度不得超過設計值。', '施工前應確認預埋件位置及埋置深度，並經查驗後方可組立。'].forEach((t, k) => o.push(`<text x="7" y="${ty + 7 + k * 3.6}" font-size="1.8">${k + 1}. ${esc(t)}</text>`));
  const bx = 150;
  o.push(`<line x1="${bx}" y1="${ty}" x2="${bx}" y2="292" class="frm2"/>`);
  // 公司
  o.push(`<g transform="translate(${bx + 3},${ty + 4})"><circle cx="5" cy="5" r="4.2" fill="none" stroke="#000" stroke-width="0.6"/><circle cx="5" cy="5" r="1.6" fill="#000"/><text x="11" y="5" font-size="4.2" class="ttl">實固股份有限公司</text><text x="11" y="9.5" font-size="2.4">SUCOOT CO., LTD.</text></g>`);
  o.push(`<text x="${bx + 3}" y="${ty + 18.5}" font-size="3.2" class="ttl">${d.allOk ? 'Preliminary Design' : 'Preliminary Design (含NG項目)'}</text><text x="${bx + 3}" y="${ty + 23}" font-size="2">NOT FOR CONSTRUCTION</text>`);
  const cx = bx + 60;
  o.push(`<line x1="${cx}" y1="${ty}" x2="${cx}" y2="292" class="frm2"/>`);
  const cells = [['繪圖 Drawn', P.drafter], ['業務 Sales', P.sales], ['日期 Date', P.date], ['圖號 Dwg No.', P.drawingNo + (sheetNo ? '-' + sheetNo : '')]];
  cells.forEach((c, k) => { const yy = ty + k * 6.5; o.push(`<line x1="${cx}" y1="${yy}" x2="${cx + 75}" y2="${yy}" class="frm2"/><text x="${cx + 1.5}" y="${yy + 4.3}" font-size="2">${esc(c[0])}</text><text x="${cx + 24}" y="${yy + 4.3}" font-size="2.4">${esc(c[1] || '')}</text>`); });
  o.push(`<line x1="${cx + 22}" y1="${ty}" x2="${cx + 22}" y2="292" class="frm2"/>`);
  const dx = cx + 75;
  o.push(`<line x1="${dx}" y1="${ty}" x2="${dx}" y2="292" class="frm2"/>`);
  o.push(`<text x="${dx + 1.5}" y="${ty + 3.5}" font-size="1.9">工程名稱 Project</text><text x="${dx + 1.5}" y="${ty + 9}" font-size="2.8">${esc(P.name || '')}</text>`);
  o.push(`<text x="${dx + 1.5}" y="${ty + 13.5}" font-size="1.9">客戶 Client</text><text x="${dx + 1.5}" y="${ty + 18.5}" font-size="2.8">${esc(P.client || '')}</text>`);
  o.push(`<text x="${dx + 1.5}" y="${ty + 23.5}" font-size="1.9">比例 Scale：${esc(scaleTxt)}　單位：mm　張次：${sheetNo}/${totalSheets}</text>`);
  const ex = dx + 72;
  o.push(`<line x1="${ex}" y1="${ty}" x2="${ex}" y2="292" class="frm2"/>`);
  const fs = Math.min(4, (415 - ex - 4) / Math.max(1, textW(title, 1)));
  o.push(`<text x="${ex + 1.5}" y="${ty + 3.5}" font-size="1.9">圖名 Title</text><text x="${(ex + 415) / 2}" y="${ty + 15}" font-size="${fs.toFixed(2)}" text-anchor="middle" class="ttl">${esc(title)}</text>`);
  return o.join('');
}

function specNote(d, X, Y, Wd) {
  X = X == null ? 7 : X; Y = Y == null ? 7 : Y; Wd = Wd || 82;
  const p = d.p, pr = d.pr, o = [];
  const lines = [
    ['★實固股份有限公司主材料規格及強度：', true],
    ['★三角背撐架', false], [`  1.尺寸：${COMBOS[d.comboKey].label}`, false], ['  2.斷面：雙C150×75×6.5×10、雙C125×65×6×8、', false], ['     方管125×75×T6.0', false],
    ['★主墊條 上頂梁 (Top Beam)', false], [`  1.性質：E=${p.tb.E} kg/cm²，Fb=${p.tb.Fb}，Fv=${p.tb.Fv} kg/cm²`, false], ['  2.尺寸：135mm×50mm×t2.3mm', false],
    ['★六分夾板 (Plywood)', false], [`  1.材質：E=${p.ply.E}，Fb=${p.ply.Fb}，Fv=${p.ply.Fv} kg/cm²`, false], [`  2.尺寸：厚${p.ply.t * 10}mm`, false],
    ['★注意：', true],
    [pr.type === 'RC' ? `  本設計依ACI347R-14計算側壓，澆置速度R=${pr.R}m/hr，溫度T=${pr.T}°C，` : '  本設計依ACI347R-14 (SCC) 以液壓計算側壓，', false],
    [`  牆模之側壓力 P = ${pr.PkN} kN/m²。`, false],
  ];
  o.push(`<rect x="${X}" y="${Y}" width="${Wd}" height="${lines.length * 2.9 + 2}" class="frm2"/>`);
  lines.forEach((l, k) => o.push(`<text x="${X + 1.5}" y="${Y + 3 + k * 2.9}" font-size="${l[1] ? 2 : 1.7}" ${l[1] ? 'class="ttl"' : ''}>${esc(l[0])}</text>`));
  return o.join('');
}

// ======================= 共用：高度基準 =======================
function datum(d) {
  const p = d.p;
  const pourBot = p.wall.prePour * 10; // 預澆置頂
  const frameBase = pourBot + 30;      // 背架底 (萬向牛角調整座頂)
  const plyBot = pourBot - p.wall.plyExt * 10;
  const plyTop = pourBot + p.wall.pourHeight * 10;
  return { pourBot, frameBase, plyBot, plyTop, frameTop: frameBase + d.geo.zTop * 10, W: p.wall.panelWidth * 10 };
}

// ======================= 立面圖 =======================
function drawElevation(d, box, interactive, sFix, oxFix, groundY) {
  const D = datum(d), W = D.W, p = d.p;
  const tbLen = tbLength(p) * 10, tbOff = (W - tbLen) / 2;
  const contentW = W + 1600, contentH = D.frameTop - 0 + 1600;
  const s = sFix || fitScale(contentW, contentH, box.w, box.h);
  const v = new View(oxFix != null ? oxFix : box.x + (box.w - W / s) / 2 + 3, groundY != null ? groundY : box.y + box.h - 20, s);
  const hasPlat = p.options.platforms !== 0;
  // 地面
  v.line(-600, 0, W + 600, 0, 'gd');
  for (let x = -600; x < W + 600; x += 300) v.line(x, 0, x - 150, -150, 'thin');
  // 夾板
  v.rect(0, D.plyBot, W, D.plyTop - D.plyBot, 'ply');
  // Top Beam (自背面看：Top Beam 在後、背架在前)
  d.tbs.forEach((y, i) => { const yy = D.plyBot + y * 10; v.rect(tbOff, yy - 25, tbLen, 50, 'tb' + (interactive ? ' hit' : ''), `data-kind="tb" data-idx="${i}"`); });
  // 六分板接縫：須壓 Top Beam；未壓者以紅色虛線標示
  const miss = d.tbr.missingJoints || [];
  (d.tbr.joints || []).forEach((j) => { const yy = D.plyBot + j * 10; v.line(-150, yy, W + 150, yy, miss.includes(j) ? 'jbad' : 'jok'); });
  // 槽鋼
  d.channelYs.forEach((y, i) => { const yy = D.plyBot + y * 10, h = ((d.channelH || [])[i] || 7.5) * 10; v.rect(W / 2 - 1000, yy - h / 2, 2000, h, 'chn'); });
  // 背架
  d.frames.forEach((fx, i) => {
    const x = fx * 10;
    v.rect(x - 75, D.frameBase, 150, D.frameTop - D.frameBase, 'mb' + (interactive ? ' hit' : ''), `data-kind="frame" data-idx="${i}"`);
    (d.geo.splices || []).forEach((z) => v.line(x - 75, D.frameBase + z * 10, x + 75, D.frameBase + z * 10, 'l')); // 上/中/下層接合
    v.rect(x - 32, 0, 64, D.frameBase, 'jk');
    v.rect(x - 110, 0, 220, 12, 'jk');
  });
  // 斜撐鋼管 (3.0m)
  // 背架間繫桿：單邊緊結 (外斜桿固定孔位) + 2.0m 水平錏管 ×2 + 3.0m 斜撐錏管 (鋼管緊結固定於水平管)
  const br = d.brace;
  if (d.frames.length >= 2 && br && br.levels.length === 2) {
    const zl = D.frameBase + br.levels[0] * 10, zu = D.frameBase + br.levels[1] * 10;
    const a = [br.sw[0][0] * 10, zl], b = [br.sw[1][0] * 10, zu];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, e = br.ext * 10;
    v.member(a[0] - ux * e, a[1] - uy * e, b[0] + ux * e, b[1] + uy * e, 48, 'jk');
    [zl, zu].forEach((z) => v.member(br.hx[0] * 10, z, br.hx[1] * 10, z, 48, 'jk'));
    d.frames.forEach((fx) => [zl, zu].forEach((z) => v.rect(fx * 10 - 95, z - 45, 190, 90, 'clamp')));
    [a, b].forEach(([x, z]) => v.circle(x, z, 0.9, 'swv'));
    v.tag(b[0], b[1], 'R', ['鋼管緊結', 'steel pipe Ø48.3 L=3.0m']);
    v.tag(d.frames[0] * 10, zl, 'L', ['單邊緊結 (背架固定孔位)', `steel pipe Ø48.3 L=2.0m ×2`]);
  }
  // 施工平台
  const yp = D.frameBase + d.geo.zP * 10;
  if (hasPlat) v.rect(-30, yp, W + 60, 40, 'plat');
  else if (interactive) { v.rect(-30, yp, W + 60, 40, 'platg'); v.text(W / 2, yp + 80, '＋ 新增施工平台', 2.2, 'middle', 'class="platgt"'); }
  miss.forEach((j) => { const yy = D.plyBot + j * 10; v.line(-150, yy, W + 150, yy, 'jbad'); v.text(W / 2, yy + 60, '▲ 六分板接縫未壓 Top Beam', 2.4, 'middle', 'class="ngt" stroke="#fff" stroke-width="0.6" paint-order="stroke"'); });
  // 尺寸
  const fr = [0, ...d.frames.map((x) => x * 10), W];
  for (let k = 0; k < fr.length - 1; k++) v.dim(fr[k], 0, fr[k + 1], 0, 'h', 6, null);
  v.dim(0, 0, W, 0, 'h', 11, null);
  v.dim(0, D.plyBot, 0, D.plyTop, 'v', -10, null);
  // 六分板分片尺寸 (自模板頂往下整片，餘料在底)
  const pj = [D.plyBot, ...(d.tbr.joints || []).map((j) => D.plyBot + j * 10), D.plyTop];
  for (let q = 0; q < pj.length - 1; q++) v.dim(0, pj[q], 0, pj[q + 1], 'v', -5, null, 1.7);
  // Top Beam 間距 (合併相同間距)
  const ys = [D.plyBot, ...d.tbs.map((y) => D.plyBot + y * 10), D.plyTop];
  let k = 0;
  while (k < ys.length - 1) {
    const s0 = f0(ys[k + 1] - ys[k]); let j = k + 1;
    while (j < ys.length - 1 && f0(ys[j + 1] - ys[j]) === s0 && j - k < 8) j++;
    const n = j - k;
    v.dim(W, ys[k], W, ys[j], 'v', 6, n > 1 ? `${s0}@${n}` : `${s0}`, 1.7);
    k = j;
  }
  // 標註
  const lx = W + 12;
  const tb1 = D.plyBot + d.tbs[Math.floor(d.tbs.length * 0.55)] * 10;
  if (hasPlat) v.tag(W - 100, yp + 20, 'R', ['TSF-2 用平台', '(踏板、扶手、立桿 By Site)']);
  v.tag(W * 0.35, D.plyTop - 1600, 'L', ['六分板 t=18mm']);
  v.tag(W - 150, tb1, 'R', ['上頂梁 (Top Beam)', `135×50mm，L=${tbLen / 1000}m`]);
  v.tag(d.frames[d.frames.length - 1] * 10, D.frameBase + 2200, 'R', ['三角背撐架']);
  d.channelYs.forEach((cy, i) => v.tag(W / 2 + 600, D.plyBot + cy * 10, 'R', i ? ['槽鋼'] : ['槽鋼', '75×40×t5mm，L=2.0m']));
  v.tag(d.frames[0] * 10, 150, 'L', ['萬向牛角調整座']);
  v.flushTags(v.X(0) - 13, v.X(W) + 12, v.Y(D.frameTop + 300), v.Y(0) - 0.5);
  void lx;
  if (interactive) {
    // 點選熱區 (透明，置於最上層)
    v.rect(-30, yp - 40, W + 60, 120, 'hz', 'data-kind="platform"');
    d.channelYs.forEach((y) => { const yy = D.plyBot + y * 10; v.rect(W / 2 - 1000, yy - 60, 2000, 120, 'hz', 'data-kind="channel"'); });
    d.frames.forEach((fx) => v.rect(fx * 10 - 140, -20, 280, D.frameBase + 20, 'hz', 'data-kind="jack"'));
  }
  v.text(box.x + box.w / 2 - 0, 0, '', 1);
  const title = `<text x="${box.x + box.w / 2}" y="${box.y + box.h - 1}" font-size="3.6" text-anchor="middle" class="u ttl">牆模板立面圖 S=1:${s}</text>`;
  return { svg: v.svg() + title, scale: s };
}

// ======================= 壓梁座 (背架底部前角) =======================
/** 壓梁 (雙C 150×75 背對背，約 150×150) 轉 45° 坐於背架底部前角之 45° 壓梁座鈑上，
 *  預埋螺桿垂直座鈑 (45°) 穿過壓梁中心。依使用者 CAD (2026-11-27)：螺桿軸線與座鈑交點 Q
 *  距前柱背面 337.6 mm、距底橫桿頂 135 mm (距底橫桿底 260.1)；座鈑 45° 下端落於底橫桿頂，
 *  上端接壓梁座頂板 (自前柱背面水平伸出)。cx, cz = 前柱中心 / 底橫桿軸線 (mm)；柱深 150、底橫桿頂 = cz+50 */
const PB_SEAT = { qx: 337.6, qz: 135, topX: 210, gap: 0, half: 75 };
function pbSeat(v, cx, cz, interactive) {
  const c = Math.SQRT1_2, S = PB_SEAT, xb = cx + 75, zt = cz + 50;
  const Q = [xb + S.qx, zt + S.qz];
  const P2 = [Q[0] + S.qz, zt];                                         // 座鈑下端 (45°，落於底橫桿頂)
  const P1 = [xb + S.topX, Q[1] + (Q[0] - xb - S.topX)];                 // 座鈑上端
  v.poly([[xb, P1[1]], P1, P2, [xb, zt]], 'mbo');                        // 壓梁座 (前柱背面～底橫桿頂)
  v.member(P1[0], P1[1], P2[0], P2[1], 12, 'mb');                        // 壓梁座鈑
  const n = [c, c], u = [c, -c], o = S.half + S.gap + 6;
  const C = [Q[0] + n[0] * o, Q[1] + n[1] * o];
  const pt = (a, b) => [C[0] + u[0] * a + n[0] * b, C[1] + u[1] * a + n[1] * b];
  const h = S.half;
  v.poly([pt(-h, -h), pt(-6, -h), pt(-6, h), pt(-h, h)], 'ch');           // 雙C 槽鋼 (左)
  v.poly([pt(6, -h), pt(h, -h), pt(h, h), pt(6, h)], 'ch');               // 雙C 槽鋼 (右)
  return { ax: C[0], ay: C[1], Q, hz: [pt(-h - 30, -h - 30), pt(h + 30, -h - 30), pt(h + 30, h + 30), pt(-h - 30, h + 30)] };
}
/** 萬向牛角調整座銜接板 (底橫桿底面，依使用者 CAD 2026-11-27)：頂板 t10，下附螺套 Ø80.88×75 (內牙 59.98)，總高 85。
 *  前 = L 型：頂板長 280，前端下彎腳至 85；螺套中心距前端 62；螺栓孔 (18) 中心距前端 190、245。
 *  後 = 平板：長 225，螺套置中；螺栓孔 (19) 中心距螺套中心 ±72.5。x = 萬向牛角調整座中心，zb = 底橫桿底 (mm) */
function jackPlate(v, x, zb, front) {
  const t = 10, H = 85, sw = 80.88;
  const x0 = front ? x - 62 : x - 112.5, L = front ? 280 : 225;
  v.rect(x0, zb - t, L, t, 'mbo');                                   // 頂板
  if (front) v.rect(x0, zb - H, 10, H - t, 'mbo');                   // L 型下彎腳
  v.rect(x - sw / 2, zb - H, sw, H - t, 'jk');                       // 螺套
  const holes = front ? [190, 245].map((d) => x0 + d) : [x - 72.5, x + 72.5];
  holes.forEach((hx) => v.rect(hx - 8, zb - t - 14, 16, t + 14 + 20, 'jk')); // 螺栓
}
/** 萬向牛角調整座 (後下調)：底板 + 萬向球座 + 螺桿 (牙紋) + 牛角螺母 (兩側牛角上揚)。x = 中心，top = 螺桿頂 (螺套底) mm */
function hornJack(v, x, top) {
  v.rect(x - 110, 0, 220, 14, 'jk');                                  // 底板
  v.poly([[x - 45, 14], [x + 45, 14], [x + 30, 60], [x - 30, 60]], 'jk'); // 萬向座
  v.circle(x, 68, 0.3, 'jk');                                         // 萬向球
  v.rect(x - 24, 75, 48, top - 75, 'jk');                             // 螺桿 Ø48
  for (let z = 90; z < top - 10; z += 22) v.line(x - 24, z, x + 24, z + 10, 'thin'); // 牙紋
  const zn = Math.min(top - 60, 170);                                  // 牛角螺母
  v.rect(x - 38, zn, 76, 45, 'jk');
  [-1, 1].forEach((s) => v.poly([[x + s * 38, zn + 8], [x + s * 38, zn + 36], [x + s * 125, zn + 92], [x + s * 135, zn + 78]], 'jk'));
}// ======================= 剖面圖 =======================/** 剖面圖內容寬 (mm)，供排版計算 */
function sectionWidth(d) { const wt = Math.min(d.p.wall.wallThick * 10, 600); return wt + 600 + (18 + 135 + 75 + d.geo.base * 10 + 400) + 1100; }
const SEC_BELOW = 1250; // 剖面圖地坪以下：預埋件 J 型螺桿 (mm)
function drawSection(d, box, interactive, sFix, groundY) {
  const D = datum(d), p = d.p, geo = d.geo;
  const wt = Math.min(p.wall.wallThick * 10, 600); // 牆厚顯示上限 600
  const fx0 = 18 + 135 + 75; // 背架前柱中心距牆面
  const FX = (x) => fx0 + x * 10, FY = (z) => D.frameBase + z * 10;
  const maxX = FX(geo.base) + 400;
  const contentW = sectionWidth(d), contentH = D.frameTop + 1500 + SEC_BELOW;
  const s = sFix || fitScale(contentW, contentH, box.w, box.h);
  const v = new View(box.x + (box.w - contentW / s) / 2 + (wt + 500) / s, groundY != null ? groundY : box.y + box.h - 8 - SEC_BELOW / s, s);
  const hasPlat = p.options.platforms !== 0;
  // 地坪 / 混凝土
  v.rect(-wt - 400, -400, wt + 400 + maxX + 400, 400, 'hat');
  v.line(-wt - 400, 0, maxX + 400, 0, 'gd');
  v.rect(-wt, 0, wt, D.pourBot, 'hat');
  v.rect(-wt, D.pourBot, wt, D.plyTop - D.pourBot, 'cc');
  v.line(-wt, D.pourBot, 0, D.pourBot, 'l');
  for (let y = 0; y < D.plyTop; y += 250) v.line(-wt - 120, y, -wt - 40, y + 120, 'thin');
  v.line(-wt - 40, 0, -wt - 40, D.plyTop, 'l');
  // 夾板 + Top Beam
  v.rect(0, D.plyBot, 18, D.plyTop - D.plyBot, 'ply');
  d.tbs.forEach((y, i) => { const yy = D.plyBot + y * 10; v.rect(18, yy - 25, 135, 50, 'tb' + (interactive ? ' hit' : ''), `data-kind="tb" data-idx="${i}"`); });
  (d.tbr.joints || []).forEach((j) => { const yy = D.plyBot + j * 10; v.line(-60, yy, 18, yy, (d.tbr.missingJoints || []).includes(j) ? 'jbad' : 'l'); });
  // 背架
  const depth = { DC150: 150, DC125: 125, REC125: 100, SQ60: 60, PIPE48: 48 };
  (geo.plates || []).forEach((pl) => v.poly(pl.n.map((k) => [FX(geo.N[k][0]), FY(geo.N[k][1])]), 'mbo'));
  v.member(FX(0), FY(0), FX(0), FY(geo.zTop), 150, 'mb');
  geo.members.forEach((m) => {
    const a = geo.N[m.a], b = geo.N[m.b];
    if (!hasPlat && (m.role === 'platform' || m.role === 'post')) return; // 已移除施工平台
    const isPl = interactive && (m.role === 'platform' || m.role === 'post');
    v.member(FX(a[0]), FY(a[1]), FX(b[0]), FY(b[1]), depth[m.sec], (m.role === 'outer' ? 'mbo' : 'mb') + (isPl ? ' hit' : ''), isPl ? 'data-kind="platform"' : '');
  });
  Object.keys(geo.N).forEach((k) => { if (!/^P/.test(k)) { const n = geo.N[k]; v.circle(FX(n[0]), FY(n[1]), 0.45, 'dot'); } });
  // 槽鋼 75×40 (斷面，背架固定孔位)：立柱背面、外斜桿外側
  // 槽鋼 75×40×5×7 斷面 (C 形)：腹板貼背架，翼板朝外；頂部槽鋼平放於背架頂 (翼板朝上)
  const chPts = (d.channelPts || []).map((c) => {
    let bx = FX(c.x), by = FY(c.z), n;
    if (c.on === 'top') n = [0, 1];
    else if (c.on === 'col') { bx += 75; n = [1, 0]; }
    else { const a = geo.N[c.a], b = geo.N[c.b]; let nx = b[1] - a[1], ny = -(b[0] - a[0]); const L = Math.hypot(nx, ny); nx /= L; ny /= L; if (nx < 0) { nx = -nx; ny = -ny; } n = [nx, ny]; bx += nx * 62.5; by += ny * 62.5; }
    const tv = [-n[1], n[0]];
    const loc = [[0, -37.5], [40, -37.5], [40, -30.5], [5, -30.5], [5, 30.5], [40, 30.5], [40, 37.5], [0, 37.5]];
    v.poly(loc.map(([u, w]) => [bx + n[0] * u + tv[0] * w, by + n[1] * u + tv[1] * w]), 'chs');
    return [bx + n[0] * 20, by + n[1] * 20];
  });
  // 單邊緊結 + 2.0m 水平錏管 (斷面)：外斜桿外側固定孔位
  const brPts = ((d.brace && d.brace.pts) || []).map((c) => {
    const a = geo.N[c.a], b = geo.N[c.b]; let nx = b[1] - a[1], ny = -(b[0] - a[0]); const L = Math.hypot(nx, ny); nx /= L; ny /= L; if (nx < 0) { nx = -nx; ny = -ny; }
    const x = FX(c.x) + nx * (62.5 + 30), y = FY(c.z) + ny * (62.5 + 30);
    v.rect(x - 35, y - 35, 70, 70, 'clamp'); v.circle(x, y, 0.4, 'swv');
    return [x, y];
  });
  // 平台踏板與護欄
  const P1 = geo.N.P1, P2 = geo.N.P2, P3 = geo.N.P3;
  if (hasPlat) {
    v.rect(FX(P1[0]), FY(P1[1]) + 50, (P2[0] - P1[0]) * 10, 30, 'plat' + (interactive ? ' hit' : ''), 'data-kind="platform"');
    v.member(FX(P2[0]), FY(P2[1]), FX(P3[0]), FY(P3[1]) + 300, 48, 'jk');
  } else if (interactive) {
    v.rect(FX(P1[0]), FY(P1[1]) + 50, (P2[0] - P1[0]) * 10, 30, 'platg');
    v.text(FX((P1[0] + P2[0]) / 2), FY(P1[1]) + 200, '＋ 新增施工平台', 2.2, 'middle', 'class="platgt"');
  }
  // 萬向牛角調整座 (前、後)
  const sup = geo.support, pin = geo.N[sup.pin], rol = geo.N[sup.roller];
  hornJack(v, FX(pin[0]), FY(pin[1]) - 135);
  hornJack(v, FX(rol[0]), FY(rol[1]) - 135);
  jackPlate(v, FX(pin[0]), FY(pin[1]) - 50, true); jackPlate(v, FX(rol[0]), FY(rol[1]) - 50, false);
  // 壓梁 + 預埋件
  const seat = pbSeat(v, FX(pin[0]), FY(pin[1]), interactive);
  const ax = seat.ax, ay = seat.ay, L = 1200, c45 = Math.SQRT1_2;
  v.line(ax + 200 * c45, ay + 200 * c45, ax - L * c45, ay - L * c45, 'an' + (interactive ? ' hit' : ''), 'data-kind="anchor"');
  const jx = ax - L * c45, jy = ay - L * c45;
  v.pline([[jx, jy], [jx - 550 * c45, jy - 550 * c45], [jx - 550 * c45 + 80, jy - 550 * c45 - 120]], 'an');
  // 尺寸
  v.dim(0, D.plyTop, 0, 0, 'v', -((wt + 500) / s) - 3, null);
  v.dim(-wt, D.pourBot, -wt, D.plyTop, 'v', -((450) / s), null);
  v.dim(-wt, 0, -wt, D.pourBot, 'v', -((450) / s), null);
  v.dim(0, -400, FX(0), -400, 'h', 5, null, 1.8);
  v.dim(FX(0), -400, FX(geo.base), -400, 'h', 5, null);
  v.dim(-wt, D.plyTop, 0, D.plyTop, 'h', -4, String(p.wall.wallThick * 10));
  // 標註
  const ytb = D.plyBot + d.tbs[Math.floor(d.tbs.length * 0.6)] * 10;
  v.tag(18, D.plyTop - 900, 'R', ['六分板 t=18mm']);
  v.tag(153, ytb, 'R', ['上頂梁 (Top Beam)', `135mm×50mm，L=${tbLength(p) / 100}m`]);
  const Kn = geo.N.K, Jn = geo.N.J;
  v.tag(FX((Kn[0] + Jn[0]) / 2), FY((Kn[1] + Jn[1]) / 2), 'R', ['三角背撐架', COMBOS[d.comboKey].label]);
  if (hasPlat) v.tag(FX(P2[0]), FY(P2[1]) + 300, 'R', ['TSF-2 用平台', '(踏板、扶手、立桿 By Site)']);
  v.tag(ax - 300 * c45, ay - 300 * c45, 'L', ['預埋件 (詳Detail A)', `Ø26 × ${d.pb.nA}組/背架`]);
  v.tag(FX(rol[0]), 150, 'R', ['萬向牛角調整座 (後)']);
  v.tag(ax + 106, ay, 'R', [`壓梁 ${(d.pbSec || PB_SECTIONS[0]).name}`, `L=${d.pb.len / 100}m`]);
  v.tag(-wt / 2, D.pourBot / 2, 'L', ['預澆置', `H=${p.wall.prePour * 10}`]);
  if (brPts.length) { const t = brPts[0]; v.tag(t[0] + 30, t[1], 'R', ['單邊緊結 + steel pipe', 'Ø48.3 L=2.0m (背架固定孔位)']); }
  if (chPts.length) { const di = (d.channelPts || []).findIndex((c) => c.on === 'diag'), t = chPts[di >= 0 ? di : 0]; v.tag(t[0] + 20, t[1], 'R', ['槽鋼 75×40×t5mm', `L=2.0m，共${chPts.length}支 (背架固定孔位)`]); }
  v.flushTags(v.X(0) - (wt + 500) / s - 8, v.X(FX(geo.base) + 400) + 2, v.Y(D.frameTop + 1300), v.Y(-SEC_BELOW));
  if (interactive) {
    // 點選熱區：背架 (組合)、平台、萬向牛角調整座、壓梁、預埋件
    v.member(FX(0), FY(0), FX(0), FY(geo.zTop), 260, 'hz', 'data-kind="combo"');
    geo.members.filter((m) => m.role === 'outer').forEach((m) => { const a = geo.N[m.a], b = geo.N[m.b]; v.member(FX(a[0]), FY(a[1]), FX(b[0]), FY(b[1]), 220, 'hz', 'data-kind="combo"'); });
    v.rect(FX(P1[0]) - 60, FY(P1[1]) - 60, (P2[0] - P1[0]) * 10 + 120, 1500, 'hz', 'data-kind="platform"');
    v.member(ax + 260 * c45, ay + 260 * c45, jx - 550 * c45, jy - 550 * c45, 200, 'hz', 'data-kind="anchor"');
    [pin, rol].forEach((n) => v.rect(FX(n[0]) - 140, -20, 280, FY(n[1]) + 20, 'hz', 'data-kind="jack"'));
    v.poly(seat.hz, 'hz', 'data-kind="pbeam"');
  }
  const title = `<text x="${box.x + box.w / 2}" y="${box.y + box.h - 1}" font-size="3.6" text-anchor="middle" class="u ttl">牆模板剖面圖 S=1:${s}</text>`;
  return { svg: v.svg() + title, scale: s };
}

// ======================= 單元平面圖 =======================
/** 平面圖深度 (mm)：牆 (顯示 ≤400) + 背架；用於與立面圖共用比例排版 */
function planDims(d) {
  const wtd = Math.min(d.p.wall.wallThick * 10, 400);
  return { wtd, depth: 153 + d.geo.combo.base2 * 10 + 80 };
}
/** 平面圖 (俯視)：牆在上、背架向下 (朝向下方立面圖)，x 座標與立面圖對齊；預埋件可點選 */
function drawPlan(d, box, interactive, sFix, oxFix) {
  const p = d.p, W = p.wall.panelWidth * 10, geo = d.geo, { wtd, depth } = planDims(d);
  const s = sFix || fitScale(W + 1800, wtd + depth + 900, box.w, box.h);
  const ox = oxFix != null ? oxFix : box.x + (box.w - W / s) / 2;
  const v = new View(ox, box.y + 14 + wtd / s, s); // y=0 牆面；正值向上 (牆)、負值向下 (背架)
  const R = (x, y, w, h, c, e) => v.rect(x, -y - h, w, h, c, e);
  const base2 = geo.combo.base2 * 10;
  // 牆 (斷開表示)
  v.rect(-400, 0, W + 800, wtd, 'cc');
  v.pline([[-400, wtd], [W * 0.3, wtd], [W * 0.3 + 60, wtd + 80], [W * 0.3 + 120, wtd - 80], [W * 0.3 + 180, wtd], [W + 400, wtd]], 'thin');
  R(0, 0, W, 18, 'ply');
  const tbL = tbLength(p) * 10;
  R((W - tbL) / 2, 18, tbL, 135, 'tb');
  d.frames.forEach((fx) => {
    const x = fx * 10;
    R(x - 75, 153, 150, base2, 'mb');
    R(x - 75, 153 + 160, 150, 600, 'mbo');
  });
  // 壓梁 + 預埋件 (點選可調整數量、間距、偏移)
  const pbOff = d.pb.off * 10, yPb = 153 + 380;
  R(pbOff, yPb, d.pb.len * 10, 150, 'ch');
  const ax = d.pb.sup.map((sp) => pbOff + sp.x * 10), ay = yPb + 75;
  ax.forEach((x) => { v.line(x, -ay, x, -10, 'an', 'style="stroke-dasharray:1 0.6"'); R(x - 55, ay - 55, 110, 110, 'anc'); });
  // 平台 (虛線範圍)
  const hasPlat = p.options.platforms !== 0;
  if (hasPlat) R(-30, 153, W + 60, 800, 'dash');
  if (d.frames.length >= 2) v.line(d.frames[0] * 10, -(153 + 1500), d.frames[d.frames.length - 1] * 10, -(153 + 1100), 'an', 'style="stroke:#555;stroke-width:0.3"');
  // 尺寸：背架間距 (牆上方)、預埋件位置 (下方)、深度 (右側)
  const fr = [0, ...d.frames.map((x) => x * 10), W];
  for (let k = 0; k < fr.length - 1; k++) v.dim(fr[k], wtd, fr[k + 1], wtd, 'h', -4, null, 1.7);
  v.dim(0, wtd, W, wtd, 'h', -8.5, null, 1.7);
  const yBot = -(153 + base2);
  const ac = [0, ...ax, W];
  for (let k = 0; k < ac.length - 1; k++) v.dim(ac[k], -(yPb + 150), ac[k + 1], -(yPb + 150), 'h', (-yBot - yPb - 150) / s + 4, null, 1.5);
  v.dim(W, 0, W, yBot, 'v', 6, null, 1.7);
  v.tag(ax[ax.length - 1], -ay, 'R', [`預埋件 Ø26 ×${d.pb.nA}組/背架`, `間距 ${Math.round(p.anchor.spacing * 10)}${p.anchor.offset ? `、偏移 ${Math.round(p.anchor.offset * 10)}` : ''} (點選調整)`], 1.8);
  v.tag(pbOff, -(yPb + 75), 'L', [`壓梁 ${(d.pbSec || PB_SECTIONS[0]).name} L=${d.pb.len / 100}m`], 1.8);
  v.tag(d.frames[d.frames.length - 1] * 10, -(153 + base2 - 300), 'R', ['三角背撐架'], 1.8);
  v.flushTags(v.X(0) - 4, v.X(W) + 10, v.Y(0) + 1, v.Y(yBot));
  if (interactive) {
    // 點選熱區 (後畫者在上)：平台 → Top Beam → 背架 → 壓梁 → 預埋件
    R(-30, 153, W + 60, 800, 'hz', 'data-kind="platform"');
    R((W - tbL) / 2, 0, tbL, 153, 'hz', `data-kind="tb" data-idx="${d.tbs.length - 1}"`);
    d.frames.forEach((fx, i) => R(fx * 10 - 90, 153, 180, base2, 'hz', `data-kind="frame" data-idx="${i}"`));
    R(pbOff, yPb, d.pb.len * 10, 150, 'hz', 'data-kind="pbeam"');
    ax.forEach((x, k) => R(x - 70, ay - 70, 140, 140, 'hz', `data-kind="anchor" data-idx="${k}"`));
  }
  const ty = v.Y(yBot) + 14;
  const title = `<text x="${ox + W / s / 2}" y="${ty}" font-size="3.6" text-anchor="middle" class="u ttl">牆模板單元平面圖 S=1:${s}</text>`;
  return { svg: v.svg() + title, scale: s, bottom: ty };
}

// ======================= Detail A =======================
function drawDetailA(d, box, interactive) {
  const LFS = 2.3, LLH = 3.2, RES = 40;                               // 圖例字高同平立面圖標註 (2.3)
  const s = fitScale(2100, 1700, box.w, box.h - RES);
  const v = new View(box.x + (box.w - 2100 / s) / 2 + 900 / s, box.y + 980 / s + 2, s);
  // 標註改為編號 + 圖例
  const notes = [];
  v.leader = (x, y, dx, dy, lines) => { notes.push({ x, y, t: lines.filter(Boolean).join(' ') }); };
  const c = Math.SQRT1_2;
  v.rect(-900, -700, 2100, 700, 'hat');
  v.line(-900, 0, 1200, 0, 'gd');
  v.rect(-900, 0, 900, 300, 'hat');
  v.rect(0, -10, 18, 900, 'ply');
  v.rect(18, 150, 135, 50, 'tb'); v.rect(18, 450, 135, 50, 'tb');
  v.member(228, 330, 228, 950, 150, 'mb');
  v.member(228, 330, 228 + 520, 330, 100, 'mb');
  hornJack(v, 228, 195);
  jackPlate(v, 228, 280, true);
  const seatA = pbSeat(v, 228, 330, interactive);
  const ax = seatA.ax, ay = seatA.ay;
  v.line(ax + 230 * c, ay + 230 * c, ax - 1200 * c, ay - 1200 * c, 'an');
  v.rect(ax + 150 * c - 60, ay + 150 * c - 8, 120, 16, 'jk', `transform="rotate(-45 ${v.X(ax + 150 * c)} ${v.Y(ay + 150 * c)})"`);
  v.circle(ax + 200 * c, ay + 200 * c, 1.0, 'jk');
  const jx = ax - 1200 * c, jy = ay - 1200 * c;
  v.circle(jx + 260 * c, jy + 260 * c, 0.9, 'jk');
  v.pline([[jx, jy], [jx - 450 * c, jy - 450 * c], [jx - 450 * c + 90, jy - 450 * c - 110]], 'an');
  v.dim(0, 0, 216, 0, 'h', 4, '216', 1.8);
  v.leader(ax + 245 * c, ay + 245 * c, 16, -14, ['六角螺母 Ø26mm', '六角螺母Ø26(珠)×60mm對邊43mm'], 2);
  v.leader(ax + 110 * c, ay + 110 * c, 22, -6, ['方形華司 Ø30mm 120×120×t:15mm'], 2);
  v.leader(ax + 106, ay, 22, 4, [`壓梁 L=${d.pb.len / 100}m`, (d.pbSec || PB_SECTIONS[0]).spec], 2);
  v.leader(ax - 500 * c, ay - 500 * c, -30, -18, ['螺桿 Ø26mm，L=1.2m', 'SCM440'], 2);
  v.leader(jx + 260 * c, jy + 260 * c, -26, -6, ['CONE-L Ø26mm', '註：需外露，避免混凝土覆蓋'], 2);
  v.leader(jx - 300 * c, jy - 300 * c, -20, 8, ['J 型螺桿 Ø26mm', `預埋深度 ${d.p.anchor.hef * 10}mm，不可點焊`], 2);
  v.leader(228, 150, 18, 10, ['萬向牛角調整座', 'Ø60 實心'], 2);
  if (interactive) {
    v.member(ax + 260 * c, ay + 260 * c, jx - 450 * c, jy - 450 * c, 160, 'hz', 'data-kind="anchor"');
    v.rect(170, -10, 120, 340, 'hz', 'data-kind="jack"');
    v.poly(seatA.hz, 'hz', 'data-kind="pbeam"');
  }
  const o = [];
  notes.forEach((n, k) => { const X = v.X(n.x), Y = v.Y(n.y); o.push(`<circle cx="${X}" cy="${Y}" r="1.9" fill="#fff" stroke="#111" stroke-width="0.15"/><text x="${X}" y="${Y + 0.8}" font-size="2.2" text-anchor="middle">${k + 1}</text>`); });
  // 圖例：單欄，過長自動換行 (不截斷)
  const lgX = v.X(-900), lgW = 2100 / s;                              // 圖例與 Detail 圖左右切齊
  const lines = [], ind = textW('0. ', LFS);
  notes.forEach((n, k) => {
    let cur = `${k + 1}. `, first = true;
    for (const ch of n.t) { if (textW(cur + ch, LFS) + (first ? 0 : ind) > lgW) { lines.push({ t: cur, ind: !first }); cur = ''; first = false; } cur += ch; }
    lines.push({ t: cur, ind: !first });
  });
  const ly = v.Y(-700) + 3;
  lines.forEach((l, i) => o.push(`<text x="${lgX + (l.ind ? ind : 0)}" y="${ly + i * LLH}" font-size="${LFS}">${esc(l.t)}</text>`));
  const tY = ly + lines.length * LLH + 3;
  const title = `<text x="${lgX + lgW / 2}" y="${tY}" font-size="3.4" text-anchor="middle" class="u ttl">Detail A S=1:${s}</text>`;
  return { svg: v.svg() + o.join('') + title, scale: s, bottom: tY + 1 };
}

// ======================= 圖紙組合 =======================
function svgWrap(inner, cls) { return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 297" class="${cls || 'sheet'}"><defs>${hatch('hat')}</defs>${SVG_STYLE}<rect x="0" y="0" width="420" height="297" fill="#fff"/>${inner}</svg>`; }

/** 每片主要構件摘要表 (右欄) */
function summaryTable(d, box) {
  const items = (typeof state !== 'undefined' && state.items) || ITEMS;
  const q = quantities(d, items);
  const rows = q.rows.filter((r) => r.perPanel > 0);
  const o = [], rh = Math.min(4.4, (box.h - 12) / Math.max(1, rows.length + 1)), fs = Math.min(1.9, rh * 0.48);
  o.push(`<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" class="frm2"/>`);
  o.push(`<text x="${box.x + box.w / 2}" y="${box.y + 4.6}" font-size="2.6" text-anchor="middle" class="ttl">主要構件數量 (每片模板)</text>`);
  const c1 = box.x + 1.5, c2 = box.x + box.w - 12, c3 = box.x + box.w - 1.5;
  let y = box.y + 7;
  o.push(`<line x1="${box.x}" y1="${y}" x2="${box.x + box.w}" y2="${y}" class="frm2"/>`);
  o.push(`<text x="${c1}" y="${y + rh * 0.72}" font-size="${fs}" class="ttl">品名 / 規格</text><text x="${c3}" y="${y + rh * 0.72}" font-size="${fs}" text-anchor="end" class="ttl">數量</text>`);
  y += rh;
  const maxW = c2 - c1 - 1;
  rows.forEach((r) => {
    const full = `${r.name} ${r.spec}`;
    let t = full;
    while (textW(t, fs) > maxW && t.length > 4) t = t.slice(0, -1);
    if (t !== full) t = t.slice(0, -1) + '…';
    const hl = (r.basis === 'pbeam240' || r.basis === 'pbeamX') ? ' style="fill:#c2410c;font-weight:bold"' : ''; // 壓梁改用 2.4m → 以橘色標示
    if (hl) o.push(`<rect x="${box.x}" y="${y}" width="${box.w}" height="${rh}" style="fill:#fde68a;stroke:none"/>`);
    o.push(`<line x1="${box.x}" y1="${y}" x2="${box.x + box.w}" y2="${y}" class="thin"/><text x="${c1}" y="${y + rh * 0.72}" font-size="${fs}"${hl}>${esc(t)}</text><text x="${c3}" y="${y + rh * 0.72}" font-size="${fs}" text-anchor="end"${hl}>${+r.perPanel.toFixed(1)}</text>`);
    y += rh;
  });
  o.push(`<text x="${c1}" y="${box.y + box.h - 1.5}" font-size="1.7">數量表 ${d.panels} 片，總重約 ${Math.round(q.sum).toLocaleString()} kg (詳數量表)</text>`);
  return o.join('');
}

function sheetUnit(d, interactive, total) {
  const W = d.p.wall.panelWidth * 10, D = datum(d), pd = planDims(d);
  // ---- 左欄：平面圖 (上) + 立面圖 (下)，同比例、x 對齊；中欄剖面圖與立面圖同比例、同地坪線 (高程對齊) ----
  const top = 8, bot = 264, H = bot - top, xR = 321, wR = 92;
  const elevH = Math.max(D.frameTop, D.plyTop) + 700;
  const planH = pd.wtd + pd.depth, secW = sectionWidth(d);
  const below = (sc) => Math.max(22, SEC_BELOW / sc + 8);
  const wAof = (sc) => Math.min(190, Math.max(110, W / sc + 120));
  const s = SC_LIST.find((sc) => (planH / sc + 30) + elevH / sc + below(sc) + 4 <= H && W / sc + 110 <= 190 && secW / sc <= xR - 3 - (8 + wAof(sc) + 3)) || 100;
  const wA = wAof(s);
  const ox = 8 + (wA - W / s) / 2;
  const groundY = bot - below(s);
  const planBoxH = planH / s + 30;
  const freeV = Math.max(0, groundY - elevH / s - top - planBoxH);
  const plan = drawPlan(d, { x: 8, y: top + freeV / 2, w: wA, h: planBoxH }, interactive, s, ox);
  const elev = drawElevation(d, { x: 8, y: top + planBoxH + freeV, w: wA, h: bot - (top + planBoxH + freeV) }, interactive, s, ox, groundY);
  // ---- 中欄上方：Detail A；空間不足時改放右欄 ----
  const xS = 8 + wA + 3, colW = xR - 3 - xS;
  const secTop = groundY - elevH / s, availH = secTop - top - 2;
  const spec = specNote(d, xR, top, wR);
  const specH = (spec.match(/<text /g) || []).length * 2.9 + 2;
  let det, sumY;
  if (availH >= 70) {
    const wD = Math.min(colW, 130), hD = Math.min(availH, 120);
    det = drawDetailA(d, { x: xS + colW - wD, y: top, w: wD, h: hD }, interactive);
    sumY = top + specH + 3;
  } else {
    det = drawDetailA(d, { x: xR, y: top + specH + 3, w: wR, h: 92 }, interactive);
    sumY = det.bottom + 2;
  }
  const sum = summaryTable(d, { x: xR, y: sumY, w: wR, h: bot - sumY });
  // ---- 中欄：剖面圖 (與立面圖同比例、同地坪線) ----
  const sec = drawSection(d, { x: xS, y: top, w: colW, h: H }, interactive, s, groundY);
  const Yp = groundY - D.plyTop / s;
  const guide = `<line x1="${8 + wA - 6}" y1="${Yp}" x2="${xS + 6}" y2="${Yp}" class="dash" style="stroke:#94a3b8"/>`;
  const title = `H=${(d.p.wall.pourHeight / 100).toFixed(2)}m ${d.p.wall.concrete} 單面牆模配置圖 (W=${W})`;
  return svgWrap(spec + plan.svg + det.svg + sum + guide + elev.svg + sec.svg + sheetFrame(d, title, 1, `平面/立面/剖面 1:${s}`, total));
}

function sheetOverall(d, total) {
  const p = d.p, W = p.wall.panelWidth * 10, n = d.panelsWall || d.panels, Lw = p.wall.wallLength * 10;
  const totalL = n * W, wt = p.wall.wallThick * 10;
  const box = { x: 15, y: 20, w: 390, h: 90 };
  const s = fitScale(totalL + 2000, wt + 4500, box.w, box.h);
  const v = new View(box.x + (box.w - totalL / s) / 2, box.y + 30 + wt / s, s);
  v.rect(-600, -wt, totalL + 1200, wt, 'cc');
  v.rect(0, 0, Lw, 18, 'ply');
  for (let i = 0; i < n; i++) {
    const x0 = i * W;
    v.rect(x0, 18, W, 135, 'tb');
    v.line(x0, -wt, x0, 153, 'thin');
    d.frames.forEach((fx) => v.rect(x0 + fx * 10 - 75, 153, 150, d.geo.combo.base2 * 10, 'mb'));
    v.text(x0 + W / 2, 153 + d.geo.combo.base2 * 10 + 250, `P${i + 1}`, 2.6, 'middle');
  }
  if (n <= 40) for (let i = 0; i < n; i++) v.dim(i * W, -wt, (i + 1) * W, -wt, 'h', 5, null, 1.6);
  v.dim(0, -wt, totalL, -wt, 'h', 10, `${n} 片 × ${W} = ${totalL}`, 2.2);
  v.dim(0, -wt, Lw, -wt, 'h', 15, `牆長 ${f0(Lw)}`, 2.2);
  const t1 = `<text x="210" y="${v.Y(-wt) + 23}" font-size="3.6" text-anchor="middle" class="u ttl">單面牆模總配置平面圖 S=1:${s}</text>`;
  // 立面
  const D = datum(d);
  const box2 = { x: 15, y: 140, w: 390, h: 100 };
  const s2 = fitScale(totalL + 2000, D.frameTop + 1000, box2.w, box2.h);
  const v2 = new View(box2.x + (box2.w - totalL / s2) / 2, box2.y + box2.h - 8, s2);
  v2.line(-600, 0, totalL + 600, 0, 'gd');
  for (let i = 0; i < n; i++) {
    const x0 = i * W;
    v2.rect(x0, D.plyBot, W, D.plyTop - D.plyBot, 'ply');
    d.tbs.forEach((y) => v2.line(x0 + 20, D.plyBot + y * 10, x0 + W - 20, D.plyBot + y * 10, 'thin', 'style="stroke:#1d4f99"'));
    (d.tbr.joints || []).forEach((j) => v2.line(x0, D.plyBot + j * 10, x0 + W, D.plyBot + j * 10, (d.tbr.missingJoints || []).includes(j) ? 'jbad' : 'jok'));
    d.frames.forEach((fx) => v2.rect(x0 + fx * 10 - 75, D.frameBase, 150, D.frameTop - D.frameBase, 'mb'));
    v2.text(x0 + W / 2, D.plyTop + 150, `P${i + 1}`, 2.4, 'middle');
  }
  v2.dim(0, D.plyBot, 0, D.plyTop, 'v', -6, null, 2);
  v2.dim(totalL, 0, totalL, D.pourBot, 'v', 5, null, 1.8);
  v2.dim(totalL, D.pourBot, totalL, D.plyTop, 'v', 5, `澆置高 ${p.wall.pourHeight * 10}`, 1.8);
  const t2 = `<text x="210" y="${box2.y + box2.h + 6}" font-size="3.6" text-anchor="middle" class="u ttl">單面牆模總配置立面圖 S=1:${s2}</text>`;
  const rem = n * W - Lw;
  const note = `<text x="15" y="${box.y - 6}" font-size="2.6">牆長 L=${f0(Lw)} mm，模板寬 ${W} mm，共 ${n} 片${rem > 0 ? `（末片超出 ${f0(rem)} mm，以一片計，現場調整）` : ''}；每片背架 ${d.frames.length} 支，背架合計 ${n * d.frames.length} 支；Top Beam ${d.tbs.length} 支/片。</text>`;
  return svgWrap(note + v.svg() + t1 + v2.svg() + t2 + sheetFrame(d, '單面牆模總配置圖', 2, `平面1:${s} 立面1:${s2}`, total));
}

function sheetCorner(d, total) {
  const p = d.p, W = p.wall.panelWidth * 10, wt = p.wall.wallThick * 10, base = d.geo.combo.base2 * 10;
  const o = [];
  // 牆端
  const v = new View(40, 120, 40);
  v.rect(-300, -wt, W * 1.6, wt, 'cc');
  v.rect(0, 0, W, 18, 'ply'); v.rect(0, 18, W, 135, 'tb');
  d.frames.forEach((fx) => v.rect(fx * 10 - 75, 153, 150, base, 'mb'));
  v.rect(-18, -wt, 18, wt + 153, 'ply');
  v.rect(-153, -wt, 135, wt + 153, 'tb');
  v.leader(-153, -wt / 2, -10, 12, ['端模 (擋頭板)', '緊結式側撐連接器'], 2.2);
  o.push(v.svg(), `<text x="${40 + W / 80}" y="140" font-size="3.4" text-anchor="middle" class="u ttl">牆端配置示意 S=1:40</text>`);
  // 陽角 / 陰角
  const v2 = new View(250, 120, 40);
  v2.rect(-wt, -wt, wt, W * 1.4 + wt, 'cc'); v2.rect(-wt, -wt, W * 1.5 + wt, wt, 'cc');
  v2.rect(0, 0, W * 1.5, 18, 'ply'); v2.rect(0, 0, 18, W * 1.4, 'ply');
  v2.rect(18, 18, W * 1.5 - 18, 135, 'tb'); v2.rect(18, 18, 135, W * 1.4 - 18, 'tb');
  v2.rect(18, 18, 300, 300, 'ch');
  v2.leader(160, 160, 16, -14, ['角隅連接器 (客製)', '雙C槽鋼125×65mm'], 2.2);
  o.push(v2.svg(), `<text x="290" y="140" font-size="3.4" text-anchor="middle" class="u ttl">轉角配置示意 S=1:40</text>`);
  const c = p.options.corners;
  o.push(`<text x="20" y="170" font-size="3" class="ttl">轉角、牆端數量</text>`);
  [`陽角數：${c.outer} 處　陰角數：${c.inner} 處　牆端數：${c.ends} 處`, '※ 轉角、牆端需依現場條件另行設計；本頁僅提供示意及數量統計 (品項係數可於「品項主檔」調整)。'].forEach((t, k) => o.push(`<text x="20" y="${177 + k * 6}" font-size="2.6">${esc(t)}</text>`));
  return svgWrap(o.join('') + sheetFrame(d, '轉角及牆端配置圖', 3, '1:40', total));
}

if (typeof module !== 'undefined') module.exports = { sheetUnit, sheetOverall, sheetCorner };
