/* 移模安全評估：單面牆重量、重心位置、移模機具 (堆高機) 建議、傾倒分析、配重塊計算
 * 座標 (cm)：x = 沿模板寬度 (模板左緣 = 0)；y = 垂直牆面 (六分板面 = 0，往背架後方為正)；
 *            z = 高度 (模板底 = 0；停置時調整座伸出至模板底離地，以模板底為地面高程，偏保守)
 * 力 kgf、力矩 kgf·m
 */
'use strict';

// 一般平衡重式堆高機規格 (約值；c = 荷重中心距，a = 前輪軸中心至貨叉垂直面距離，mm)。實際以原廠荷重曲線為準
const FORKLIFTS = [
  { Q: 1500, c: 500, a: 400 }, { Q: 2000, c: 500, a: 450 }, { Q: 2500, c: 500, a: 470 }, { Q: 3000, c: 500, a: 480 },
  { Q: 3500, c: 500, a: 500 }, { Q: 4000, c: 500, a: 540 }, { Q: 5000, c: 600, a: 580 }, { Q: 7000, c: 600, a: 640 },
  { Q: 10000, c: 600, a: 750 },
];
const FORK_LEN = [1070, 1220, 1520, 1830, 2130, 2440]; // 標準貨叉長 (mm)

// 不隨模板移動之品項 (預埋件留置於混凝土、壓梁於移模前拆除、轉角配件另計)
const MOVE_EXCL_DEFAULT = ['aRod', 'aNut', 'aPl', 'aJ', 'aCone', 'pb22', 'pb24', 'pbX', 'cornerB', 'endBr'];
const MOVE_FX0 = (18 + 135 + 75) / 10; // 背架前柱中心距六分板面 (cm)，同剖面圖

/** 線段 (a→b) 在高度區間 [z1,z2] 內之長度與中點 */
function clipSeg(a, b, z1, z2, last) {
  const lo = Math.min(a[1], b[1]), hi = Math.max(a[1], b[1]);
  const s = Math.max(lo, z1), e = Math.min(hi, z2);
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (hi - lo < 1e-9) return a[1] >= z1 - 1e-9 && (a[1] < z2 - 1e-9 || (last && a[1] <= z2 + 1e-9)) ? { L, x: (a[0] + b[0]) / 2, z: a[1] } : null; // 水平桿歸屬其上方之層
  if (e - s <= 1e-9) return null;
  const t = (z) => (z - a[1]) / (b[1] - a[1]);
  const p1 = [a[0] + (b[0] - a[0]) * t(s), s], p2 = [a[0] + (b[0] - a[0]) * t(e), e];
  return { L: L * (e - s) / (hi - lo), x: (p1[0] + p2[0]) / 2, z: (p1[1] + p2[1]) / 2 };
}

/** 背架各層重心 (背架座標：x = 距前柱，z = 距背架底)，依桿件長度 × 斷面積加權 */
function frameTierCG(geo) {
  const c = geo.combo, z0 = c.lower ? 151 : 0;
  const segs = geo.members.filter((m) => m.role !== 'platform' && m.role !== 'post').map((m) => ({ a: geo.N[m.a], b: geo.N[m.b], A: SECTIONS[m.sec].A }));
  segs.push({ a: [0, 0], b: [0, geo.zTop], A: SECTIONS.DC150.A }); // 前柱
  const tier = (z1, z2) => {
    let w = 0, sx = 0, sz = 0;
    const last = z2 >= geo.zTop - 1e-9;
    segs.forEach((s) => { const q = clipSeg(s.a, s.b, z1, z2, last); if (q) { const m = q.L * s.A; w += m; sx += m * q.x; sz += m * q.z; } });
    return w ? { x: sx / w, z: sz / w } : { x: 0, z: (z1 + z2) / 2 };
  };
  return { L: c.lower ? tier(0, z0) : null, M: tier(z0, z0 + 399), U: c.upper ? tier(z0 + 399, geo.zTop) : null, all: tier(0, geo.zTop) };
}

