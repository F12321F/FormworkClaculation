/* 三角背架單面牆模 — 側壓力、配置自動設計與各項檢核
 * 單位：cm、kgf、kgf/cm2；側壓力另以 t/m2、kN/m2 表示
 */
'use strict';

const r2 = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const okng = (b) => (b ? 'OK' : 'NG');

// ======================= 側壓力 =======================
function lateralPressure(p) {
  const L = p.load, H = p.wall.pourHeight / 100; // m
  const gamma = L.gamma; // t/m3
  if (p.wall.concrete === 'SCC') {
    const head = (L.sccHead || p.wall.pourHeight) / 100;
    const Pt = r2(gamma * head, 2);
    return { type: 'SCC', formula: 'P = B × H', Pt, PkN: r2(Pt * G, 2), head, hmax: head, Hpour: H, gamma };
  }
  const T = L.T, R = L.R;
  // ACI 347R-14 §4.2.2.1：
  //  case A：R < 2.1 m/h 且澆置高度 ≤ 4.2 m      → P = Cw·Cc[7.2 + 785R/(T+17.8)]
  //  case B：R < 2.1 m/h 且澆置高度 > 4.2 m，或 2.1 ≤ R ≤ 4.5 m/h → P = Cw·Cc[7.2 + 1156/(T+17.8) + 244R/(T+17.8)]
  //  case C：R > 4.5 m/h → 液壓 P = ρgh
  //  A、B 均須 30Cw ≤ P ≤ ρgh
  const Pmin = 30 * L.Cw; // kPa
  const Pmax = gamma * G * H; // kN/m2 (ρgh)
  let cs, raw, formula;
  if (R > 4.5) { cs = 'C'; raw = Pmax; formula = 'P = ρgh (R > 4.5 m/hr，以液壓計)'; }
  else if (R < 2.1 && H <= 4.2) { cs = 'A'; raw = L.Cw * L.Cc * (7.2 + 785 * R / (T + 17.8)); formula = 'P = Cw·Cc【7.2 + 785R/(T+17.8)】'; }
  else { cs = 'B'; raw = L.Cw * L.Cc * (7.2 + 1156 / (T + 17.8) + 244 * R / (T + 17.8)); formula = 'P = Cw·Cc【7.2 + 1156/(T+17.8) + 244R/(T+17.8)】'; }
  const PkN0 = r2(raw, 2);
  let PkN = PkN0, govern = cs === 'C' ? '液壓' : '公式值';
  if (cs !== 'C') {
    if (PkN < Pmin) { PkN = Pmin; govern = 'Pmin=30Cw'; }
    if (PkN > Pmax) { PkN = r2(Pmax, 2); govern = 'Pmax=ρgh'; }
  }
  const Pt = r2(PkN / G, 2);
  return { type: 'RC', case: cs, formula, PkN0, PkN, Pt, Pmin, Pmax: r2(Pmax, 2), govern, hmax: r2(Pt / gamma, 2), Hpour: H, gamma, T, R, Cw: L.Cw, Cc: L.Cc, TF: r2(32 + 9 / 5 * T, 1) };
}
/** z：自澆置底面起算高度 (cm)，回傳 kgf/cm2 */
function pressureAt(pr, z, Hcm) {
  if (z < 0 || z > Hcm) return 0;
  const depth = (Hcm - z) / 100; // m
  const t = Math.min(pr.gamma * depth, pr.Pt); // t/m2
  return t * 0.1;
}

// ======================= 背架幾何 =======================
/** 依計算書 SAP2000 模型 (H6100@1700-New02F) 建立節點座標；原點=背架前柱底 */
function frameGeometry(comboKey) {
  const c = COMBOS[comboKey];
  const z0 = c.lower ? 151 : 0;
  // 節點座標同 SAP2000 模型 (H6000@850 / H6100@1700-New02F，2026-11-26 校正)
  const zTop = z0 + 399 + (c.upper ? 75 : 0);
  const zDiag = z0 + 371.3, zMid = z0 + 166.5;
  const N = {};
  if (c.lower) {
    N.A = [0, 0]; N.B = [52.1, 0]; N.C = [265, 0]; N.D = [0, 32];
  }
  N.E = [0, z0]; N.F = [52.1, z0]; N.Gn = [188, z0]; N.H = [0, z0 + 32];
  N.I = [0, zMid]; N.J = [103.2, zMid]; N.K = [0, zDiag];
  const zP = zTop - 90;
  N.P1 = [0, zP]; N.P2 = [80, zP]; N.P3 = [80, zP + 120];
  N.T = [0, zTop];
  const members = [];
  const m = (a, b, sec, name, role) => members.push({ a, b, sec, name, role });
  // 角撐鋼板：同 SAP 以平面應力三角板 (t=2cm) 模擬，不做鋼構檢核
  const plates = [];
  if (c.lower) {
    m('A', 'B', 'REC125', '下層底橫桿(前)', 'beam');
    m('B', 'C', 'REC125', '下層底橫桿', 'beam');
    plates.push({ n: ['B', 'A', 'D'], t: 2, name: '下層角撐板' });
    m('B', 'Gn', 'REC125', '下層斜撐', 'brace');
    m('Gn', 'C', 'DC125', '下層外斜桿', 'outer');
  }
  m('E', 'F', 'REC125', '中層底橫桿(前)', 'beam');
  m('F', 'Gn', 'REC125', '中層底橫桿', 'beam');
  plates.push({ n: ['F', 'E', 'H'], t: 2, name: '中層角撐板' });
  m('F', 'J', 'REC125', '中層斜撐', 'brace');
  m('I', 'J', 'REC125', '中層中橫桿', 'beam');
  m('J', 'Gn', 'DC125', '中層外斜桿(下)', 'outer');
  m('K', 'J', 'DC125', '中層外斜桿(上)', 'outer');
  m('P1', 'P2', 'SQ60', '施工平台架', 'platform');
  m('P2', 'P3', 'PIPE48', '平台立桿', 'post');
  const support = c.lower ? { pin: 'A', roller: 'C' } : { pin: 'E', roller: 'Gn' };
  return { combo: c, N, members, plates, zTop, zP, support, base: c.base, splices: [c.lower ? z0 : null, z0 + 399].filter((v) => v !== null && v < zTop) };
}

