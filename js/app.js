/* UI：參數輸入、分頁、點選編輯、專案存取、PDF 輸出 */
'use strict';

const clone = (o) => JSON.parse(JSON.stringify(o));
const $ = (s) => document.querySelector(s);
const state = { p: clone(DEFAULTS), ov: {}, qtyOverride: {}, items: clone(ITEMS), tab: 'layout', d: null };
state.p.options.platforms = 2;

// ---------- 參數表單定義 ----------
const FORM = [
  ['工程資料', [
    ['project.client', '客戶名稱', 'text'], ['project.name', '工程名稱', 'text'], ['project.subName', '工程副標 (里程等)', 'text'],
    ['project.sales', '業務', 'text'], ['project.drafter', '製表 / 繪圖', 'text'], ['project.drawingNo', '圖號', 'text'], ['project.date', '日期', 'date'],
  ]],
  ['牆模條件', [
    ['wall.concrete', '澆置混凝土', 'sel', [['RC', 'RC 一般混凝土'], ['SCC', 'SCC 自充填混凝土']]],
    ['wall.panelWidth', '模板寬度', 'sel', [[244, '2.44 m'], [305, '3.05 m']]],
    ['wall.pourHeight', '澆置高度 (cm)', 'num'], ['wall.prePour', '底部預澆置高 (cm)', 'num'], ['wall.plyExt', '模板下延長度 (cm)', 'num', null, '模板覆蓋預澆置段 (標準 31cm)'],
    ['wall.wallLength', '牆長 (cm)', 'num', null, '總配置圖依牆長排列全長片數'], ['wall.panels', '數量表片數', 'num', null, '總數量 = 每片數量 × 片數；空白 = 全長片數'], ['wall.wallThick', '牆厚 (cm，繪圖用)', 'num'],
    ['wall.combo', '背架組合', 'sel', [['auto', '自動 (依澆置高度)'], ['ULM', '上+中+下 6.59m'], ['LM', '中+下 5.84m'], ['UM', '上+中 5.08m'], ['M', '中 4.33m']]],
    ['design.framesPerPanel', '每片背架支數', 'sel', [['auto', '自動 (計算決定)'], [2, '2 支'], [3, '3 支'], [4, '4 支']]],
  ]],
  ['側壓力參數', [
    ['load.gamma', '混凝土單位重 (t/m³)', 'num'], ['load.R', '澆置速度 R (m/hr)', 'num', 'RC'], ['load.T', '澆置溫度 T (°C)', 'num', 'RC'],
    ['load.Cw', '單位重係數 Cw', 'num', 'RC'], ['load.Cc', '化學係數 Cc', 'num', 'RC'], ['load.sccHead', 'SCC側壓計算高 (cm)', 'num', 'SCC', '空白=澆置高度'],
    ['load.persons', '施工平台人數', 'num'],
  ]],
  ['六分板 / Top Beam', [
    ['ply.E', '六分板 E (kg/cm²)', 'num'], ['ply.Fb', '六分板 Fb', 'num'], ['ply.Fv', '六分板 Fv', 'num'], ['ply.defLimit', '六分板撓度限 (cm)', 'num'],
    ['tb.Ma', 'Top Beam Ma (kN·m)', 'num'], ['tb.Va', 'Top Beam Va (kN)', 'num'], ['tb.defRatio', 'Top Beam 撓度 L/', 'num'],
  ]],
  ['預埋件 / 調整座', [
    ['anchor.nPerFrame', '預埋件數/背架', 'sel', [['auto', '自動 (計算決定)'], [1, '1 組'], [2, '2 組'], [3, '3 組'], [4, '4 組']]],
    ['anchor.spacing', '預埋件間距 (cm)', 'num'], ['anchor.breaking', 'Ø26 破壞荷重 (kg)', 'num'], ['anchor.sf', '安全係數', 'num'],
    ['anchor.fc', "混凝土 f'c (kg/cm²)", 'num'], ['anchor.hef', '預埋深度 hef (cm)', 'num'], ['anchor.caMin', '邊距 Ca,min (cm)', 'num'],
    ['anchor.demandMode', '拉破需求值', 'sel', [['group', '1.2×群組總拉力'], ['single', '1.2×單支最大 (原計算書)']]],
    ['jack.allow', '萬向牛角調整座容許 (kg)', 'num'], ['pbeam.length', '壓梁長度 (cm)', 'sel', [[220, '2.2 m'], [240, '2.4 m']]],
  ]],
  ['移模 / 傾倒分析', [
    ['move.Vwork', '作業風速上限 (m/s)', 'num', null, '移模、組立時 (強風 10 m/s 應停止作業)'], ['move.Vstore', '停置設計風速 (m/s)', 'num', null, '未錨定自立時'],
    ['move.Cf', '風力係數 Cf', 'num'], ['move.ah', '水平慣性 (×W)', 'num', null, '移模輪推移、堆高機起停'], ['move.slope', '地坪坡度 (%)', 'num'],
    ['move.fsOT', '傾倒安全係數', 'num'], ['move.mu', '摩擦係數 μ', 'num'], ['move.cwBlock', '配重塊單重 (kg)', 'num'], ['move.cwY', '配重位置距板面 (cm)', 'num', null, '空白 = 後調整座前 15 cm'],
    ['move.sfLoad', '堆高機荷重安全係數', 'num'], ['move.derate', '堆高機能力折減', 'num', null, '附屬裝置 / 高揚程，1.0 = 不折減'], ['move.extra', '其他附加重量 (kg)', 'num'],
  ]],
  ['輸出選項', [
    ['options.cornerPage', '轉角/牆端頁面', 'chk'], ['options.corners.outer', '陽角數', 'num'], ['options.corners.inner', '陰角數', 'num'], ['options.corners.ends', '牆端數', 'num'],
    ['options.includeWasher', '數量含華司', 'chk'], ['options.platforms', '施工平台數/片', 'num'],
  ]],
];
if (!state.p.move) state.p.move = clone(DEFAULTS.move);
const getP = (path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), state.p);
const setP = (path, v) => { const ks = path.split('.'); const last = ks.pop(); ks.reduce((o, k) => o[k], state.p)[last] = v; };

