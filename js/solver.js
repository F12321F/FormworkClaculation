/* 2D 構架直接勁度法分析 (平面剛架，每節點 3 自由度 ux, uy, rz)
 * 單位：cm、kgf
 */
'use strict';

class Frame2D {
  constructor() { this.nodes = []; this.elems = []; this.fixed = new Set(); this.springs = []; this.nodalLoads = []; }
  addNode(x, y, tag) { this.nodes.push({ x, y, tag }); return this.nodes.length - 1; }
  /** sec: {A, I, E}; q: 全域方向均佈載重 {qx, qy} (kgf/cm)；group: 設計構件編號 */
  addElem(i, j, sec, group, q) { this.elems.push({ i, j, sec, group, q: q || { qx: 0, qy: 0 } }); return this.elems.length - 1; }
  fix(n, dofs) { for (const d of dofs) this.fixed.add(n * 3 + d); }
  spring(n, dof, k) { this.springs.push({ n, dof, k }); }
  load(n, fx, fy, mz) { this.nodalLoads.push({ n, fx: fx || 0, fy: fy || 0, mz: mz || 0 }); }
  /** 平面應力三角形板元素 (CST，同 SAP2000 Plane-Stress Area)：只貢獻 ux, uy 勁度 */
  addTri(i, j, k, t, E, nu) { (this.tris = this.tris || []).push({ n: [i, j, k], t, E, nu: nu === undefined ? 0.3 : nu }); }
  _kTri(tr) {
    const P = tr.n.map((q) => this.nodes[q]);
    const [x1, y1] = [P[0].x, P[0].y], [x2, y2] = [P[1].x, P[1].y], [x3, y3] = [P[2].x, P[2].y];
    const A2 = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1), A = Math.abs(A2) / 2;
    const b = [y2 - y3, y3 - y1, y1 - y2], c = [x3 - x2, x1 - x3, x2 - x1];
    const B = [[], [], []];
    for (let q = 0; q < 3; q++) { B[0].push(b[q] / A2, 0); B[1].push(0, c[q] / A2); B[2].push(c[q] / A2, b[q] / A2); }
    const f = tr.E / (1 - tr.nu * tr.nu), D = [[f, f * tr.nu, 0], [f * tr.nu, f, 0], [0, 0, f * (1 - tr.nu) / 2]];
    const k = mul(transpose(B), mul(D, B));
    return k.map((r) => r.map((v) => v * tr.t * A));
  }

  _geom(e) {
    const a = this.nodes[e.i], b = this.nodes[e.j];
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
    return { L, c: dx / L, s: dy / L };
  }
  _kLocal(e, L) {
    const { E, A, I } = e.sec, EA = E * A / L, EI = E * I;
    // 含剪力變形 (Timoshenko，同 SAP2000 以 AS2 計)：phi = 12EI/(G·As·L²)
    const phi = e.sec.As ? 12 * EI / ((e.sec.G || E / 2.6) * e.sec.As * L * L) : 0;
    const k1 = 12 * EI / L ** 3 / (1 + phi), k2 = 6 * EI / L ** 2 / (1 + phi), k3 = (4 + phi) * EI / L / (1 + phi), k4 = (2 - phi) * EI / L / (1 + phi);
    return [
      [EA, 0, 0, -EA, 0, 0],
      [0, k1, k2, 0, -k1, k2],
      [0, k2, k3, 0, -k2, k4],
      [-EA, 0, 0, EA, 0, 0],
      [0, -k1, -k2, 0, k1, -k2],
      [0, k2, k4, 0, -k2, k3],
    ];
  }
  _T(c, s) {
    return [
      [c, s, 0, 0, 0, 0], [-s, c, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0],
      [0, 0, 0, c, s, 0], [0, 0, 0, -s, c, 0], [0, 0, 0, 0, 0, 1],
    ];
  }
  // 局部座標均佈載重 (qa 軸向, qp 垂直) 之固定端力 (作用於節點之等值載重)
  _feqLocal(e, L, c, s) {
    const qa = e.q.qx * c + e.q.qy * s, qp = -e.q.qx * s + e.q.qy * c;
    return { qa, qp, f: [qa * L / 2, qp * L / 2, qp * L * L / 12, qa * L / 2, qp * L / 2, -qp * L * L / 12] };
  }

  solve() {
    const n = this.nodes.length * 3;
    const K = Array.from({ length: n }, () => new Float64Array(n));
    const F = new Float64Array(n);
    for (const e of this.elems) {
      const { L, c, s } = this._geom(e);
      const kl = this._kLocal(e, L), T = this._T(c, s);
      // kg = T^T kl T
      const kt = mul(transpose(T), mul(kl, T));
      const idx = [e.i * 3, e.i * 3 + 1, e.i * 3 + 2, e.j * 3, e.j * 3 + 1, e.j * 3 + 2];
      for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) K[idx[a]][idx[b]] += kt[a][b];
      const fe = this._feqLocal(e, L, c, s).f;
      const fg = mulVec(transpose(T), fe);
      for (let a = 0; a < 6; a++) F[idx[a]] += fg[a];
    }
    for (const tr of this.tris || []) {
      const kt = this._kTri(tr), idx = [];
      tr.n.forEach((q) => idx.push(q * 3, q * 3 + 1));
      for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) K[idx[a]][idx[b]] += kt[a][b];
    }
    for (const sp of this.springs) K[sp.n * 3 + sp.dof][sp.n * 3 + sp.dof] += sp.k;
    for (const l of this.nodalLoads) { F[l.n * 3] += l.fx; F[l.n * 3 + 1] += l.fy; F[l.n * 3 + 2] += l.mz; }
    // 未連接任何桿件之轉角自由度 → 固定
    const used = new Set();
    for (const e of this.elems) { used.add(e.i); used.add(e.j); }
    const free = [];
    for (let d = 0; d < n; d++) if (!this.fixed.has(d) && used.has(Math.floor(d / 3))) free.push(d);
    const m = free.length;
    const A = Array.from({ length: m }, (_, r) => { const row = new Float64Array(m + 1); for (let c2 = 0; c2 < m; c2++) row[c2] = K[free[r]][free[c2]]; row[m] = F[free[r]]; return row; });
    const x = gauss(A, m);
    const U = new Float64Array(n);
    free.forEach((d, k) => { U[d] = x[k]; });
    this.U = U;
    // 反力
    const R = new Float64Array(n);
    for (let r = 0; r < n; r++) { let sum = 0; const row = K[r]; for (let c2 = 0; c2 < n; c2++) sum += row[c2] * U[c2]; R[r] = sum - F[r]; }
    this.R = R;
    // 桿件內力
    this.forces = this.elems.map((e) => {
      const { L, c, s } = this._geom(e);
      const T = this._T(c, s), kl = this._kLocal(e, L);
      const ug = [U[e.i * 3], U[e.i * 3 + 1], U[e.i * 3 + 2], U[e.j * 3], U[e.j * 3 + 1], U[e.j * 3 + 2]];
      const ul = mulVec(T, ug);
      const { qa, qp, f: fe } = this._feqLocal(e, L, c, s);
      const fl = mulVec(kl, ul).map((v, k) => v - fe[k]); // 端點作用於桿件之力
      // 內力 (張力為正，正彎矩使局部 -y 側受拉)
      const N1 = -fl[0], V1 = fl[1], M1 = -fl[2];
      const Mx = (x2) => M1 + V1 * x2 + qp * x2 * x2 / 2;
      let Mmax = Math.max(Math.abs(Mx(0)), Math.abs(Mx(L)), Math.abs(Mx(L / 2)));
      if (Math.abs(qp) > 1e-12) { const x0 = -V1 / qp; if (x0 > 0 && x0 < L) Mmax = Math.max(Mmax, Math.abs(Mx(x0))); }
      const N2 = fl[3];
      return { L, N1, N2, Nmax: Math.abs(N1) > Math.abs(N2) ? N1 : N2, V: Math.max(Math.abs(V1), Math.abs(V1 + qp * L)), Mi: Mx(0), Mj: Mx(L), Mmax, qp, qa, V1, M1 };
    });
    return this;
  }
  disp(nIdx) { return { ux: this.U[nIdx * 3], uy: this.U[nIdx * 3 + 1], rz: this.U[nIdx * 3 + 2] }; }
  react(nIdx) { return { fx: this.R[nIdx * 3], fy: this.R[nIdx * 3 + 1], mz: this.R[nIdx * 3 + 2] }; }
}