// AISC-ASD89 容許壓應力
function Fa_asd(Fy, E, KLr) {
  const Cc = Math.sqrt(2 * Math.PI ** 2 * E / Fy);
  if (KLr <= Cc) {
    const rr = KLr / Cc, FS = 5 / 3 + 3 * rr / 8 - rr ** 3 / 8;
    return (1 - rr * rr / 2) * Fy / FS;
  }
  return 12 * Math.PI ** 2 * E / (23 * KLr * KLr);
}

/** 背架 2D 構架分析
 * wLat(z)：作用於前柱之側向線載重 (kgf/cm)，wLive：平台活載 (kgf/cm) */
function analyzeFrame(geo, wLatFn, wLive) {
  const fr = new Frame2D();
  const id = {};
  // 前柱節點：所有 x=0 之主節點 + 細分
  const colKeys = Object.keys(geo.N).filter((k) => geo.N[k][0] === 0);
  const colZs = [...new Set(colKeys.map((k) => geo.N[k][1]))].sort((a, b) => a - b);
  const fineZ = [];
  for (let k = 0; k < colZs.length - 1; k++) {
    const a = colZs[k], b = colZs[k + 1], n = Math.max(1, Math.ceil((b - a) / 5));
    for (let t = 0; t < n; t++) fineZ.push(a + (b - a) * t / n);
  }
  fineZ.push(colZs[colZs.length - 1]);
  const colIds = fineZ.map((z) => fr.addNode(0, z, 'col'));
  colKeys.forEach((k) => { id[k] = colIds[fineZ.findIndex((z) => Math.abs(z - geo.N[k][1]) < 1e-6)]; });
  Object.keys(geo.N).forEach((k) => { if (id[k] === undefined) id[k] = fr.addNode(geo.N[k][0], geo.N[k][1], k); });
  // 前柱桿件 (以主節點分段為設計構件)
  const groups = [];
  for (let k = 0; k < colZs.length - 1; k++) {
    groups.push({ name: `前柱 z=${r2(colZs[k], 1)}~${r2(colZs[k + 1], 1)}`, sec: 'DC150', L: colZs[k + 1] - colZs[k], elems: [], role: 'column', z1: colZs[k], z2: colZs[k + 1] });
  }
  for (let k = 0; k < fineZ.length - 1; k++) {
    const zm = (fineZ[k] + fineZ[k + 1]) / 2;
    const g = colZs.findIndex((z, t) => zm > z && zm < colZs[t + 1]);
    const w = wLatFn(zm);
    const e = fr.addElem(colIds[k], colIds[k + 1], SECTIONS.DC150, g, { qx: w, qy: 0 });
    groups[g].elems.push(e);
  }
  // 其他桿件 (細分 4 段以取得彎矩圖)
  geo.members.forEach((mb) => {
    const a = geo.N[mb.a], b = geo.N[mb.b];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const gi = groups.push({ name: mb.name, sec: mb.sec, L, elems: [], role: mb.role, a: mb.a, b: mb.b }) - 1;
    const nseg = 4;
    let prev = id[mb.a];
    for (let t = 1; t <= nseg; t++) {
      const nx = t === nseg ? id[mb.b] : fr.addNode(a[0] + (b[0] - a[0]) * t / nseg, a[1] + (b[1] - a[1]) * t / nseg, 'sub');
      const q = mb.role === 'platform' ? { qx: 0, qy: -wLive } : { qx: 0, qy: 0 };
      groups[gi].elems.push(fr.addElem(prev, nx, SECTIONS[mb.sec], gi, q));
      prev = nx;
    }
  });
  (geo.plates || []).forEach((pl) => fr.addTri(id[pl.n[0]], id[pl.n[1]], id[pl.n[2]], pl.t, SECTIONS.DC150.E, 0.3));
  fr.fix(id[geo.support.pin], [0, 1]);
  fr.fix(id[geo.support.roller], [1]);
  fr.solve();
  // 構件檢核 (ASD89 PMM 簡化：fa/Fa + fb/Fb；壓力時含放大係數)
  const res = groups.map((g, gi) => {
    const s = SECTIONS[g.sec];
    let N = 0, M = 0, V = 0, ratio = 0;
    const r = Math.sqrt(s.I / s.A), KLr = g.L / r;
    const Fa = Fa_asd(s.Fy, s.E, KLr), Fb = 0.66 * s.Fy, Ft = 0.6 * s.Fy; // 斷面均屬結實斷面 (SAP2000 AISC-ASD89：Compact → Fb=0.66Fy)
    const Fe = 12 * Math.PI ** 2 * s.E / (23 * KLr * KLr);
    g.elems.forEach((e) => {
      const f = fr.forces[e];
      const n = f.Nmax, mm = f.Mmax;
      const fa = Math.abs(n) / s.A, fb = mm / s.Z;
      let rt;
      if (n < 0) { const amp = fa / Fe < 0.95 ? 1 / (1 - fa / Fe) : 20; rt = fa / Fa > 0.15 ? fa / Fa + fb * amp / Fb : fa / Fa + fb / Fb; } else rt = fa / Ft + fb / Fb;
      if (rt > ratio) { ratio = rt; N = n; M = mm; }
      V = Math.max(V, f.V);
    });
    return { ...g, id: gi + 1, N, M, V, ratio, KLr, Fa, Fb, r };
  });
  // 位移
  let dmax = 0, dNode = null;
  fr.nodes.forEach((n, k) => { const d = Math.hypot(fr.U[k * 3], fr.U[k * 3 + 1]); if (d > dmax) { dmax = d; dNode = k; } });
  const Rp = fr.react(id[geo.support.pin]), Rr = fr.react(id[geo.support.roller]);
  return { fr, id, groups: res, dmax, dNode, Rpin: Rp, Rroller: Rr, colIds, fineZ };
}

// ======================= Top Beam 配置 =======================
function plyCheck(p, w_kgcm2, L) {
  const P = p.ply, b = 100;
  const Z = b * P.t ** 2 / 6, I = b * P.t ** 3 / 12, A = b * P.t;
  const w = w_kgcm2 * b; // kgf/cm (寬1m)
  const M = w * L * L / 8, fb = M / Z;
  const W = w * L, fv = 0.5 * W / A;
  const d = w * L ** 4 / (128 * P.E * I);
  return { b, Z, I, A, w, L, M, fb, W, fv, d, okB: fb <= P.Fb, okV: fv <= P.Fv, okD: d <= P.defLimit, ok: fb <= P.Fb && fv <= P.Fv && d <= P.defLimit };
}