function buildForm() {
  const side = $('#side');
  side.innerHTML = FORM.map(([title, fields]) => `<fieldset><legend>${title}</legend>${fields.map(([path, label, type, opt, hint]) => {
    const id = 'f_' + path.replace(/\./g, '_');
    let ctl;
    if (type === 'sel') ctl = `<select id="${id}" data-p="${path}">${opt.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>`;
    else if (type === 'chk') ctl = `<input type="checkbox" id="${id}" data-p="${path}" style="width:auto">`;
    else ctl = `<input id="${id}" data-p="${path}" type="${type === 'num' ? 'number' : type}" ${type === 'num' ? 'step="any"' : ''}>`;
    const only = typeof opt === 'string' ? `data-only="${opt}"` : '';
    return `<div class="fr" data-f="${path}" ${only}><label for="${id}">${label}</label>${ctl}${hint ? `<small>${hint}</small>` : ''}<small class="res"></small></div>`;
  }).join('')}</fieldset>`).join('');
  side.querySelectorAll('[data-p]').forEach((el) => {
    el.addEventListener('change', () => {
      const path = el.dataset.p, cur = getP(path);
      let v;
      if (el.type === 'checkbox') v = el.checked;
      else if (el.type === 'number') v = el.value === '' ? null : +el.value;
      else if (el.tagName === 'SELECT') v = (typeof cur === 'number' || /^\d+$/.test(el.value)) && el.value !== 'auto' ? +el.value : el.value;
      else v = el.value;
      setP(path, v);
      // 牆長 (總配置圖全長) 與 數量表片數 各自獨立
      const w = state.p.wall;
      if (path === 'wall.panels') w.panels = v > 0 ? Math.max(1, Math.round(v)) : null;
      if (path === 'wall.wallLength' && !(v > 0)) w.wallLength = w.panelWidth;
      if (path === 'wall.panels' || path === 'wall.wallLength') { update(); return; } // 只影響數量，不重排配置
      if (/^(wall|design|anchor\.nPerFrame|load)/.test(path)) state.ov = {}; // 主要條件改變 → 重新自動配置
      if (path === 'wall.pourHeight' && state.p.wall.combo === 'auto') state.ov = {};
      update();
    });
  });
  fillForm();
}
function fillForm() {
  document.querySelectorAll('#side [data-p]').forEach((el) => {
    const v = getP(el.dataset.p);
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v == null ? '' : v;
  });
  document.querySelectorAll('#side [data-only]').forEach((r) => { r.style.display = r.dataset.only === state.p.wall.concrete ? '' : 'none'; });
}

// ---------- 分頁 ----------
const TABS = [['layout', '單元配置圖'], ['overall', '總配置圖'], ['corner', '轉角/牆端'], ['calc', '計算書'], ['move', '移模/傾倒'], ['qty', '數量表'], ['master', '品項主檔'], ['help', '使用說明']];
function buildTabs() {
  $('#tabs').innerHTML = TABS.filter(([k]) => k !== 'corner' || state.p.options.cornerPage).map(([k, t]) => `<button data-t="${k}" class="${state.tab === k ? 'on' : ''}">${t}</button>`).join('');
  $('#tabs').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { state.tab = b.dataset.t; buildTabs(); render(); }));
}

function totalSheets() { return state.p.options.cornerPage ? 3 : 2; }

// ---------- 計算 + 繪製 ----------
function update() {
  if (!state.p.refs) { try { const s = localStorage.getItem(REFS_KEY); state.p.refs = s ? JSON.parse(s) : []; } catch (e) { state.p.refs = []; } }
  fillForm();
  try {
    state.d = runDesign(state.p, state.ov);
    state.d.qtyOverride = state.qtyOverride;
    state.err = null;
  } catch (e) { state.err = e; console.error(e); }
  if (!state.p.options.cornerPage && state.tab === 'corner') state.tab = 'layout';
  buildTabs();
  render();
}