function transpose(A) { return A[0].map((_, j) => A.map((r) => r[j])); }
function mul(A, B) { return A.map((r) => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0))); }
function mulVec(A, v) { return A.map((r) => r.reduce((s, a, k) => s + a * v[k], 0)); }
function gauss(A, m) {
  for (let c = 0; c < m; c++) {
    let p = c, mx = Math.abs(A[c][c]);
    for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > mx) { mx = Math.abs(A[r][c]); p = r; }
    if (mx < 1e-14) throw new Error('結構不穩定 (勁度矩陣奇異)');
    if (p !== c) { const t = A[p]; A[p] = A[c]; A[c] = t; }
    const piv = A[c][c];
    for (let r = c + 1; r < m; r++) {
      const f = A[r][c] / piv; if (f === 0) continue;
      const rr = A[r], rc = A[c];
      for (let k = c; k <= m; k++) rr[k] -= f * rc[k];
    }
  }
  const x = new Float64Array(m);
  for (let r = m - 1; r >= 0; r--) { let s = A[r][m]; for (let k = r + 1; k < m; k++) s -= A[r][k] * x[k]; x[r] = s / A[r][r]; }
  return x;
}

/** 連續梁 (水平) 快速建模：supports=[{x, type:'pin'|'spring', k}], loads=[{x1,x2,w}] (w 向下為正 kgf/cm)，pointLoads=[{x,P}] */
function analyzeBeam(length, sec, supports, loads, opt) {
  opt = opt || {};
  const seg = opt.seg || 5;
  const xs = new Set([0, length]);
  supports.forEach((s) => xs.add(+s.x.toFixed(3)));
  loads.forEach((l) => { xs.add(+l.x1.toFixed(3)); xs.add(+l.x2.toFixed(3)); });
  (opt.points || []).forEach((p) => xs.add(+p.x.toFixed(3)));
  let arr = [...xs].filter((x) => x >= 0 && x <= length).sort((a, b) => a - b);
  const fine = [];
  for (let k = 0; k < arr.length - 1; k++) {
    const a = arr[k], b = arr[k + 1], nseg = Math.max(1, Math.ceil((b - a) / seg));
    for (let t = 0; t < nseg; t++) fine.push(a + (b - a) * t / nseg);
  }
  fine.push(length);
  const fr = new Frame2D();
  const ids = fine.map((x) => fr.addNode(x, 0));
  for (let k = 0; k < fine.length - 1; k++) {
    const xm = (fine[k] + fine[k + 1]) / 2;
    let w = 0; loads.forEach((l) => { if (xm > l.x1 && xm < l.x2) w += l.w; });
    fr.addElem(ids[k], ids[k + 1], sec, 'beam', { qx: 0, qy: -w });
  }
  const near = (x) => { let b = 0, d = 1e9; fine.forEach((v, k) => { if (Math.abs(v - x) < d) { d = Math.abs(v - x); b = k; } }); return ids[b]; };
  let xFixed = false;
  supports.forEach((s) => {
    const n = near(s.x);
    if (s.type === 'spring') fr.spring(n, 1, s.k); else fr.fix(n, [1]);
    if (!xFixed) { fr.fix(n, [0]); xFixed = true; }
  });
  (opt.points || []).forEach((p) => fr.load(near(p.x), 0, -p.P, 0));
  fr.solve();
  const sup = supports.map((s) => { const n = near(s.x); return { x: s.x, R: s.type === 'spring' ? -fr.disp(n).uy * s.k : fr.react(n).fy }; });
  const diag = fine.map((x, k) => ({ x, uy: fr.disp(ids[k]).uy }));
  const mom = [], shear = [];
  fr.forces.forEach((f, k) => {
    mom.push({ x: fine[k], M: f.Mi }); mom.push({ x: fine[k + 1], M: f.Mj });
    shear.push({ x: fine[k], V: f.V1 }); shear.push({ x: fine[k + 1], V: f.V1 + f.qp * f.L });
  });
  const Mmax = Math.max(...fr.forces.map((f) => f.Mmax));
  const Vmax = Math.max(...fr.forces.map((f) => f.V));
  const dmax = Math.max(...diag.map((d) => Math.abs(d.uy)));
  return { sup, diag, mom, shear, Mmax, Vmax, dmax, frame: fr };
}

if (typeof module !== 'undefined') module.exports = { Frame2D, analyzeBeam };