/** Top Beam 連續梁分析：w (kgf/cm 沿梁長)；frames：背架位置 (cm，自模板左緣) */
function tbAnalyze(p, w, frames, len, offset) {
  const sec = { A: p.tb.A, I: p.tb.I, E: p.tb.E };
  const supports = frames.map((x) => ({ x: x - offset, type: 'pin' }));
  return analyzeBeam(len, sec, supports, [{ x1: 0, x2: len, w }], { seg: 5 });
}
function tbCheck(p, res, frames) {
  const T = p.tb;
  const MkN = res.Mmax * G / 1e5; // kgf·cm → kN·m
  const VkN = res.Vmax * G / 1000;
  const fb = res.Mmax / T.Z, fv = res.Vmax / T.A;
  const spans = frames.slice(1).map((x, k) => x - frames[k]);
  const Lspan = spans.length ? Math.max(...spans) : 100;
  const dAllow = Lspan / T.defRatio;
  return { MkN, VkN, fb, fv, Lspan, dAllow, d: res.dmax, okM: MkN <= T.Ma && fb <= T.Fb, okV: VkN <= T.Va && fv <= T.Fv, okD: res.dmax <= dAllow, get ok() { return this.okM && this.okV && this.okD; } };
}

function tbLength(p) { return p.wall.panelWidth === 305 ? 300 : 240; }

/** 六分板接縫高程 (距模板底 cm)：六分板 (2440×1220，W305 用 3050×1525) 自模板頂往下整片排列，餘料在底部 */
function plySheetH(p) { return p.wall.panelWidth === 305 ? 152.5 : 122; }
function plyJoints(p) {
  const Hply = p.wall.pourHeight + p.wall.plyExt, sh = plySheetH(p), js = [];
  for (let y = Hply - sh; y > p.tb.botEdge + 5; y -= sh) js.push(r2(y, 1));
  return js.sort((a, b) => a - b);
}
/** Top Beam 配置限制 (使用者 2026-11-27)：Top Beam 須以夾具鎖於背架立柱前緣
 *  (1) 最下一支只能自「前下調銜接板 L 型」開始 (L 型板下彎腳底以上)；
 *  (2) 須閃過背架接合 (螺絲、封板) 及施工平台架位置。回傳距模板底 (cm)：{minY, zones:[[lo,hi,名稱]]} (Top Beam 中心不可落於 zones) */
const TB_LIMIT = { plateTopZ: -5, legDrop: 8.5, half: 2.5, spliceClr: 2 + 2.5, platClr: 7.5 / 2 + 2.5 }; // 下彎腳：頂板 1 + 可夾區 7.5；封板上下共 2cm (各閃 2cm)；平台架高 7.5cm
function tbLimits(p, comboKey) {
  const geo = frameGeometry(comboKey), off = p.wall.plyExt + 3, L = TB_LIMIT; // 背架座標 → 距模板底
  const minY = r2(off + L.plateTopZ - L.legDrop + L.half, 1);
  const zs = [];
  (geo.splices || []).forEach((z) => zs.push([off + z - L.spliceClr, off + z + L.spliceClr, '背架接合 (螺絲、封板)']));
  zs.push([off + geo.zP - L.platClr, off + geo.zP + L.platClr, '施工平台架']);
  zs.sort((a, b) => a[0] - b[0]);
  const zones = [];
  zs.forEach((z) => { const last = zones[zones.length - 1]; if (last && z[0] <= last[1]) { last[1] = Math.max(last[1], z[1]); if (!last[2].includes(z[2])) last[2] += '、' + z[2]; } else zones.push([...z]); });
  return { minY, zones: zones.map((z) => [r2(z[0], 1), r2(z[1], 1), z[2]]) };
}
function tbZoneOf(y, lim) { return lim ? lim.zones.find((z) => y > z[0] + 1e-6 && y < z[1] - 1e-6) : null; }
/** 將 Top Beam 移出禁止區 (移至較近之區界，須仍在 (lo, hi) 之間) */
function tbNudge(y, lim, lo, hi) {
  const z = tbZoneOf(y, lim); if (!z) return y;
  const c = [z[0], z[1]].filter((v) => v > lo + 5 && v < hi - 5).sort((a, b) => Math.abs(a - y) - Math.abs(b - y));
  return c.length ? c[0] : y;
}
/** 自動配置 Top Beam：模板頂、底及每道六分板接縫必設 Top Beam，其間依檢核等分 (閃過禁止區)；回傳各 Top Beam 距模板底高度 (cm) */
function autoTopBeams(p, pr, frames, lim) {
  const Hply = p.wall.pourHeight + p.wall.plyExt;
  const len = tbLength(p), off = (p.wall.panelWidth - len) / 2;
  const unit = tbAnalyze(p, 1, frames, len, off); // 單位載重結果 (線性)
  const T = p.tb;
  const pAtY = (yy) => pressureAt(pr, yy - p.wall.plyExt, p.wall.pourHeight); // 模板座標→澆置座標
  const bot = lim ? Math.max(T.botEdge, lim.minY) : T.botEdge;
  // 頂部 Top Beam 落於禁止區 → 往下移至區界；最下接縫距底部 Top Beam < 15cm → 以接縫 Top Beam 為最下一支
  const top = r2(tbNudge(Hply - T.topEdge, lim, bot, Hply + 5), 1);
  const js = plyJoints(p).filter((j) => j > bot + 5 && j < top - 5);
  const fixed = [...new Set([js.length && js[0] - bot < 15 ? null : bot, ...js, top].filter((v) => v != null))].sort((a, b) => a - b);
  const ys = [fixed[0]];
  const minS = Math.min(10, ...T.candidates), maxS = Math.max(...T.candidates); // 最小間距 10cm (接縫/邊緣短跨需要)
  for (let i = 0; i < fixed.length - 1; i++) {
    const a = fixed[i], b = fixed[i + 1], L = b - a;
    let n = Math.max(1, Math.ceil(L / maxS - 1e-6));
    for (; n < 60; n++) {
      const s = L / n;
      if (s < minS - 1e-6) { n = Math.max(1, n - 1); break; } // 已達最小間距仍不足 → 由檢核顯示 NG
      const pts = [a]; for (let k = 1; k < n; k++) pts.push(tbNudge(a + k * s, lim, a, b)); pts.push(b);
      let ok = true;
      for (let k = 0; k < n && ok; k++) {
        const y1 = pts[k], y2 = pts[k + 1], sk = y2 - y1;
        const pm = Math.max(pAtY(y1), pAtY(y2));
        ok = plyCheck(p, pm, sk).ok && tbCheck(p, scaleBeam(unit, pm * sk), frames).ok;
      }
      if (ok) break;
    }
    const s = L / n;
    for (let k = 1; k <= n; k++) ys.push(r2(k < n ? tbNudge(a + k * s, lim, a, b) : b, 1));
  }
  return [...new Set(ys)].sort((a, b) => a - b);
}
function scaleBeam(unit, w) {
  return { Mmax: unit.Mmax * w, Vmax: unit.Vmax * w, dmax: unit.dmax * w, sup: unit.sup.map((s) => ({ x: s.x, R: s.R * w })), diag: unit.diag.map((d) => ({ x: d.x, uy: d.uy * w })), mom: unit.mom.map((m) => ({ x: m.x, M: m.M * w })), shear: unit.shear.map((m) => ({ x: m.x, V: m.V * w })) };
}