// ---------- 欄位標示：計算結果 + NG 紅字 ----------
// 各檢核項目 NG 時，應調整之左側欄位
const NG_FIELDS = {
  ply: ['ply.Fb', 'ply.Fv', 'ply.defLimit'],
  tb: ['design.framesPerPanel', 'tb.Ma', 'tb.Va', 'tb.defRatio'],
  plyj: [], tbz: [],
  frame: ['design.framesPerPanel', 'wall.combo', 'wall.pourHeight'],
  jack: ['design.framesPerPanel', 'jack.allow'],
  pbeam: ['pbeam.length', 'anchor.nPerFrame', 'anchor.spacing'],
  anchor: ['anchor.nPerFrame', 'anchor.spacing', 'anchor.breaking', 'anchor.sf'],
  jbolt: ['anchor.hef', 'anchor.nPerFrame', 'anchor.fc', 'anchor.caMin', 'anchor.demandMode'],
};
function markFields(d) {
  document.querySelectorAll('#side .fr').forEach((r) => { r.classList.remove('bad'); const s = r.querySelector('.res'); s.textContent = ''; s.className = 'res'; });
  if (!d) return;
  const bad = {};
  d.checks.filter((c) => !c.ok).forEach((c) => (NG_FIELDS[c.key] || []).forEach((f) => { (bad[f] = bad[f] || []).push(c.name); }));
  const res = {
    'design.framesPerPanel': `計算結果：${d.frames.length} 支/片${d.nAuto && !d.allOk ? ` (已試 ${d.nTried.join('/')} 支仍 NG)` : ''}`,
    'wall.combo': `計算結果：${COMBOS[d.comboKey].label}`,
    'anchor.nPerFrame': `計算結果：${d.pb.nA} 組/背架`,
    'pbeam.length': `計算結果：${d.pb.len * 10} mm`,
    'jack.allow': `荷載 ${n2(d.jackLoad, 0)} kg`,
  };
  document.querySelectorAll('#side .fr').forEach((r) => {
    const f = r.dataset.f, s = r.querySelector('.res');
    if (res[f]) s.textContent = res[f];
    if (bad[f]) { r.classList.add('bad'); s.classList.add('ngtxt'); s.textContent = (res[f] ? res[f] + '　' : '') + `▲ NG：${[...new Set(bad[f])].join('、')}，請調整`; }
  });
}
function gotoField(key) {
  const f = (NG_FIELDS[key] || [])[0];
  if (!f) { state.tab = 'layout'; buildTabs(); render(); return; }
  const r = document.querySelector(`#side .fr[data-f="${f}"]`);
  if (r) { r.scrollIntoView({ block: 'center', behavior: 'smooth' }); const el = r.querySelector('[data-p]'); if (el) el.focus(); }
}