function moveAnalysis(d, items) {
  const p = d.p, mv = Object.assign({}, DEFAULTS.move, p.move || {});
  const geo = d.geo, W = p.wall.panelWidth, Hply = p.wall.pourHeight + p.wall.plyExt;
  const zF = (z) => z + p.wall.plyExt + 3;           // 背架座標 → 距模板底 (背架底高於預澆置頂 3cm)
  const yF = (x) => MOVE_FX0 + x;                    // 背架座標 → 距六分板面
  const rearX = geo.N[geo.support.roller][0];
  const yFront = yF(0), yRear = yF(rearX);
  const xFr = d.frames.reduce((a, b) => a + b, 0) / d.frames.length;
  const tc = frameTierCG(geo);
  const fcg = { x: xFr, y: yF(tc.all.x), z: zF(tc.all.z) };
  const avg = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
  const tbZ = avg(d.tbs), plZ = zF(geo.zP);
  const br = (d.brace && d.brace.pts) || [];
  const brY = br.length ? yF(avg(br.map((q) => q.x))) + 6 : fcg.y, brZ = br.length ? zF(avg(br.map((q) => q.z))) : fcg.z;
  const ch = d.channelPts || [];
  const chY = ch.length ? yF(avg(ch.map((q) => q.x + (q.on === 'col' ? 7.5 : q.on === 'diag' ? 6 : 0)))) : fcg.y;
  const chZ = ch.length ? zF(avg(ch.map((q) => q.z + (q.on === 'top' ? 2 : 0)))) : fcg.z;
  const tierPos = (t) => (t ? { x: xFr, y: yF(t.x), z: zF(t.z), at: '背架該層桿件重心' } : fcg);
  // 各品項重心位置
  const POS = {
    fU: tierPos(tc.U), fM: tierPos(tc.M), fL: tierPos(tc.L),
    jF: { x: xFr, y: yFront, z: zF(-3), at: '前調整座' }, pF: { x: xFr, y: yFront, z: zF(0), at: '前調整座' },
    jR: { x: xFr, y: yRear, z: zF(-3), at: '後調整座' }, pR: { x: xFr, y: yRear, z: zF(0), at: '後調整座' },
    castU: { x: xFr, y: yFront, z: zF(-3), at: '前調整座處' }, castT: { x: xFr, y: yRear, z: zF(-3), at: '後調整座處' },
    bS: { ...fcg, at: '背架重心' }, bW: { ...fcg, at: '背架重心' },
    hoist: { x: xFr, y: yFront, z: zF(geo.zTop), at: '背架頂' },
    tb24: { x: W / 2, y: 1.8 + 6.75, z: tbZ, at: 'Top Beam 平均高' }, tb30: { x: W / 2, y: 1.8 + 6.75, z: tbZ, at: 'Top Beam 平均高' },
    tpH: { x: xFr, y: 1.8 + 13.5 + 2, z: tbZ, at: 'Top Beam × 背架' },
    plPost: { x: W / 2, y: yF(80), z: plZ + 75, at: '平台立桿' }, plRail24: { x: W / 2, y: yF(80), z: plZ + 120, at: '平台護欄' }, plRail30: { x: W / 2, y: yF(80), z: plZ + 120, at: '平台護欄' },
    plDeck24: { x: W / 2, y: yF(40), z: plZ + 5, at: '平台踏板' }, plDeck30: { x: W / 2, y: yF(40), z: plZ + 5, at: '平台踏板' }, plat: { x: xFr, y: yF(40), z: plZ, at: '平台架' },
    gip2: { x: xFr, y: brY, z: brZ, at: '背架間繫桿' }, gip3: { x: xFr, y: brY, z: brZ, at: '背架間繫桿' }, clamp: { x: xFr, y: brY, z: brZ, at: '背架間繫桿' },
    clS: { x: xFr, y: brY, z: brZ, at: '背架間繫桿' }, clN: { x: xFr, y: brY, z: brZ, at: '背架間繫桿' }, swivel: { x: xFr, y: brY, z: brZ, at: '背架間繫桿' },
    chan: { x: W / 2, y: chY, z: chZ, at: '槽鋼孔位平均' },
    tie: { x: W / 2, y: 1.8 + 6.75, z: Hply / 2, at: '模板面' }, wn: { x: W / 2, y: 1.8 + 6.75, z: Hply / 2, at: '模板面' },
    ply24: { x: W / 2, y: 0.9, z: Hply / 2, at: '六分板中心' }, ply30: { x: W / 2, y: 0.9, z: Hply / 2, at: '六分板中心' },
  };
  const excl = mv.excl || MOVE_EXCL_DEFAULT.reduce((o, k) => ((o[k] = 1), o), {});
  const q = quantities(d, items);
  const rows = q.rows.filter((r) => r.perPanel > 0).map((r) => {
    const pos = POS[r.id] || { ...fcg, at: '背架重心 (假設)' };
    const wt = r.perPanel * r.w, inc = !excl[r.id] && wt > 0;
    return { id: r.id, name: r.name, spec: r.spec, n: r.perPanel, w: r.w, wt, inc, ...pos };
  });
  const inc = rows.filter((r) => r.inc);
  const Wt = inc.reduce((s, r) => s + r.wt, 0) + (+mv.extra || 0);
  const exW = +mv.extra || 0;
  const sum = (k) => inc.reduce((s, r) => s + r.wt * r[k], 0) + exW * fcg[k];
  const cg = Wt > 0 ? { x: sum('x') / Wt, y: sum('y') / Wt, z: sum('z') / Wt } : { x: W / 2, y: 0, z: 0 };
  const Htop = Math.max(Hply, zF(geo.zTop) + 7, p.options.platforms ? plZ + 120 : 0);

  // ---------- 堆高機 ----------
  const sfL = +mv.sfLoad || 1.25, der = +mv.derate || 1;
  const need = Wt * sfL / der;                       // 所需有效荷重 (kg)
  const nF = d.frames.length, xFar = Math.max(...d.frames), xNear = Math.min(...d.frames);
  const rearEnd = yRear + 10;                        // 背架底後端 (含調整座底板)
  const entries = [
    { key: 'side', name: '側向進叉 (沿模板寬度方向，貨叉穿過各背架底橫桿)', dmm: (cg.x + 5) * 10, depth: W * 10, forkMin: (xFar + 15) * 10,
      note: `貨叉自模板側邊插入，須穿過最遠一支背架 (距近側 ${n2(xFar, 1)} cm)；貨叉間距宜跨前、後調整座之間 (y = ${n2(yFront + 15, 0)}~${n2(yRear - 15, 0)} cm)，重心 y = ${n2(cg.y, 1)} cm 須落在兩貨叉之間。` },
    { key: 'rear', name: '背面進叉 (垂直牆面，貨叉自背架後方插入)', dmm: (rearEnd - cg.y) * 10, depth: rearEnd * 10, forkMin: (rearEnd - cg.y + 30) * 10,
      note: `貨叉沿背架底橫桿插入，貨叉間距須等於背架中心間距 ${nF > 1 ? n2(d.frames[1] - d.frames[0], 1) : '-'} cm (一般貨叉可調間距不足時須加裝吊運橫梁)；重心距貨叉根部 ${n2(rearEnd - cg.y, 1)} cm，荷重中心大，折減多。` },
  ];
  entries.forEach((e) => {
    e.list = FORKLIFTS.map((f) => { const Qe = f.Q * (f.a + f.c) / (f.a + Math.max(e.dmm, f.c)); return { ...f, Qe, ok: Qe >= need }; });
    e.pick = e.list.find((f) => f.ok) || null;
    e.fork = FORK_LEN.find((L) => L >= e.forkMin) || null;
  });
  const best = entries.filter((e) => e.pick).sort((a, b) => a.pick.Q - b.pick.Q || a.dmm - b.dmm)[0] || null;

  // ---------- 傾倒分析 ----------
  const rho = 1.225, Cf = +mv.Cf || 1.5, A = W / 100 * Hply / 100, zW = Hply / 2;
  const slope = (+mv.slope || 0) / 100, ah = +mv.ah || 0, FSreq = +mv.fsOT || 1.5, mu = +mv.mu || 0.3;
  const yC = mv.cwY > 0 ? +mv.cwY : yRear - 15, zC = zF(0) + 15; // 配重塊位置：預設置於後調整座前方之背架底橫桿上
  const wind = (V) => { const q0 = 0.5 * rho * V * V / G; return { V, q: q0, F: q0 * Cf * A }; };
  const cases0 = [
    { key: 'wf', st: '作業中 (移模/組立)', dir: 'front', ...wind(+mv.Vwork || 0), a: ah },
    { key: 'wb', st: '作業中 (移模/組立)', dir: 'back', ...wind(+mv.Vwork || 0), a: ah },
    { key: 'sf', st: '停置 (未錨定)', dir: 'front', ...wind(+mv.Vstore || 0), a: 0 },
    { key: 'sb', st: '停置 (未錨定)', dir: 'back', ...wind(+mv.Vstore || 0), a: 0 },
  ];
  const evalCase = (c, Wc) => {
    const arm = c.dir === 'front' ? cg.y - yFront : yRear - cg.y;     // 自重抵抗力臂 (cm)
    const armC = c.dir === 'front' ? yC - yFront : yRear - yC;
    const Mot = (c.F * zW + c.a * Wt * cg.z + slope * Wt * cg.z + c.a * Wc * zC + slope * Wc * zC) / 100;
    const Mr = (Wt * arm + Wc * armC) / 100;
    const H = c.F + (c.a + slope) * (Wt + Wc), Fr = mu * (Wt + Wc);
    return { ...c, arm, armC, Mot, Mr, FS: Mot > 0 ? Mr / Mot : Infinity, ok: Mot <= 0 || Mr / Mot >= FSreq, H, Fr, FSs: H > 0 ? Fr / H : Infinity };
  };
  const base = cases0.map((c) => evalCase(c, 0));
  // 所需配重 (向前傾倒控制：配重置於後方，力臂 yC − y前)
  let Wreq = 0;
  base.forEach((c) => {
    const armC = c.dir === 'front' ? yC - yFront : yRear - yC;
    const k = armC / 100 - FSreq * (c.a + slope) * zC / 100;         // 每 kg 配重增加之淨抵抗
    const lack = FSreq * c.Mot - c.Mr;
    if (lack > 0 && k > 0) Wreq = Math.max(Wreq, lack / k);
  });
  const wB = +mv.cwBlock || 500;
  const nBlk = Wreq > 0 ? Math.ceil(Wreq / wB) : 0;
  const nPerFrame = nBlk ? Math.ceil(nBlk / nF) : 0;
  const Wc = nPerFrame * nF * wB;
  const cases = cases0.map((c) => evalCase(c, Wc));
  const otOk = cases.every((c) => c.ok);
  const unresolved = base.some((c) => { const armC = c.dir === 'front' ? yC - yFront : yRear - yC; return FSreq * c.Mot - c.Mr > 0 && armC / 100 - FSreq * (c.a + slope) * zC / 100 <= 0; });
  // 堆高機貨叉上之側向穩定 (側向進叉：繞貨叉外緣；容許側向加速度 = 半貨叉間距 / 重心高)
  const forkHalf = Math.max(5, ((yRear - 15) - (yFront + 15)) / 2);
  const latAllow = forkHalf / Math.max(1, cg.z);
  return { mv, rows, Wt, exW, cg, fcg, yFront, yRear, rearEnd, Hply, Htop, need, sfL, der, entries, best, A, Cf, zW, slope, ah, FSreq, mu, yC, zC, base, cases, Wreq, wB, nBlk, nPerFrame, Wc, otOk, unresolved, latAllow, excl, tc, zF, yF };
}