/** 依 Top Beam 位置檢核六分板與 Top Beam (逐支) */
function checkTopBeams(p, pr, frames, tbs, lim) {
  const len = tbLength(p), off = (p.wall.panelWidth - len) / 2;
  const unit = tbAnalyze(p, 1, frames, len, off);
  const Hply = p.wall.pourHeight + p.wall.plyExt;
  const pAtY = (yy) => pressureAt(pr, yy - p.wall.plyExt, p.wall.pourHeight);
  const ys = [...tbs].sort((a, b) => a - b);
  const plies = [], beams = [];
  // 六分板：每跨 (含模板邊緣懸出段僅列出)
  for (let k = 0; k < ys.length - 1; k++) {
    const s = ys[k + 1] - ys[k];
    const pm = Math.max(pAtY(ys[k]), pAtY(ys[k + 1]));
    plies.push({ y1: ys[k], y2: ys[k + 1], s, p: pm, ...plyCheck(p, pm, s) });
  }
  ys.forEach((y, k) => {
    const below = k > 0 ? y - ys[k - 1] : y;
    const above = k < ys.length - 1 ? ys[k + 1] - y : Hply - y;
    const trib = (Math.min(below, 60) + Math.min(above, 60)) / 2;
    const pl = Math.max(pAtY(y), pAtY(y - below / 2));
    const w = pl * trib;
    const sb = scaleBeam(unit, w);
    beams.push({ y, trib, p: pl, w, res: sb, ...tbCheck(p, sb, frames) });
  });
  const ply = plies.reduce((a, b) => (b.fb / b.L >= (a ? a.fb / a.L : -1) && b.p * b.s * b.s >= (a ? a.p * a.s * a.s : -1) ? b : a), null);
  const govPly = plies.reduce((a, b) => (a && Math.max(a.fb / p.ply.Fb, a.fv / p.ply.Fv, a.d / p.ply.defLimit) >= Math.max(b.fb / p.ply.Fb, b.fv / p.ply.Fv, b.d / p.ply.defLimit) ? a : b), null);
  const govTb = beams.reduce((a, b) => (a && a.w >= b.w ? a : b), null);
  const reactUnit = Math.max(...unit.sup.map((s) => s.R)); // 單位線載重下最大支承反力 = 背架受壓寬度 (cm)
  const joints = plyJoints(p);
  const missingJoints = joints.filter((j) => !ys.some((y) => Math.abs(y - j) <= 2.5)); // Top Beam 寬 5cm 須壓住接縫
  const badTb = lim ? ys.filter((y) => y < lim.minY - 0.05 || tbZoneOf(y, lim)).map((y) => ({ y, why: y < lim.minY - 0.05 ? '低於前下調銜接板 L 型，夾具無法夾持' : tbZoneOf(y, lim)[2] })) : [];
  return { plies, beams, govPly: govPly || ply, govTb, unit, reactUnit, len, off, joints, missingJoints, badTb, lim };
}

// ======================= 壓梁 / 預埋件 =======================
function anchorK(p) { const A = Math.PI * p.anchor.dia ** 2 / 4; return A * p.anchor.Erod / p.anchor.rodLen; }
function anchorAllow(p) { return p.anchor.breaking / p.anchor.sf; }

function analyzePBeam(p, framesX, Rframe, nA) {
  const PB = p.pbeam, sA = p.anchor.spacing;
  const span = framesX[framesX.length - 1] - framesX[0];
  // 所需長度：最外側預埋件中心至壓梁端至少 6cm (方形華司 120×120 之半)；不足時改用 2.4m (最長規格)
  const need = pbeamNeed(p, span, nA);
  let len = PB.length;
  if (need > len) len = need <= 240 ? 240 : Math.min(pbMax(p), Math.ceil(need / 10 - 1e-9) * 10); // >2.4m：取 10cm 倍數 (至 3.0m)
  const off = (framesX[0] + framesX[framesX.length - 1]) / 2 - len / 2;
  // 壓梁須在單片模板寬度範圍內，否則與相鄰模板之壓梁碰撞
  const fit = need <= pbMax(p) + 1e-6 && off >= -0.01 && off + len <= p.wall.panelWidth + 0.01;
  const k = anchorK(p);
  const sup = [];
  const aOff = p.anchor.offset || 0; // 預埋件群組相對背架中心之偏移 (cm)
  framesX.forEach((fx) => { for (let t = 0; t < nA; t++) sup.push({ x: fx - off + aOff + (t - (nA - 1) / 2) * sA, type: 'spring', k }); });
  const loads = framesX.map((fx, i) => ({ x1: fx - off - PB.bearing / 2, x2: fx - off + PB.bearing / 2, w: Rframe[i] / PB.bearing }));
  const res = analyzeBeam(len, { A: PB.A, I: PB.I, E: PB.E }, sup, loads, { seg: 2.5 });
  const fb = res.Mmax / PB.Z, fv = res.Vmax / PB.A;
  const spans = framesX.slice(1).map((x, i) => x - framesX[i]);
  const Ls = spans.length ? Math.max(...spans) : len;
  const dAllow = Math.min(Ls / PB.defRatio, PB.defMax);
  const Tmax = Math.max(...res.sup.map((s) => s.R));
  return { len, off, sup, loads, res, fb, fv, dAllow, Ls, okB: fb <= PB.Fb, okV: fv <= PB.Fv, okD: res.dmax <= dAllow, Tmax, k, nA, need, fit };
}
const PB_EDGE = 6;
const FA_CACHE = new Map(); // 背架分析快取 (同一次設計中不同壓梁方案共用)
// 壓梁長度上限：先以 2.4m 設計；無法通過時放寬 (不大於模板寬，runDesign 設定 p._pbMax)
function pbMax(p) { return Math.min(p._pbMax || 240, p.wall.panelWidth); }
function pbeamNeed(p, span, nA) { return span + (nA - 1) * p.anchor.spacing + 2 * PB_EDGE + 2 * Math.abs(p.anchor.offset || 0); }
/** 背架外緣間距超過 2.4m 壓梁可容納者 → 以模板中心對稱收攏 (間距取 0.5cm 倍數) */
function fitFramesToPBeam(p, frames, nA) {
  if (frames.length < 2) return frames;
  const span = frames[frames.length - 1] - frames[0];
  const maxSpan = pbMax(p) - (pbeamNeed(p, 0, nA));
  if (span <= maxSpan + 1e-6 || maxSpan <= 0) return frames;
  const s = Math.floor(maxSpan / (frames.length - 1) * 2) / 2, c = (frames[0] + frames[frames.length - 1]) / 2;
  return frames.map((_, i) => r2(c + (i - (frames.length - 1) / 2) * s, 1));
}
function n2c(v) { return (Math.round(v * 10) / 10).toString(); }