function render() {
  const view = $('#view'), d = state.d;
  if (state.err) { view.innerHTML = `<div class="warnbox">計算錯誤：${esc(state.err.message)}</div>`; $('#status').innerHTML = ''; markFields(null); return; }
  markFields(d);
  COLW = state.p.colW || (state.p.colW = {});
  enableColResize(view, render);
  $('#status').innerHTML = `<b style="margin-right:6px">檢核：</b>` + d.checks.map((c) => `<span class="chip ${c.ok ? 'ok' : 'ng'}" ${c.ok ? '' : `data-ng="${c.key}" title="點選跳至需調整之欄位" style="cursor:pointer"`}>${c.name} ${c.ok ? 'OK' : 'NG'}</span>`).join('') + `<span style="margin-left:auto;color:#475569">P=${n2(d.pr.PkN)} kN/m²｜${COMBOS[d.comboKey].label}｜背架 ${d.frames.length}支/片｜Top Beam ${d.tbs.length}支/片｜預埋件 ${d.pb.nA}組/背架｜全長 ${d.panelsWall}片｜數量表 ${d.panels}片</span>`;
  d.mv = moveAnalysis(d, state.items);
  $('#status').insertAdjacentHTML('beforeend', moveChips(d.mv));
  $('#status').querySelector('[data-mvtab]').addEventListener('click', () => { state.tab = 'move'; buildTabs(); render(); });
  $('#status').querySelectorAll('[data-ng]').forEach((c) => c.addEventListener('click', () => gotoField(c.dataset.ng)));
  $('#hdrInfo').textContent = `${state.p.wall.concrete} W=${state.p.wall.panelWidth * 10} H=${state.p.wall.pourHeight * 10}`;
  const warn = d.warnings.length ? `<div class="warnbox">${d.warnings.map(esc).join('<br>')}</div>` : '';
  const manual = Object.keys(state.ov).length ? `<div class="warnbox" style="background:#eff6ff;border-color:#93c5fd;color:#1e3a8a">目前含手動修改 (${Object.keys(state.ov).map((k) => ({ frames: '背架位置', tbs: 'Top Beam', nA: '預埋件數', channels: '槽鋼支數' }[k])).join('、')})，按「自動設計」可還原。</div>` : '';
  if (state.tab === 'layout') {
    const parts = [['tb', 'Top Beam', d.tbs.length - 1], ['frame', '三角背撐架', 0], ['combo', '背架組合'], ['anchor', '預埋件'], ['pbeam', '壓梁'], ['jack', '萬向牛角調整座'], ['channel', '槽鋼'], ['platform', '施工平台']];
    view.innerHTML = warn + manual + `<div class="hint" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">構件清單：${parts.map(([k, t, i]) => `<button class="btn hitbtn" style="border:1px solid #cbd5e1;font-weight:normal" data-kind="${k}" data-idx="${i == null ? 0 : i}">${t}</button>`).join('')}</div>
    <p class="hint">可直接點選平面圖、立面圖、剖面圖、Detail A 上的構件 (滑鼠移過會以橘色標示)，或按上方構件清單修改；修改後自動重新檢核。</p><div class="sheetbox">${sheetUnit(d, true, totalSheets())}</div>`;
    view.querySelectorAll('.hit, .hz, .hitbtn').forEach((el) => el.addEventListener('click', (ev) => { ev.stopPropagation(); openPop(el, ev); }));
  } else if (state.tab === 'overall') view.innerHTML = warn + `<div class="sheetbox">${sheetOverall(d, totalSheets())}</div>`;
  else if (state.tab === 'corner') view.innerHTML = `<div class="sheetbox">${sheetCorner(d, totalSheets())}</div>`;
  else if (state.tab === 'calc') { view.innerHTML = warn + '<p class="hint">拖曳表格欄線可調整欄寬 (雙擊欄線還原)，輸出 PDF 同步套用。　<button class="btn" id="bRefs" style="border:1px solid #ccc">編輯設計參考</button></p>'; renderBook(view, calcBook(d)); $('#bRefs').onclick = openRefs; }
  else if (state.tab === 'move') {
    view.innerHTML = '<p class="hint">單片單面牆模移模評估 (重量、重心、堆高機、傾倒、配重塊)；條件於左側「移模 / 傾倒分析」修改，計入品項可於重量表勾選。此章節同時列入計算書。　<button class="btn" id="mvReset" style="border:1px solid #ccc">還原預設計入品項</button></p>';
    renderBook(view, movePages(d, d.mv, true));
    view.querySelectorAll('input[data-mvx]').forEach((cb) => cb.addEventListener('change', () => {
      const ex = state.p.move.excl || (state.p.move.excl = MOVE_EXCL_DEFAULT.reduce((o, k) => ((o[k] = 1), o), {}));
      if (cb.checked) delete ex[cb.dataset.mvx]; else ex[cb.dataset.mvx] = 1;
      render();
    }));
    $('#mvReset').onclick = () => { state.p.move.excl = null; render(); };
  } else if (state.tab === 'qty') {
    const q = quantities(d, state.items);
    view.innerHTML = `<p class="hint">數量可直接修改 (黃色欄位)，按 <button class="btn" id="qReset" style="border:1px solid #ccc">還原自動數量</button>；拖曳表格欄線可調整欄寬 (雙擊欄線還原)。</p><div class="a4">${qtyTable(d, q, true)}</div>`;
    applyColW(view);
    view.querySelectorAll('input.qo').forEach((inp) => inp.addEventListener('change', () => { state.qtyOverride[inp.dataset.id] = +inp.value; update(); }));
    $('#qReset').addEventListener('click', () => { state.qtyOverride = {}; update(); });
  } else if (state.tab === 'master') renderMaster(view);
  else if (state.tab === 'help') view.innerHTML = helpHtml();
  addZoom(view);
}
// 圖面縮放：＋／－按鈕、Ctrl+滾輪 (以滑鼠位置為中心)、符合寬度
// 數量表、計算書、品項主檔、使用說明：以 CSS zoom 縮放 (各頁分別記憶倍率)
const DOC_TABS = ['qty', 'calc', 'move', 'master', 'help'];
function addZoom(view) {
  let box = view.querySelector('.sheetbox');
  const isDoc = !box && DOC_TABS.includes(state.tab);
  if (!box && !isDoc) return;
  if (isDoc) { // 將頁面內容 (首行說明以外) 移入縮放容器
    box = document.createElement('div'); box.className = 'docbox';
    const kids = [...view.childNodes];
    const keep = kids.find((n) => n.nodeType === 1 && n.classList.contains('hint'));
    kids.forEach((n) => { if (n !== keep) box.appendChild(n); });
    view.appendChild(box);
  }
  const zKey = isDoc ? 'zoom_' + state.tab : 'zoom';
  const bar = document.createElement('div'); bar.className = 'zoombar';
  bar.innerHTML = `<button data-z="-" title="縮小">－</button><span class="zv"></span><button data-z="+" title="放大">＋</button><button data-z="1">${isDoc ? '100%' : '符合寬度'}</button><span class="hint" style="margin:0">Ctrl + 滾輪縮放；放大後可拖曳捲軸或按住滑鼠中鍵移動</span>`;
  box.parentNode.insertBefore(bar, box);
  const apply = (z, cx, cy) => {
    const r0 = box.getBoundingClientRect(), vr = view.getBoundingClientRect();
    const fx = cx == null ? 0.5 : (cx - r0.left) / r0.width, fy = cy == null ? 0.5 : (cy - r0.top) / r0.height;
    const px = cx == null ? vr.width / 2 : cx - vr.left, py = cy == null ? vr.height / 2 : cy - vr.top;
    state[zKey] = Math.min(5, Math.max(isDoc ? 0.3 : 0.5, Math.round(z * 100) / 100));
    if (isDoc) box.style.zoom = state[zKey];
    else { box.style.maxWidth = state.zoom > 1 ? 'none' : ''; box.style.width = state.zoom === 1 ? '' : (state.zoom * 100) + '%'; }
    bar.querySelector('.zv').textContent = Math.round(state[zKey] * 100) + '%';
    if (cx !== undefined) {
      const r1 = box.getBoundingClientRect();
      view.scrollLeft += (r1.left + fx * r1.width) - (vr.left + px);
      view.scrollTop += (r1.top + fy * r1.height) - (vr.top + py);
    }
  };
  apply(state[zKey] || 1);
  bar.onclick = (e) => {
    const z = e.target.dataset && e.target.dataset.z; if (!z) return;
    apply(z === '1' ? 1 : (state[zKey] || 1) * (z === '+' ? 1.25 : 0.8), null, null);
  };
  view._zKey = zKey;
  if (!view._zoomWheel) {
    view._zoomWheel = true;
    view.addEventListener('wheel', (e) => {
      if (!e.ctrlKey || !view.querySelector('.sheetbox,.docbox')) return;
      e.preventDefault();
      view._applyZoom((state[view._zKey] || 1) * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY);
    }, { passive: false });
    let pan = null;
    view.addEventListener('mousedown', (e) => { if (e.button === 1 && view.querySelector('.sheetbox,.docbox')) { e.preventDefault(); pan = { x: e.clientX, y: e.clientY, l: view.scrollLeft, t: view.scrollTop }; } });
    window.addEventListener('mousemove', (e) => { if (pan) { view.scrollLeft = pan.l - (e.clientX - pan.x); view.scrollTop = pan.t - (e.clientY - pan.y); } });
    window.addEventListener('mouseup', () => { pan = null; });
  }
  view._applyZoom = apply;
}