// ---------- 示意圖：側視 (剖面) 重心、傾倒支點、風力、配重塊 ----------
function moveFigure(d, m) {
  const geo = d.geo, Wd = 560, Ht = 430;
  const ymax = m.rearEnd + 60, zmax = m.Htop + 40;
  const s = Math.min((Wd - 150) / ymax, (Ht - 50) / zmax);
  const X = (y) => 110 + y * s, Y = (z) => Ht - 30 - z * s;
 const o = ['<style>.mvf text{paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round}</style><g class="mvf">'];
  o.push(`<line x1="20" y1="${Y(0)}" x2="${Wd - 10}" y2="${Y(0)}" class="ax"/>`);
  o.push(`<rect x="${X(0)}" y="${Y(m.Hply)}" width="${Math.max(2, 1.8 * s)}" height="${m.Hply * s}" fill="#d97706"/>`);
  d.tbs.forEach((z) => o.push(`<rect x="${X(1.8)}" y="${Y(z + 2.5)}" width="${13.5 * s}" height="${5 * s}" fill="#64748b"/>`));
  const P = (n) => [X(m.yF(geo.N[n][0])), Y(m.zF(geo.N[n][1]))];
  geo.members.forEach((mb) => { const a = P(mb.a), b = P(mb.b); o.push(`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="mb" stroke-width="1.6"/>`); });
  o.push(`<line x1="${X(m.yF(0))}" y1="${Y(m.zF(0))}" x2="${X(m.yF(0))}" y2="${Y(m.zF(geo.zTop))}" class="mb" stroke-width="2.4"/>`);
  [m.yFront, m.yRear].forEach((y, i) => o.push(`<path d="M${X(y)} ${Y(0)} l-6 9 h12 z" fill="#111"/><text x="${X(y)}" y="${Y(0) + 22}" text-anchor="middle">${i ? '後支點' : '前支點'}</text>`));
  if (m.Wc > 0) o.push(`<rect x="${X(m.yC) - 14}" y="${Y(m.zC) - 12}" width="28" height="18" fill="#94a3b8" stroke="#111"/><text x="${X(m.yC)}" y="${Y(m.zC) - 16}" text-anchor="middle">配重 ${n2(m.Wc, 0)} kg</text>`);
  const gx = X(m.cg.y), gy = Y(m.cg.z);
  o.push(`<circle cx="${gx}" cy="${gy}" r="7" fill="#fff" stroke="#b91c1c" stroke-width="2"/><path d="M${gx} ${gy - 7} A7 7 0 0 1 ${gx + 7} ${gy} L${gx} ${gy} Z M${gx} ${gy + 7} A7 7 0 0 1 ${gx - 7} ${gy} L${gx} ${gy} Z" fill="#b91c1c"/>`);
  o.push(`<line x1="${gx}" y1="${gy + 8}" x2="${gx}" y2="${Y(0)}" stroke="#b91c1c" stroke-dasharray="4 3"/><text x="${gx + 12}" y="${gy - 6}" fill="#b91c1c" style="fill:#b91c1c;font-weight:bold">G (y=${n2(m.cg.y, 1)}, z=${n2(m.cg.z, 1)} cm)</text><text x="${gx + 12}" y="${gy + 9}" style="fill:#b91c1c">W = ${n2(m.Wt, 0)} kg</text>`);
  const wz = Y(m.zW);
  o.push(`<line x1="20" y1="${wz}" x2="${X(0) - 6}" y2="${wz}" class="ar" stroke-width="2"/><path d="M${X(0) - 6} ${wz} l-9 -5 v10 z" fill="#c2410c"/><text x="18" y="${wz + 16}" style="fill:#c2410c">風力 Fw (高 ${n2(m.zW, 0)})</text>`);
  o.push(`<line x1="${X(0) - 60}" y1="${Y(0)}" x2="${X(0) - 60}" y2="${Y(m.Hply)}" stroke="#555" stroke-width=".8"/><text x="${X(0) - 64}" y="${Y(m.Hply) + 12}" text-anchor="end">H=${n2(m.Hply, 0)}</text>`);
  o.push(`<line x1="${X(0)}" y1="${Y(0) + 32}" x2="${X(m.yRear)}" y2="${Y(0) + 32}" stroke="#555" stroke-width=".8"/><text x="${X(m.yRear / 2)}" y="${Y(0) + 28}" text-anchor="middle">${n2(m.yRear, 1)}</text>`);
  o.push(`<text x="${X(0) - 4}" y="${Y(m.Hply) - 6}" text-anchor="end">六分板面 (y=0)</text>`);
  o.push('</g>');
  return svgBox(Wd, Ht, o.join(''));
}