function breakout(p, forces) {
  const a = p.anchor, n = forces.length, s = a.spacing, hef = a.hef;
  const ANco = 9 * hef * hef;
  const ANc = (3 * hef + (n - 1) * s) * 3 * hef;
  const psiEd = a.caMin >= 1.5 * hef ? 1 : 0.7 + 0.3 * a.caMin / (1.5 * hef);
  const sum = forces.reduce((x, y) => x + y, 0);
  const xc = (n - 1) * s / 2;
  const xr = sum > 0 ? forces.reduce((acc, f, i) => acc + f * i * s, 0) / sum : xc;
  const e = Math.abs(xr - xc);
  const psiEc = Math.min(1, 1 / (1 + 2 * e / (3 * hef)));
  const Nb = a.kc * Math.sqrt(a.fc) * hef ** 1.5;
  const Ncbg = (ANc / ANco) * psiEc * psiEd * a.psiC * Nb;
  const phiN = a.phi * Ncbg;
  const demand = a.loadFactor * (a.demandMode === 'single' ? Math.max(...forces) : sum);
  return { n, s, hef, ANco, ANc, psiEd, psiEc, e, Nb, Ncbg, phiN, sum, demand, ok: phiN >= demand, forces, xr, xc };
}

// ======================= 主設計流程 =======================
function framePositions(p, n) {
  const W = p.wall.panelWidth;
  const std = { RC244: [2, 170], RC305: [2, 170], SCC244: [3, 85] };
  let s;
  if (n === 2) s = 170;
  else s = (W - 2 * 37) / (n - 1);
  if (p.wall.concrete === 'SCC' && W === 244 && n === 3) s = 85;
  if (p.design.cantilever && n > 1) s = (W - 2 * p.design.cantilever) / (n - 1);
  const c = (W - (n - 1) * s) / 2;
  return Array.from({ length: n }, (_, i) => r2(c + i * s, 1));
}

function pickCombo(p) {
  if (p.wall.combo !== 'auto') return p.wall.combo;
  const order = ['M', 'UM', 'LM', 'ULM'];
  for (const k of order) if (COMBOS[k].total - p.wall.prePour >= p.wall.pourHeight) return k;
  return 'ULM';
}

/** 完整設計 (ov：使用者手動覆寫 {frames, tbs, nA})
 * 壓梁：先以雙C150、L≦2.4m 設計；不通過 → 放寬長度至 2.7m、3.0m；仍不通過 → 依序加大斷面 */