function renderMaster(view) {
  const bases = ['frame', 'panel', 'tierU', 'tierM', 'tierL', 'bolt', 'washer', 'tb244', 'tb305', 'cross', 'platform', 'platform244', 'platform305', 'panel244', 'panel305', 'swivel', 'channel', 'ply244', 'ply305', 'anchor', 'pbeam220', 'pbeam240', 'corner', 'end', 'bclamp'];
  view.innerHTML = `<p class="hint">可修改品項編號、規格、單重與計量基準/係數 (數量 = 基準數量 × 係數 × 模板片數)。背架螺絲數：萬向牛角調整座接合 ${BOLTS_PER_JOINT.jack} 顆/處、下/中層接合 ${BOLTS_PER_JOINT.LM} 顆/處、中/上層接合 ${BOLTS_PER_JOINT.MU} 顆/處、槽鋼接合 ${BOLTS_PER_JOINT.channel} 顆/處。</p>
  <table class="ms"><tr><th>編號</th><th>品名</th><th>規格</th><th>單重(kg)</th><th>計量基準</th><th>係數</th></tr>${state.items.map((it, i) => `<tr><td><input data-i="${i}" data-k="code" value="${esc(it.code)}"></td><td>${(() => { const c = catalogMismatch(it), o = catalogOld(it), on = o ? `<div class="oldnote">舊名：${esc(o)}</div>` : ''; return (c ? `<input data-i="${i}" data-k="name" value="${esc(it.name)}" class="catng" title="與型錄 p.${c.page}「${esc(c.name)}」名稱不同，請確認"><div class="catnote">型錄：${esc(c.name)} (p.${c.page})</div>` : `<input data-i="${i}" data-k="name" value="${esc(it.name)}">`) + on; })()}</td><td><input data-i="${i}" data-k="spec" value="${esc(it.spec)}"></td><td><input data-i="${i}" data-k="w" type="number" step="any" value="${it.w}"></td><td><select data-i="${i}" data-k="basis">${bases.map((b) => `<option ${b === it.basis ? 'selected' : ''}>${b}</option>`).join('')}</select></td><td><input data-i="${i}" data-k="f" type="number" step="any" value="${it.f}"></td></tr>`).join('')}</table>
  <p><button class="btn" id="mReset" style="border:1px solid #ccc">還原預設主檔</button></p>`;
  view.querySelectorAll('[data-i]').forEach((el) => el.addEventListener('change', () => { const it = state.items[+el.dataset.i]; it[el.dataset.k] = el.type === 'number' ? +el.value : el.value; if (el.dataset.k === 'name') render(); else { state.d.mv = moveAnalysis(state.d, state.items); const c = $('#status [data-mvtab]'); if (c) c.outerHTML = moveChips(state.d.mv); } }));
  $('#mReset').addEventListener('click', () => { state.items = clone(ITEMS); render(); });
}