// ---------- 計算書章節 ----------
function movePages(d, m, editable) {
  const p = d.p, P = p.project, mv = m.mv;
  const head = (t) => `<div class="rh"><span>DESIGN CALCULATION SHEET</span><span>${esc(P.name || '')}</span></div><h2>${t}</h2>`;
  const pages = [];
  const tr = m.rows.map((r) => `<tr${r.inc ? '' : ' style="color:#9ca3af"'}><td class="l">${esc(r.name)}</td><td class="l">${esc(r.spec)}</td><td>${n2(r.n, r.n % 1 ? 1 : 0)}</td><td>${n2(r.w)}</td><td>${n2(r.wt, 1)}</td><td>${n2(r.y, 1)}</td><td>${n2(r.z, 1)}</td><td>${r.inc ? n2(r.wt * r.y / 100, 1) : '-'}</td><td>${r.inc ? n2(r.wt * r.z / 100, 1) : '-'}</td><td>${editable ? `<input type="checkbox" data-mvx="${r.id}" ${r.inc ? 'checked' : ''} style="width:auto">` : (r.inc ? '計入' : '不計')}</td></tr>`).join('');
  const sWy = m.rows.filter((r) => r.inc).reduce((s, r) => s + r.wt * r.y, 0) + m.exW * m.fcg.y, sWz = m.rows.filter((r) => r.inc).reduce((s, r) => s + r.wt * r.z, 0) + m.exW * m.fcg.z;
  pages.push(head('八、移模安全評估') + `<p>本章評估單片單面牆模 (W=${p.wall.panelWidth / 100} m × 模板高 ${n2(m.Hply / 100)} m，${COMBOS[d.comboKey].label}，背架 ${d.frames.length} 支) 整片移模時之重量、重心、堆高機選用、配重塊與傾倒安全。預埋件留置於混凝土、壓梁於移模前拆除，均不計入移動重量${editable ? '；可於右欄勾選調整計入品項' : ''}。</p>
  <h3>8-1 單面牆重量 (每片)</h3>
  <p class="sm">座標：y = 距六分板面 (往背架後方為正)，z = 距模板底 (停置時調整座伸出至模板底離地，以模板底為地面，偏保守)。</p>
  <table class="t sm"><tr><th>品名</th><th>規格</th><th>數量</th><th>單重 (kg)</th><th>重量 W (kg)</th><th>y (cm)</th><th>z (cm)</th><th>W·y (kg·m)</th><th>W·z (kg·m)</th><th>計入</th></tr>${tr}
  ${m.exW ? `<tr><td class="l">其他附加重量</td><td class="l">置於背架重心</td><td>1</td><td>${n2(m.exW)}</td><td>${n2(m.exW, 1)}</td><td>${n2(m.fcg.y, 1)}</td><td>${n2(m.fcg.z, 1)}</td><td>${n2(m.exW * m.fcg.y / 100, 1)}</td><td>${n2(m.exW * m.fcg.z / 100, 1)}</td><td>計入</td></tr>` : ''}
  <tr><td colspan="4" class="tc"><b>合計</b></td><td><b>${n2(m.Wt, 1)}</b></td><td></td><td></td><td><b>${n2(sWy / 100, 1)}</b></td><td><b>${n2(sWz / 100, 1)}</b></td><td></td></tr></table>
  <div class="eq">單片單面牆移動重量 W = ΣWi = <b>${n2(m.Wt, 1)} kg (${n2(m.Wt / 1000, 3)} t)</b></div>
  <h3>8-2 重心位置評估</h3>
  <div class="eq">y<sub>G</sub> = ΣWi·yi / ΣWi = ${n2(sWy / 100, 1)} / ${n2(m.Wt, 1)} = <b>${n2(m.cg.y, 1)} cm</b> (距六分板面)<br>z<sub>G</sub> = ΣWi·zi / ΣWi = ${n2(sWz / 100, 1)} / ${n2(m.Wt, 1)} = <b>${n2(m.cg.z, 1)} cm</b> (距模板底)<br>x<sub>G</sub> = <b>${n2(m.cg.x, 1)} cm</b> (距模板左緣；模板寬 ${p.wall.panelWidth} cm，背架對稱配置)</div>
  <p>前支點 (前調整座) y = ${n2(m.yFront, 1)} cm、後支點 (後調整座) y = ${n2(m.yRear, 1)} cm；重心位於前支點後方 <b>${n2(m.cg.y - m.yFront, 1)} cm</b>、後支點前方 ${n2(m.yRear - m.cg.y, 1)} cm，重心高 / 前側抵抗力臂 = ${n2(m.cg.z / Math.max(0.1, m.cg.y - m.yFront), 1)}，${m.cg.y - m.yFront < m.cg.z / 4 ? '重心偏向模板面且高，<b class="ng">向前 (模板面方向) 傾倒為控制方向</b>' : '重心位置尚可'}。模板總高約 ${n2(m.Htop / 100)} m。</p>
  ${moveFigure(d, m)}`);

  const fl = m.entries.map((e) => `<h3>${esc(e.name)}</h3><p class="sm">${esc(e.note)}</p>
  <div class="eq">荷重中心距 d = ${n2(e.dmm, 0)} mm；所需有效荷重 = W × 安全係數 ÷ 折減 = ${n2(m.Wt, 0)} × ${m.sfL} ÷ ${m.der} = <b>${n2(m.need, 0)} kg</b><br>有效荷重 Q<sub>e</sub> = Q × (a + c) ÷ (a + d)　(a：前輪軸中心至貨叉垂直面，c：額定荷重中心)</div>
  <table class="t sm"><tr><th>額定荷重 Q (kg)</th><th>c (mm)</th><th>a (mm)</th><th>有效荷重 Qe (kg)</th><th>結果</th></tr>${e.list.map((f) => `<tr${e.pick && f.Q === e.pick.Q ? ' style="background:#fef3c7"' : ''}><td>${n2(f.Q, 0)}</td><td>${f.c}</td><td>${f.a}</td><td>${n2(f.Qe, 0)}</td><td>${OK(f.ok)}</td></tr>`).join('')}</table>
  <p>建議：${e.pick ? `<b>${n2(e.pick.Q / 1000, 1)} t 級以上</b>平衡重式堆高機` : '<b class="ng">一般堆高機無法承載，請改用吊車吊運</b>'}；貨叉長度 ≧ ${n2(e.forkMin, 0)} mm ${e.fork ? `→ 選用 <b>${e.fork} mm</b> 貨叉` : '→ <b class="ng">超過標準貨叉 2440 mm，須加裝延伸套叉</b>'}。</p>`).join('');
  pages.push(head('8-3 移模機具：堆高機之建議') + `<p>堆高機額定荷重係指荷重中心距 c 時之能力；單面牆模之重心距貨叉根部較遠，須依荷重中心距折減。下表 a、c 為一般平衡重式堆高機規格約值，實際應以原廠荷重曲線 (含桅桿高度、側移器等附屬裝置) 為準。</p>${fl}
  <div class="eq">綜合建議：${m.best ? `採 <b>${esc(m.best.name.split(' (')[0])}</b>，使用 <b>${n2(m.best.pick.Q / 1000, 1)} t 級以上</b>堆高機${m.best.fork ? `、${m.best.fork} mm 貨叉` : '、加裝延伸套叉'}。` : '<b class="ng">兩種進叉方式皆超出一般堆高機能力，建議以吊車經吊點吊運。</b>'}</div>
  <p>移模作業注意：(1) 貨叉舉升離地 ≦ 30 cm 低速行駛，桅桿後傾，嚴禁急煞與急轉；(2) 單面牆模須以綁帶或鏈條固定於貨叉架，避免於貨叉上傾倒 (側向進叉時，貨叉間距 ${n2(m.latAllow * m.cg.z * 2, 0)} cm、重心高 ${n2(m.cg.z, 0)} cm，未綁固時容許側向加速度僅 ${n2(m.latAllow, 2)} g)；(3) 模板總高 ${n2(m.Htop / 100)} m，駕駛視線受阻，須有專人指揮；(4) 風速超過 ${mv.Vwork} m/s 時應停止移模；(5) 移模前確認預埋螺桿、壓梁已全部拆除，施工平台上無人員及材料。</p>`);

  const ct = (c) => `<tr><td>${esc(c.st)}</td><td>${c.dir === 'front' ? '向前 (模板面方向)' : '向後 (背架方向)'}</td><td>${n2(c.V, 0)}</td><td>${n2(c.F, 1)}</td><td>${n2(c.Mot, 1)}</td><td>${n2(c.Mr, 1)}</td><td>${n2(c.FS, 2)}</td><td>${OK(c.ok)}</td><td>${n2(c.FSs, 2)}</td></tr>`;
  const thead = `<tr><th>狀態</th><th>傾倒方向</th><th>風速 (m/s)</th><th>風力 Fw (kg)</th><th>傾倒力矩 (kg·m)</th><th>抵抗力矩 (kg·m)</th><th>FS 傾倒</th><th>結果 (≧${m.FSreq})</th><th>FS 滑動</th></tr>`;
  const c0 = m.base[0];
  pages.push(head('8-4 傾倒分析 / 8-5 配重塊安全計算') + `<h3>8-4 傾倒分析 (單面牆模未錨定自立時)</h3>
  <div class="eq">風壓 q = ½ρV² = ½ × ${1.225} × V² (N/m²) ÷ 9.81；風力 Fw = q × Cf × A，Cf = ${m.Cf}，受風面積 A = ${n2(p.wall.panelWidth / 100)} × ${n2(m.Hply / 100)} = ${n2(m.A)} m²，作用高度 ${n2(m.zW / 100)} m<br>
  作業中風速 ${mv.Vwork} m/s：q = ${n2(m.base[0].q, 2)} kg/m²，Fw = ${n2(m.base[0].F, 1)} kg；停置風速 ${mv.Vstore} m/s：q = ${n2(m.base[2].q, 2)} kg/m²，Fw = ${n2(m.base[2].F, 1)} kg<br>
  作業中另計水平慣性力 ${m.ah}W (移模輪推移、堆高機起停)；地坪坡度 ${n2(m.slope * 100, 1)}% (重量水平分量 = W × 坡度)</div>
  <div class="eq">傾倒力矩 M<sub>ot</sub> = Fw × ${n2(m.zW / 100)} + (a<sub>h</sub> + 坡度) × W × z<sub>G</sub><br>抵抗力矩 M<sub>r</sub> = W × (y<sub>G</sub> − y<sub>前</sub>) (向前)；W × (y<sub>後</sub> − y<sub>G</sub>) (向後)；FS = M<sub>r</sub> / M<sub>ot</sub> ≧ ${m.FSreq}<br>
  例：作業中向前 M<sub>ot</sub> = ${n2(c0.F, 1)} × ${n2(m.zW / 100)} + (${m.ah} + ${n2(m.slope, 3)}) × ${n2(m.Wt, 0)} × ${n2(m.cg.z / 100)} = ${n2(c0.Mot, 1)} kg·m；M<sub>r</sub> = ${n2(m.Wt, 0)} × ${n2(c0.arm / 100, 3)} = ${n2(c0.Mr, 1)} kg·m；FS = ${n2(c0.FS, 2)}</div>
  <p><b>(a) 無配重</b></p><table class="t sm">${thead}${m.base.map(ct).join('')}</table>
  <h3>8-5 配重塊安全計算</h3>
  <div class="eq">配重塊置於背架底橫桿上 (後調整座前方)，y<sub>c</sub> = ${n2(m.yC, 1)} cm、高 ${n2(m.zC, 1)} cm；向前傾倒抵抗力臂 = ${n2(m.yC - m.yFront, 1)} cm<br>
  所需配重 Wc = max【(FS × M<sub>ot</sub> − M<sub>r</sub>) ÷ (力臂 − FS × (a<sub>h</sub> + 坡度) × z<sub>c</sub>)】 = <b>${n2(m.Wreq, 0)} kg/片</b><br>
  配重塊單重 ${n2(m.wB, 0)} kg ⇒ ${m.nBlk ? `需 ${m.nBlk} 塊，平均分配於 ${d.frames.length} 支背架：每支背架 <b>${m.nPerFrame} 塊</b>，每片合計 <b>${n2(m.Wc, 0)} kg</b>` : '<b>不需配重</b>'}</div>
  ${m.Wc > 0 ? `<p><b>(b) 加配重 ${n2(m.Wc, 0)} kg 後</b></p><table class="t sm">${thead}${m.cases.map(ct).join('')}</table>` : ''}
  ${m.cases.some((c) => c.FSs < 1.5) ? `<p class="warn">滑動安全係數 ${n2(Math.min(...m.cases.map((c) => c.FSs)), 2)} &lt; 1.5 (μ = ${m.mu})：停置時須於調整座底設止滑墊、楔塊或以預埋件錨定。</p>` : ''}
  ${m.unresolved ? '<p class="warn">部分狀態無法以背架後方配重滿足 (配重力臂不足)，須以斜撐、拉索或預埋件錨定。</p>' : ''}
  <div class="eq">結論：${m.otOk ? `${m.Wc > 0 ? `每片配重 ${n2(m.Wc, 0)} kg (每支背架 ${m.nPerFrame} 塊 × ${n2(m.wB, 0)} kg) 後，` : ''}各狀態傾倒安全係數均 ≧ ${m.FSreq} ${OK(true)}` : `<b class="ng">仍有狀態未達 FS ${m.FSreq}</b>，請錨定或放倒存放 ${OK(false)}`}</div>
  <p>注意：(1) 配重塊須以螺栓或鋼索固定於背架，不可僅置放；(2) 配重塊重量須計入地坪承載及堆高機/吊車荷重 (吊運前應卸除)；(3) 停置風速採 ${mv.Vstore} m/s，颱風警報期間應將模板放倒或以預埋件錨定；(4) 滑動安全係數以摩擦係數 μ = ${m.mu} 計，FS 滑動 &lt; 1.5 時須於調整座底設止滑或錨定。</p>`);
  return pages;
}

/** 狀態列用：移模檢核摘要 */
function moveChips(m) {
  return `<span class="chip ${m.otOk ? 'ok' : 'ng'}" data-mvtab="1" style="cursor:pointer" title="移模/傾倒分析">傾倒 ${m.otOk ? 'OK' : 'NG'}${m.Wc ? ` (配重 ${n2(m.Wc, 0)} kg/片)` : ''}</span>`;
}

if (typeof module !== 'undefined') module.exports = { moveAnalysis, movePages, FORKLIFTS };