function runDesign(p, ov) {
  let d = null, keep = null;
  FA_CACHE.clear();
  // 壓梁長度不得大於模板寬 (相鄰模板之壓梁會互相碰撞)：W2.44 → 最長 2.4m；W3.05 → 2.4、2.7、3.0m
  const W = p.wall.panelWidth;
  const ladder = [240, 270, 300].filter((m) => m <= W);
  if (!ladder.length) ladder.push(Math.floor(W / 10) * 10);
  // 背架支數少者優先；同一支數下依序嘗試壓梁方案 (加長 → 加大斷面)，皆不通過才增加背架
  let tryN = ov.frames ? [null] : (p.design.framesPerPanel !== 'auto' ? [p.design.framesPerPanel] : [2, 3, 4, 5]);
  if (!ov.frames && p.design.framesPerPanel === 'auto' && p.wall.concrete === 'SCC' && W === 244) tryN = [3, 4, 5]; // SCC-244 標準 3 支
  outer: for (const n of tryN) {
    for (const sec of PB_SECTIONS) {
      for (const mx of ladder) {
        const q = Object.assign({}, p, { pbeam: Object.assign({}, p.pbeam, { A: sec.A, I: sec.I, Z: sec.Z }), _pbMax: mx, design: n == null ? p.design : Object.assign({}, p.design, { framesPerPanel: n }) });
        d = runDesignOnce(q, ov);
        d.pbSec = sec; d.pbMaxUsed = mx;
        if (d.allOk) break outer;
        if (!keep || d.nFail < keep.nFail) keep = d;
      }
    }
  }
  if (!d.allOk) d = keep; // 皆無法通過：保留 NG 項目最少者 (優先較少背架、標準斷面、較短壓梁)
  d.nTried = tryN[0] == null ? [d.n] : tryN; d.nAuto = !ov.frames && p.design.framesPerPanel === 'auto';
  if (d.pbSec.key !== PB_SECTIONS[0].key) d.warnings.push(`雙C150 壓梁加長至 ${ladder[ladder.length - 1] / 100}m (不大於模板寬 ${W / 100}m) 仍無法通過，壓梁斷面加大為 ${d.pbSec.name}。`);
  else if (d.pb.len > 240) d.warnings.push(`壓梁 2.4m 無法通過檢核，加長為 L=${d.pb.len / 100}m。`);
  return d;
}
function runDesignOnce(p, ov) {
  ov = ov || {};
  const pr = lateralPressure(p);
  const comboKey = pickCombo(p);
  const geo = frameGeometry(comboKey);
  const warnings = [];
  const maxPour = COMBOS[comboKey].total - p.wall.prePour;
  if (p.wall.pourHeight > maxPour + 0.01) warnings.push(`澆置高度 ${p.wall.pourHeight} cm 超過「${COMBOS[comboKey].label}」可澆置高度 ${maxPour} cm。`);

  const tryN = ov.frames ? [ov.frames.length] : (p.design.framesPerPanel !== 'auto' ? [+p.design.framesPerPanel] : [2, 3, 4, 5]);
  if (!ov.frames && p.design.framesPerPanel === 'auto' && p.wall.concrete === 'SCC' && p.wall.panelWidth === 244) tryN.splice(0, 1); // SCC-244 標準 3 支
  let best = null;
  const nList = ov.nA ? [ov.nA] : (p.anchor.nPerFrame !== 'auto' ? [+p.anchor.nPerFrame] : [1, 2, 3, 4]);
  const allowA = anchorAllow(p);
  for (const n of tryN) {
   let bestN = null;
   for (const nA of nList) {
    const frames0 = ov.frames ? [...ov.frames].sort((a, b) => a - b) : framePositions(p, n);
    // 壓梁最長 2.4m：自動配置時，背架間距不足以容納預埋件者，向中心收攏背架
    const frames = ov.frames ? frames0 : fitFramesToPBeam(p, frames0, nA);
    const framesAdjusted = frames.some((x, i) => Math.abs(x - frames0[i]) > 0.01);
    const tbLim = tbLimits(p, comboKey);
    const tbs = ov.tbs ? [...ov.tbs] : autoTopBeams(p, pr, frames, tbLim);
    const tbr = checkTopBeams(p, pr, frames, tbs, tbLim);
    const trib = tbr.reactUnit; // cm
    const H = p.wall.pourHeight;
    const wLat = (z) => pressureAt(pr, z, H) * trib;
    const Ld = p.load;
    const wLiveArea = p.options.platforms === 0 ? 0 : (Ld.persons * (Ld.personW + Ld.toolW)) / (Ld.platformWidth * p.wall.panelWidth); // kgf/cm2；移除平台時不計
    const wLive = wLiveArea * trib;
    const faKey = [comboKey, frames.join(','), tbs.join(','), trib, wLive, pr.Pt, H].join('|');
    const fa = FA_CACHE.get(faKey) || analyzeFrame(geo, wLat, wLive);
    FA_CACHE.set(faKey, fa);
    const Rv = -fa.Rpin.fy, Rh = -fa.Rpin.fx; // 前支承：Rv>0 表示上拔 (由預埋件承受)
    const Rres = Math.hypot(fa.Rpin.fx, fa.Rpin.fy);
    const RrearV = fa.Rroller.fy;
    // 預埋件
    const pb = analyzePBeam(p, frames, frames.map(() => Rres), nA);
    // 取受力最大背架之預埋群組
    const agroups = frames.map((_, fi) => pb.res.sup.slice(fi * nA, fi * nA + nA).map((s) => s.R));
    const bk = agroups.map((g) => breakout(p, g)).reduce((a, b) => (a && a.demand / a.phiN >= b.demand / b.phiN ? a : b), null);
    const maxFrameRatio = Math.max(...fa.groups.filter((g) => g.role !== 'post' && g.role !== 'plate').map((g) => g.ratio));
    const jackLoad = Math.max(Math.abs(RrearV), Math.abs(fa.Rpin.fy));
    // 螺絲 (內部檢核，不輸出)
    // A325 (AISC-ASD89)：拉力 Ft、剪力 Fv；取接頭處 (下方柱段頂端) 內力，壓力由端板承壓不計入螺栓
    const B = p.bolt, Ab = Math.PI * B.dia ** 2 / 4, Ta = B.Ft * Ab, Va = B.Fv * Ab;
    const boltRes = geo.splices.map((zs) => {
      const cols = fa.groups.filter((gg) => gg.role === 'column');
      let g = cols.find((gg) => Math.abs(gg.z2 - zs) < 1e-6), f;
      if (g) { const e = fa.fr.forces[g.elems[g.elems.length - 1]]; f = { N1: e.N1, V: e.V, Mj: e.Mj }; }
      else {
        g = cols.find((gg) => gg.z1 < zs && gg.z2 > zs);
        if (!g) return null;
        const n = g.elems.length, k = Math.min(n - 1, Math.floor((zs - g.z1) / (g.z2 - g.z1) * n));
        const e = fa.fr.forces[g.elems[k]], t = ((zs - g.z1) / (g.z2 - g.z1) * n) - k;
        f = { N1: e.N1, V: e.V, Mj: e.Mi + (e.Mj - e.Mi) * t };
      }
      const isLM = geo.combo.lower && Math.abs(zs - 151) < 1e-6;
      const nb = isLM ? BOLTS_PER_JOINT.LM : BOLTS_PER_JOINT.MU;
      const T = Math.max(0, f.N1) / nb + Math.abs(f.Mj) / (B.lever * nb / 2);
      const v = Math.abs(f.V) / nb;
      const ratio = Math.hypot(T / Ta, v / Va);
      return { z: zs, joint: isLM ? '下/中層' : '中/上層', nb, N: f.N1, M: f.Mj, V: f.V, T, v, Ta, Va, ratio, ok: ratio <= 1 };
    }).filter(Boolean);
    // 總變形量 (參考)
    const dPly = tbr.govPly ? tbr.govPly.d : 0, dTb = tbr.govTb ? tbr.govTb.d : 0;
    const dTot = dPly + dTb + fa.dmax;
    const checks = [
      { key: 'ply', name: '六分板', ok: tbr.plies.every((x) => x.ok) },
      { key: 'tb', name: '上頂梁 (Top Beam)', ok: tbr.beams.every((x) => x.ok) },
      { key: 'plyj', name: '六分板接縫壓上頂梁 (Top Beam)', ok: tbr.missingJoints.length === 0 },
      { key: 'tbz', name: '上頂梁 (Top Beam) 夾具位置', ok: tbr.badTb.length === 0 },
      { key: 'frame', name: '三角背撐架桿件', ok: maxFrameRatio <= p.frame.limitRatio },
      { key: 'jack', name: '萬向牛角調整座', ok: jackLoad <= p.jack.allow },
      { key: 'pbeam', name: '壓梁', ok: pb.okB && pb.okV && pb.okD && pb.fit },
      { key: 'anchor', name: '預埋螺桿拉力', ok: pb.Tmax <= allowA },
      { key: 'jbolt', name: 'J 型螺桿預埋深度', ok: bk.ok },
    ];
    const allOk = checks.every((c) => c.ok);
    const result = { p, pr, comboKey, geo, frames, tbs, tbr, trib, wLive, wLiveArea, fa, Rv, Rh, Rres, RrearV, pb, bk, allowA, maxFrameRatio, jackLoad, boltRes, dPly, dTb, dTot, checks, allOk, warnings: [...warnings], n, framesAdjusted, frames0 };
    result.nFail = checks.filter((c) => !c.ok).length;
    if (!bestN || result.nFail < bestN.nFail) bestN = result; // 全部 NG 時，保留 NG 項目最少之配置
    if (allOk) break;
   }
    if (!best || bestN.nFail < best.nFail) best = bestN;
    if (best.allOk) break;
  }
  if (best.framesAdjusted) best.warnings.push(`為使每支背架的預埋件都落在壓梁 L=${pbMax(p) / 100}m 範圍內 (兩端各留 ${PB_EDGE} cm)，相鄰三角背撐架的中心間距 (平面圖，沿模板寬度方向) 由 ${n2c(best.frames0[1] - best.frames0[0])} cm 縮為 ${n2c(best.frames[1] - best.frames[0])} cm；背架位置 (距模板左緣) 由 ${best.frames0.map(n2c).join("、")} cm 調為 ${best.frames.map(n2c).join("、")} cm。`);
  if (!best.pb.fit) best.warnings.push(best.pb.need > pbMax(p) + 1e-6
    ? `預埋件配置所需壓梁長度 ${Math.ceil(best.pb.need)} cm 超過 ${pbMax(p) / 100}m (壓梁不得大於模板寬 ${p.wall.panelWidth / 100}m)，請減少背架間距、預埋件數或間距。`
    : `壓梁超出模板寬度範圍，將與相鄰模板之壓梁碰撞，請調整背架位置使其對稱於模板中心。`);
  best.boltRes.filter((b) => !b.ok).forEach((b) => best.warnings.push(`背架${b.joint}接合螺絲 (${b.nb} 顆/處) 應力比 ${b.ratio.toFixed(2)} > 1.0 (內部檢核，未列入計算書)。`));
  if (best.tbr.badTb.length) { const lm = best.tbr.lim; best.warnings.push(`Top Beam 夾具無法鎖固：${best.tbr.badTb.map((b) => `距模板底 ${Math.round(b.y * 10)} mm (${b.why})`).join('；')}。Top Beam 須自前下調銜接板 L 型 (距模板底 ${Math.round(lm.minY * 10)} mm) 以上配置，並閃過 ${lm.zones.map((z) => `${Math.round(z[0] * 10)}～${Math.round(z[1] * 10)} mm (${z[2]})`).join('、')}。`); }
  if (best.tbr.missingJoints.length) best.warnings.push(`六分板接縫 (距模板底 ${best.tbr.missingJoints.map((j) => Math.round(j * 10)).join('、')} mm) 未壓 Top Beam，請於配置圖補設 (圖中紅色虛線)。`);
  if (!best.allOk) best.warnings.push('部分檢核未通過 (NG)，請調整配置 (背架支數、Top Beam 間距、預埋件數) 或設計參數。');
  best.nTried = tryN; best.nAuto = !ov.frames && p.design.framesPerPanel === 'auto';
  best.panelsWall = Math.max(1, Math.ceil((p.wall.wallLength || p.wall.panelWidth) / p.wall.panelWidth)); // 全長片數 (總配置圖)
  best.panels = p.wall.panels > 0 ? Math.round(p.wall.panels) : best.panelsWall;                           // 數量表片數
  delete ov.channels; // 舊專案之手動槽鋼支數不再適用 (孔位固定)
  best.channelPts = channelPoints(best.geo);
  best.channels = best.channelPts.length;
  // 立面圖 (背面) 槽鋼高度：取背架立柱上之孔位，換算為距模板底 (cm)
  const frameBaseCm = p.wall.prePour + 3, plyBotCm = p.wall.prePour - p.wall.plyExt;
  // 立面 (背面視)：頂部槽鋼見翼板高 4cm (中心 = 背架頂 + 2)；立柱背面槽鋼見腹板 7.5cm
  const chEl = best.channelPts.filter((c) => c.on !== 'diag').map((c) => ({ y: r2(frameBaseCm + c.z - plyBotCm + (c.on === 'top' ? 2 : 0), 1), h: c.on === 'top' ? 4 : 7.5 }));
  best.channelYs = chEl.map((c) => c.y); best.channelH = chEl.map((c) => c.h);
  best.brace = bracePoints(best);
  return best;
}