// ---------- 點選編輯 ----------
function openPop(el, ev) {
  const d = state.d, pop = $('#pop'), kind = el.dataset.kind, idx = +el.dataset.idx;
  let html = '';
  if (kind === 'tb') {
    const y = d.tbs[idx];
    html = `<h4>Top Beam #${idx + 1}</h4><div class="row">高程 (距模板底 mm)：<input id="pv" type="number" value="${Math.round(y * 10)}"></div>
    <div class="row"><button class="pri" data-a="set">套用</button><button data-a="del">刪除</button><button data-a="addUp">上方新增</button><button data-a="addDn">下方新增</button></div>
    <div class="row">全部間距不大於 (mm)：<input id="pall" type="number" value="305"><button data-a="all">套用</button></div>
    <div class="row" style="color:#6b7280">六分板接縫 (每 ${plySheetH(state.p) * 10} mm) 必須壓 Top Beam。</div>`;
  } else if (kind === 'frame') {
    html = `<h4>三角背撐架 #${idx + 1}</h4><div class="row">位置 (距模板左緣 mm)：<input id="pv" type="number" value="${Math.round(d.frames[idx] * 10)}"></div>
    <div class="row"><button class="pri" data-a="set">套用</button><button data-a="del">刪除</button><button data-a="add">新增一支</button><button data-a="even">等距排列</button></div>`;
  } else if (kind === 'anchor') {
    const nA = d.pb.nA, fi = isNaN(idx) ? null : Math.floor(idx / nA), R = !isNaN(idx) && d.pb.res.sup[idx] ? d.pb.res.sup[idx].R : null;
    html = `<h4>預埋件${fi != null ? ` (背架 #${fi + 1} 第 ${idx % nA + 1} 支)` : ''}</h4>
    ${R != null ? `<div class="row">此支拉力 ${n2(R, 0)} kg</div>` : ''}<div class="row">最大拉力 ${n2(d.pb.Tmax, 0)} kg / 容許 ${n2(d.allowA, 0)} kg</div>
    <div class="row">每支背架組數：<select id="pv">${[1, 2, 3, 4].map((n) => `<option ${n === nA ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="row">預埋件間距 (mm)：<input id="asp" type="number" step="10" value="${Math.round(state.p.anchor.spacing * 10)}"></div>
    <div class="row">群組偏移 (mm，+向右)：<input id="aof" type="number" step="10" value="${Math.round((state.p.anchor.offset || 0) * 10)}"></div>
    <div class="row"><button class="pri" data-a="set">套用</button><button data-a="auto">自動</button></div>
    <div class="row" style="color:#6b7280">偏移用於避開鋼筋或接縫；壓梁長度會自動加長。</div>`;
  } else if (kind === 'platform') {
    const has = state.p.options.platforms !== 0;
    html = `<h4>施工平台</h4>${has ? `<div class="row">每片模板平台數：<input id="pv" type="number" min="1" value="${state.p.options.platforms == null ? 2 : state.p.options.platforms}"></div>
    <div class="row"><button class="pri" data-a="set">套用</button><button data-a="del">移除施工平台</button></div>`
    : `<div class="row">目前無施工平台 (不計平台活載)。</div><div class="row"><button class="pri" data-a="add">新增施工平台</button></div>`}`;
  } else if (kind === 'combo') {
    html = `<h4>三角背撐架組合</h4><div class="row"><select id="pv" style="width:200px"><option value="auto">自動 (依澆置高度)</option>${Object.values(COMBOS).map((c) => `<option value="${c.key}" ${state.p.wall.combo === c.key ? 'selected' : ''}>${c.label}</option>`).join('')}</select></div>
    <div class="row">目前：${COMBOS[d.comboKey].label}，最大應力比 ${n2(d.maxFrameRatio)}</div><div class="row"><button class="pri" data-a="set">套用</button></div>`;
  } else if (kind === 'pbeam') {
    const pb = d.pb;
    html = `<h4>壓梁 (${(d.pbSec || PB_SECTIONS[0]).name}${d.pb.len > 240 ? `，自動加長 L=${d.pb.len / 100}m` : ''})</h4><div class="row">標準長度：<select id="pv">${[[220, '2.2 m'], [240, '2.4 m']].map(([v, t]) => `<option value="${v}" ${state.p.pbeam.length === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="row">採用長度 ${n2(pb.len / 100)} m${pb.len > state.p.pbeam.length ? ' (背架/預埋件需要，自動加長)' : ''}</div>
    <div class="row">fb=${n2(pb.fb, 0)}/${state.p.pbeam.Fb}、fv=${n2(pb.fv, 0)}/${state.p.pbeam.Fv} kg/cm²，δ=${n2(pb.res.dmax, 3)}/${n2(pb.dAllow, 3)} cm</div><div class="row"><button class="pri" data-a="set">套用</button></div>`;
  } else if (kind === 'jack') {
    html = `<h4>萬向牛角調整座</h4><div class="row">每支背架 前、後各 1 支，每片 ${d.frames.length * 2} 支</div><div class="row">最大荷載 ${n2(d.jackLoad, 0)} kg</div><div class="row">容許荷載 (kg)：<input id="pv" type="number" value="${state.p.jack.allow}"></div><div class="row"><button class="pri" data-a="set">套用</button></div>`;
  } else if (kind === 'channel') {
    html = `<h4>槽鋼 75×40×5 L=2.0m</h4><div class="row">每片模板 ${d.channels} 支 (立柱 ${d.channelPts.filter((c) => c.on === 'col').length} 支、外斜桿 ${d.channelPts.filter((c) => c.on === 'diag').length} 支)</div><div class="row">槽鋼裝於背架固定孔位，不可調整 (隨背架組合變化)。</div><div class="row">每支槽鋼與背架接合螺絲 ${BOLTS_PER_JOINT.channel} 顆/處</div>`;
  }
  html += `<div class="row" style="justify-content:flex-end"><button data-a="close">關閉</button></div>`;
  pop.innerHTML = html;
  pop.style.display = 'block';
  pop.style.left = Math.min(ev.clientX + 10, innerWidth - 290) + 'px';
  pop.style.top = Math.max(8, Math.min(ev.clientY + 10, innerHeight - pop.offsetHeight - 10)) + 'px';
  pop.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => doEdit(kind, idx, b.dataset.a)));
}
function doEdit(kind, idx, a) {
  const d = state.d, pop = $('#pop');
  const pvEl = pop.querySelector('#pv'), raw = pvEl ? pvEl.value : null;
  const v = raw == null ? null : +raw;
  if (a === 'close') { pop.style.display = 'none'; return; }
  if (kind === 'tb') {
    let tbs = [...d.tbs];
    const Hply = state.p.wall.pourHeight + state.p.wall.plyExt;
    if (a === 'set') tbs[idx] = v / 10;
    if (a === 'del') tbs.splice(idx, 1);
    if (a === 'addUp') tbs.push(idx < tbs.length - 1 ? (tbs[idx] + tbs[idx + 1]) / 2 : Math.min(Hply - 5, tbs[idx] + 15));
    if (a === 'addDn') tbs.push(idx > 0 ? (tbs[idx] + tbs[idx - 1]) / 2 : Math.max(5, tbs[idx] / 2));
    if (a === 'all') {
      // 間距上限 s；模板頂、底及六分板接縫必設 Top Beam，其間等分
      const s = +pop.querySelector('#pall').value / 10;
      const lim = d.tbr.lim, bot = lim ? Math.max(state.p.tb.botEdge, lim.minY) : state.p.tb.botEdge;
      const top = r2(tbNudge(Hply - state.p.tb.topEdge, lim, bot, Hply + 5), 1);
      const js = plyJoints(state.p).filter((j) => j > bot + 5 && j < top - 5);
      const fx = [...new Set([js.length && js[0] - bot < 15 ? null : bot, ...js, top].filter((x) => x != null))].sort((x, y) => x - y);
      tbs = [fx[0]];
      for (let i = 0; i < fx.length - 1; i++) { const L = fx[i + 1] - fx[i], n = Math.max(1, Math.ceil(L / s - 1e-6)); for (let k = 1; k <= n; k++) tbs.push(r2(k < n ? tbNudge(fx[i] + k * L / n, lim, fx[i], fx[i + 1]) : fx[i + 1], 1)); }
    }
    state.ov.tbs = tbs.map((y) => r2(y, 1)).sort((x, y) => x - y);
  } else if (kind === 'frame') {
    let fr = [...d.frames]; const W = state.p.wall.panelWidth;
    if (a === 'set') fr[idx] = v / 10;
    if (a === 'del' && fr.length > 1) fr.splice(idx, 1);
    if (a === 'add') fr.push(fr.length > 1 ? (fr[0] + fr[1]) / 2 : W / 2);
    if (a === 'even') { const n = fr.length, c = fr[0]; fr = fr.map((_, i) => r2(c + i * (W - 2 * c) / Math.max(1, n - 1), 1)); }
    state.ov.frames = fr.map((x) => r2(Math.min(W - 10, Math.max(10, x)), 1)).sort((x, y) => x - y);
    if (!state.ov.tbs) state.ov.tbs = [...d.tbs];
  } else if (kind === 'anchor') {
    if (a === 'auto') { delete state.ov.nA; state.p.anchor.offset = 0; state.p.anchor.spacing = DEFAULTS.anchor.spacing; }
    else {
      state.ov.nA = v;
      const sp = +pop.querySelector('#asp').value / 10, of = +pop.querySelector('#aof').value / 10;
      if (sp > 0) state.p.anchor.spacing = sp;
      state.p.anchor.offset = isNaN(of) ? 0 : of;
    }
  } else if (kind === 'platform') {
    if (a === 'del') state.p.options.platforms = 0;
    else if (a === 'add') state.p.options.platforms = 2;
    else state.p.options.platforms = Math.max(1, v || 1);
  }
  else if (kind === 'combo') { state.p.wall.combo = raw; state.ov = {}; }
  else if (kind === 'pbeam') state.p.pbeam.length = v;
  else if (kind === 'jack') state.p.jack.allow = v;
  else if (kind === 'channel') { if (a === 'auto') delete state.ov.channels; else if (v >= 1) state.ov.channels = Math.round(v); }
  pop.style.display = 'none';
  update();
}
document.addEventListener('click', (e) => { if (!$('#pop').contains(e.target)) $('#pop').style.display = 'none'; });

// ---------- 專案存取 ----------
$('#bSave').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ app: 'triangle-wall-form', ver: 1, p: state.p, ov: state.ov, qtyOverride: state.qtyOverride, items: state.items }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${state.p.project.name || '單面牆模'}_${state.p.wall.concrete}_W${state.p.wall.panelWidth * 10}_H${state.p.wall.pourHeight * 10}.json`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
$('#bOpen').addEventListener('click', () => $('#fOpen').click());
$('#fOpen').addEventListener('change', (e) => {
  const f = e.target.files[0]; if (!f) return;
  f.text().then((t) => {
    try {
      const j = JSON.parse(t);
      state.p = Object.assign(clone(DEFAULTS), j.p); state.p.move = Object.assign(clone(DEFAULTS.move), (j.p && j.p.move) || {}); state.ov = j.ov || {}; state.qtyOverride = j.qtyOverride || {}; state.items = j.items || clone(ITEMS);
      update();
    } catch (err) { alert('專案檔格式錯誤：' + err.message); }
  });
  e.target.value = '';
});
$('#bAuto').addEventListener('click', () => { state.ov = {}; state.qtyOverride = {}; update(); });

// ---------- PDF 輸出 (瀏覽器列印 → 另存 PDF) ----------
$('#bPdf').addEventListener('click', (e0) => {
  e0.stopPropagation(); // 否則同一次點擊冒泡到 document 會立刻關閉對話框
  $('#pop').style.width = '';
  const pop = $('#pop');
  pop.innerHTML = `<h4>輸出 PDF</h4><div class="row"><label><input type="checkbox" id="o1" checked style="width:auto"> 配置圖 (A3)</label></div><div class="row"><label><input type="checkbox" id="o2" checked style="width:auto"> 計算書 (A4)</label></div><div class="row"><label><input type="checkbox" id="o3" checked style="width:auto"> 數量表 (A4)</label></div>
  <p style="color:#6b7280;margin:4px 0">列印視窗中「目的地」請選「另存為 PDF」，並勾選「背景圖形」。</p><div class="row" style="justify-content:flex-end"><button class="pri" id="oGo">輸出</button><button id="oX">取消</button></div>`;
  pop.style.display = 'block'; pop.style.left = (innerWidth - 300) + 'px'; pop.style.top = '50px';
  $('#oX').onclick = () => { pop.style.display = 'none'; };
  $('#oGo').onclick = (ev) => {
    ev.stopPropagation();
    const d = state.d, parts = [];
    if ($('#o1').checked) {
      parts.push(`<div class="pg-a3">${sheetUnit(d, false, totalSheets())}</div>`, `<div class="pg-a3">${sheetOverall(d, totalSheets())}</div>`);
      if (state.p.options.cornerPage) parts.push(`<div class="pg-a3">${sheetCorner(d, totalSheets())}</div>`);
    }
    const qtyPart = $('#o3').checked ? `<div class="a4">${qtyTable(d, quantities(d, state.items), false)}</div>` : '';
    const pa = $('#printArea'); pa.innerHTML = parts.join('');
    if ($('#o2').checked) renderBook(pa, calcBook(d));
    pa.insertAdjacentHTML('beforeend', qtyPart);
    applyColW(pa);
    pop.style.display = 'none';
    const old = document.title;
    document.title = `${state.p.project.name || '單面牆模'}_設計成果`;
    setTimeout(() => { window.print(); document.title = old; }, 100);
  };
});

const REFS_KEY = 'refs-triangle';
// 一、設計參考：編輯 (存於專案 p.refs，並記為本機預設供新專案使用)
function openRefs(ev) {
  ev.stopPropagation();
  const pop = $('#pop'), cur = (state.p.refs && state.p.refs.length ? state.p.refs : REFS_DEFAULT).join('\n');
  pop.style.width = '520px';
  pop.innerHTML = `<h4>編輯 一、設計參考</h4><div class="hint">每行一條；規範改版時修改條文名稱或文號。<br>(若新規範修改了公式或係數，計算式需另行更新)</div>
  <textarea id="refTa" style="width:100%;height:220px;font:inherit;padding:4px;border:1px solid #c5ccd8;border-radius:4px">${esc(cur)}</textarea>
  <div class="row"><button class="pri" id="refOk">儲存</button><button id="refDef">還原預設</button><button id="refX">取消</button></div>`;
  pop.style.display = 'block'; pop.style.left = Math.max(10, innerWidth - 560) + 'px'; pop.style.top = '60px';
  pop.onclick = (e) => e.stopPropagation();
  const close = () => { pop.style.display = 'none'; pop.style.width = ''; pop.onclick = null; };
  $('#refX').onclick = close;
  $('#refOk').onclick = () => {
    const a = $('#refTa').value.split('\n').map((s) => s.trim()).filter(Boolean);
    state.p.refs = a;
    try { localStorage.setItem(REFS_KEY, JSON.stringify(a)); } catch (e) { /* 無法存本機時僅存於專案 */ }
    close(); update();
  };
  $('#refDef').onclick = () => {
    state.p.refs = [];
    try { localStorage.removeItem(REFS_KEY); } catch (e) { /* ignore */ }
    close(); update();
  };
}
function helpHtml() {
  return `<div class="a4"><h2>使用說明</h2><ol style="line-height:1.9">
  <li>左側輸入工程資料、模板寬度 (2.44 / 3.05 m)、澆置混凝土 (RC / SCC)、澆置高度、牆長與側壓參數。</li>
  <li>程式自動決定：背架組合 (依澆置高度 = 組合總高 − 預澆置高)、每片背架支數、Top Beam 間距、預埋件組數，並完成全部檢核。</li>
  <li>「單元配置圖」可直接點選 Top Beam、背架、預埋件、施工平台修改配置，修改後立即重新檢核；按上方「自動設計」還原。</li>
  <li>「計算書」包含側壓力、六分板、Top Beam、三角背撐架 2D 構架分析 (桿件分析圖、應力比表)、萬向牛角調整座、壓梁、預埋螺桿、J 型螺桿預埋深度。</li>
  <li>「移模/傾倒」計算單片單面牆移動重量、重心位置 (依各品項單重與位置)、堆高機建議 (依荷重中心距折減有效荷重)、未錨定自立之傾倒分析 (風力、慣性、地坪坡度) 及所需配重塊數量；條件於左側「移模 / 傾倒分析」修改，此章節同時列入計算書第八章。堆高機規格為一般約值，實際以原廠荷重曲線為準。</li>
  <li>「數量表」依品項主檔自動計算，可手動修改數量；「品項主檔」可修改單重及計量規則。</li>
  <li>「輸出 PDF」以瀏覽器列印另存 PDF (配置圖 A3 橫式、計算書與數量表 A4)。</li>
  <li>「儲存專案 / 開啟專案」以 JSON 檔保存所有輸入與手動修改。</li></ol>
  <h3>計算說明與假設</h3><ul style="line-height:1.8">
  <li>RC 側壓 (ACI347R-14)：R &lt; 2.1 m/hr 且澆置高度 ≦ 4.2 m → P = Cw·Cc【7.2 + 785R/(T+17.8)】；R &lt; 2.1 m/hr 但高度 &gt; 4.2 m，或 2.1 ≦ R ≦ 4.5 m/hr → P = Cw·Cc【7.2 + 1156/(T+17.8) + 244R/(T+17.8)】；R &gt; 4.5 m/hr → 液壓 ρgh。兩式均須 30Cw ≦ P ≦ ρgh。SCC：P = γ·H (液壓)。</li>
  <li>三角背架模型依計算書 SAP2000 模型 (H6100@1700-New02F) 節點座標建立，前柱底為鉸支 (預埋件+前調整座)、後調整座為滾支；受壓寬度取 Top Beam 連續梁最大反力。</li>
  <li>壓梁以預埋螺桿為彈簧支承 (K=AE/L) 分析，與計算書 WinBeam 模型相同。</li>
  <li>背架螺絲 (A325) 於程式內檢核，不輸出於計算書。</li></ul></div>`;
}

buildForm();
update();