/** 背架間繫桿 (依「系統單面牆模板 緊結、鐵管位置-20200825」)：
 *  單邊緊結固定於外斜桿，高度 = 中層底以上 145.43 cm、288.32 cm (緊結孔位固定)；
 *  2 支 2.0m 錏管 (水平) 繫於各背架緊結；3.0m 錏管 (斜撐) 以鋼管緊結固定於 2 支水平管
 *  (下管靠第一支背架、上管靠最後一支背架，活扣距背架 20 cm)。z 為背架座標 (cm) */
const BR_HOLE = { up: 288.32, low: 288.32 - 142.89 };
function bracePoints(d) {
  const geo = d.geo, N = geo.N, z0 = geo.combo.lower ? 151 : 0;
  const outer = geo.members.filter((m) => m.role === 'outer');
  const onDiag = (z) => { for (const m of outer) { const a = N[m.a], b = N[m.b]; const lo = Math.min(a[1], b[1]), hi = Math.max(a[1], b[1]); if (z >= lo - 1e-6 && z <= hi + 1e-6) return { x: a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]), z, a: m.a, b: m.b }; } return null; };
  const pts = [z0 + BR_HOLE.low, z0 + BR_HOLE.up].map(onDiag).filter(Boolean);
  const xs = d.frames, x1 = xs[0], x2 = xs[xs.length - 1], swIn = 20, pipeH = 200, pipeD = 300;
  const sw = [[x1 + swIn, pts[0] && pts[0].z], [x2 - swIn, pts[1] && pts[1].z]];
  const Lc = pts.length === 2 ? Math.hypot(sw[1][0] - sw[0][0], sw[1][1] - sw[0][1]) : 0;
  return { pts, levels: pts.map((q) => q.z), pipeH, pipeD, hx: [(x1 + x2) / 2 - pipeH / 2, (x1 + x2) / 2 + pipeH / 2], sw, ext: (pipeD - Lc) / 2, clamps: 2 * xs.length };
}

/** 槽鋼孔位 (背架上固定孔位，不可調整；依「系統單面牆模板 槽鋼位置-20200825」)：
 *  立柱：背架頂 1 支；中層、下層各 1 支於該層底以上 81 cm (Ø18 孔)
 *  外斜桿：中層自中/下層接點沿斜桿往上 86.35 cm；下層自斜桿底端沿斜桿往上 85 cm
 *  座標同 frameGeometry (原點 = 背架前柱底，cm)。回傳 [{on:'col'|'diag', x, z}] */
const CH_HOLE = { colUp: 81, diagM: 86.35, diagL: 85, top: 3 };
function channelPoints(geo) {
  const c = geo.combo, N = geo.N, z0 = c.lower ? 151 : 0, pts = [];
  const along = (a, b, t) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]; };
  pts.push({ on: 'top', x: 0, z: geo.zTop });                       // 頂部槽鋼：平放於背架頂 (腹板朝下、翼板朝上)
  pts.push({ on: 'col', x: 0, z: z0 + CH_HOLE.colUp });
  if (c.lower) pts.push({ on: 'col', x: 0, z: CH_HOLE.colUp });
  const m = along(N.Gn, N.J, CH_HOLE.diagM); pts.push({ on: 'diag', x: m[0], z: m[1], a: 'Gn', b: 'J' });
  if (c.lower) { const l = along(N.C, N.Gn, CH_HOLE.diagL); pts.push({ on: 'diag', x: l[0], z: l[1], a: 'C', b: 'Gn' }); }
  return pts;
}

// ======================= 數量計算 =======================
function quantities(d, masterItems) {
  const p = d.p, W = p.wall.panelWidth, nP = d.panels, nF = d.frames.length;
  const c = COMBOS[d.comboKey];
  const nTb = d.tbs.length;
  const Hply = p.wall.pourHeight + p.wall.plyExt;
  const tierU = c.upper ? nF : 0, tierM = nF, tierL = c.lower ? nF : 0;
  const BJ = BOLTS_PER_JOINT, JF = JOINTS_PER_FRAME;
  const boltsPerFrame = JF.jack * BJ.jack + (c.lower ? JF.LM * BJ.LM : 0) + (c.upper ? JF.MU * BJ.MU : 0) + d.channels * BJ.channel;
  const bolts = nF * boltsPerFrame;
  const sheetA = W === 305 ? 305 * 152.5 : 244 * 122;
  const plySheets = Math.ceil((W * Hply) / sheetA * 2) / 2;
  const platforms = p.options.platforms == null ? 2 : p.options.platforms;
  const pbSec = d.pbSec || PB_SECTIONS[0];
  const pbStd = pbSec.key === 'DC150' && d.pb.len <= 240; // 標準品 (2.2m / 2.4m)；其餘為加長或加大斷面 (另列)
  const basisQty = {
    tierU, tierM, tierL, frame: nF, panel: 1, bolt: bolts, washer: p.options.includeWasher ? bolts : 0,
    pbeam220: pbStd && d.pb.len <= 220 ? 1 : 0, pbeam240: pbStd && d.pb.len > 220 ? 1 : 0,
    tb244: W === 244 ? nTb : 0, tb305: W === 305 ? nTb : 0, cross: nTb * nF,
    platform: platforms, platform244: W === 244 ? platforms : 0, platform305: W === 305 ? platforms : 0,
    panel244: W === 244 ? 1 : 0, panel305: W === 305 ? 1 : 0,
    swivel: platforms * 2 + 2, channel: d.channels, ply244: W === 244 ? plySheets : 0, ply305: W === 305 ? plySheets : 0,
    anchor: nF * d.pb.nA, corner: 0, end: 0, bclamp: d.brace ? d.brace.clamps : 2 * nF,
  };
  const rows = [];
  masterItems.forEach((it) => {
    let perPanel = (basisQty[it.basis] || 0) * it.f;
    let total;
    if (it.basis === 'corner') total = it.f * (p.options.corners.outer + p.options.corners.inner);
    else if (it.basis === 'end') total = it.f * p.options.corners.ends;
    else total = perPanel * nP;
    if (it.basis === 'corner' || it.basis === 'end') { perPanel = 0; if (!p.options.cornerPage) total = 0; }
    if (d.qtyOverride && d.qtyOverride[it.id] != null) total = d.qtyOverride[it.id];
    if (total > 0 || (d.qtyOverride && d.qtyOverride[it.id] != null)) rows.push({ ...it, perPanel, qty: r2(total, 1), total: r2(total * it.w, 2) });
  });
  if (!pbStd) {
    // 加長 / 加大斷面壓梁：插在標準壓梁品項位置，單重依每米重量計
    const it = { id: 'pbX', code: '', name: '壓梁', spec: `${pbSec.spec}，L=${d.pb.len / 100}m (${pbSec.key === 'DC150' ? '加長' : '加大斷面'})`, w: r2(pbSec.kgm * d.pb.len / 100, 2), basis: 'pbeamX', f: 1 };
    let total = nP;
    if (d.qtyOverride && d.qtyOverride.pbX != null) total = d.qtyOverride.pbX;
    const row = { ...it, perPanel: 1, qty: r2(total, 1), total: r2(total * it.w, 2) };
    const at = masterItems.findIndex((m) => m.basis === 'pbeam240');
    const before = rows.findIndex((r) => masterItems.findIndex((m) => m.id === r.id) > at);
    if (before < 0) rows.push(row); else rows.splice(before, 0, row);
  }
  const sum = rows.reduce((a, b) => a + b.total, 0);
  return { rows, sum, nP, plySheets, bolts, boltsPerFrame };
}

if (typeof module !== 'undefined') module.exports = { lateralPressure, runDesign, quantities };
