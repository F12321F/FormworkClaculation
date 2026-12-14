/* 三角背架單面牆模設計 APP — 材料、斷面、品項主檔與預設值
 * 單位：長度 cm、力 kgf、應力 kgf/cm2（除另有註明）
 * 來源：單面牆模計算書-20260522-新背架(RC L244 H610 P3522).xls、單面牆模-重量計算表.xlsm、
 *       RC-244 / RC-305 / SCC-244 標準圖、三角背架構件圖、CJ12 重量計算表
 */
'use strict';

const G = 9.81; // kN → t 換算用

// ---------- 斷面性質 (三角背撐架、壓梁、平台) ----------
const SECTIONS = {
  // As：剪力面積 (同 SAP2000 AS2，分析計入剪力變形)；角撐鋼板以平面應力板 t=2cm 模擬 (見 calc.js frameGeometry)
  DC150: { name: '雙C 150×75×6.5×10', A: 47.42, I: 1722, Z: 230, As: 19.5, E: 2040000, Fy: 2520, sap: 'DC-150X75X6.5X10' },
  DC125: { name: '雙C 125×65×6×8', A: 34.22, I: 848, Z: 135.6, As: 15, E: 2040000, Fy: 2520, sap: 'DC-125X65X6X8' },
  REC125: { name: '扁方管 125×75×T6.0', A: 21.63, I: 428, Z: 68.5, As: 15, E: 2040000, Fy: 2520, sap: '125X75XT6.0' },
  SQ60: { name: '方管 60×60×T4.0', A: 8.96, I: 47.07, Z: 15.69, As: 4.8, E: 2040000, Fy: 2520, sap: '60X60XT4.0' },
  PIPE48: { name: '鋼管 Ø48.3×T1.8', A: 2.63, I: 7.03, Z: 2.91, As: 1.32, E: 2040000, Fy: 2520, sap: '48.3XT1.8' },
};

// ---------- 壓梁斷面 (標準 雙C150；3.0m 仍不足時依序加大) ----------
// 雙C180、雙C200 依 CNS/JIS 槽鋼單支性質 ×2 (C180×75×7×10.5：A27.20 Ix1380 Zx153；C200×80×7.5×11：A31.33 Ix1950 Zx195)
const PB_SECTIONS = [
  { key: 'DC150', name: '雙C150×75×6.5×10', spec: '雙C槽鋼150×75×6.5×10mm', A: 47.42, I: 1722, Z: 230, kgm: 36.51 },
  { key: 'DC180', name: '雙C180×75×7×10.5', spec: '雙C槽鋼180×75×7×10.5mm', A: 54.40, I: 2760, Z: 306, kgm: 42.70 },
  { key: 'DC200', name: '雙C200×80×7.5×11', spec: '雙C槽鋼200×80×7.5×11mm', A: 62.66, I: 3900, Z: 390, kgm: 49.18 },
];

// ---------- 預設設計參數 ----------
const DEFAULTS = {
  project: {
    client: '', name: '', subName: '', sales: '', drafter: '', drawingNo: 'SUCOOT-00A-F01',
    date: new Date().toISOString().slice(0, 10), designer: '',
  },
  wall: {
    concrete: 'RC',      // RC | SCC
    panelWidth: 244,     // 244 | 305 (cm)
    pourHeight: 610,     // 澆置高度 (cm)
    prePour: 30,         // 底部預澆置高度 (cm)
    plyExt: 31,          // 模板下延 (覆蓋預澆置) (cm)
    wallLength: 3000,    // 牆長 (cm)：總配置圖全長片數 = 牆長 ÷ 模板寬 (無條件進位)
    panels: 1,           // 數量表片數 (與牆長無關)；空白 = 全長片數
    wallThick: 100,      // 牆厚 (cm) 僅繪圖用
    combo: 'auto',       // auto | ULM | LM | UM | M
  },
  load: {
    gamma: 2.4,          // 混凝土單位重 t/m3
    R: 1.5,              // 澆置速度 m/hr
    T: 28,               // 澆置溫度 °C
    Cw: 1.0, Cc: 1.0,
    sccHead: null,       // SCC 側壓計算高度 (cm)，null=澆置高度
    persons: 3, personW: 100, toolW: 50, platformWidth: 60, // 施工平台活載
  },
  ply: { t: 1.8, E: 70000, Fb: 140, Fv: 12, defLimit: 0.3 },
  tb: { Z: 26.2, A: 5.63, I: 175.4, E: 2040000, Fb: 2160, Fv: 1440, Ma: 5.5, Va: 17, defRatio: 360, topEdge: 10.5, botEdge: 10, candidates: [30.5, 30, 25, 24.4, 20, 14] },
  frame: { limitRatio: 1.0, defLimit: 0.5 },
  jack: { allow: 35575 },              // 下調整座容許荷載 kgf (Fy·A/2)
  pbeam: { A: 47.42, I: 1722, Z: 230, E: 2040000, Fb: 1512, Fv: 1008, length: 220, bearing: 17, defRatio: 360, defMax: 0.32 },
  anchor: {
    dia: 2.6, rodLen: 66.5, Erod: 2040000, // 螺桿彈簧
    breaking: 43368, sf: 2.0,              // Ø26 螺桿試驗破壞荷重 kgf / 安全係數
    spacing: 30, nPerFrame: 'auto', offset: 0, // 每支背架預埋件數；offset：群組相對背架中心偏移 (cm)
    fc: 280, hef: 55, caMin: 22, psiC: 1.25, kc: 10, phi: 0.75, loadFactor: 1.2,
    demandMode: 'group',                   // group=群組總拉力 | single=單支最大
  },
  bolt: { dia: 1.5875, Ft: 3094, Fv: 1476, lever: 10 }, // 5/8" A325：Ft=44ksi、Fv=21ksi (ASD)；lever=接頭螺栓力臂 cm (假設)
  design: { framesPerPanel: 'auto', cantilever: null },
  // 移模安全評估：Vwork/Vstore 風速 m/s、Cf 風力係數、ah 水平慣性 (g)、slope 地坪坡度 %、fsOT 傾倒安全係數、
  // mu 調整座與地坪摩擦係數、cwBlock 配重塊單重 kg、cwY 配重位置距六分板面 cm (空白 = 後調整座前 15cm)、
  // sfLoad 堆高機荷重安全係數 (含動態)、derate 堆高機附屬裝置/揚程折減、extra 其他附加重量 kg、excl 不計入品項
  move: { Vwork: 10, Vstore: 25, Cf: 1.5, ah: 0.1, slope: 1, fsOT: 1.5, mu: 0.3, cwBlock: 500, cwY: null, sfLoad: 1.25, derate: 1.0, extra: 0, excl: null },
  options: { cornerPage: false, includeWasher: false, platforms: 2, corners: { outer: 0, inner: 0, ends: 2 } },
};

// 背架組合：U=上層0.75m, M=中層4.0m, L=下層1.5m；含下調整座總高 (cm)
const COMBOS = {
  ULM: { key: 'ULM', label: '上+中+下 (H=6.59m)', upper: true, lower: true, total: 659, base: 268.2, base2: 280.7 },
  LM: { key: 'LM', label: '中+下 (H=5.84m)', upper: false, lower: true, total: 584, base: 268.2, base2: 280.7 },
  UM: { key: 'UM', label: '上+中 (H=5.08m)', upper: true, lower: false, total: 508, base: 193.2, base2: 205.7 },
  M: { key: 'M', label: '中 (H=4.33m)', upper: false, lower: false, total: 433, base: 193.2, base2: 205.7 },
};

// ---------- 品項主檔 ----------
// basis：計量基準 frame=每支背架, panel=每片模板, tb=每支Top Beam, cross=Top Beam×背架交點,
//        anchor=每組預埋件, channel=每支槽鋼, ply=六分板片數, tierU/tierM/tierL=該層背架數, bolt=螺絲數
const ITEMS = [
  { id: 'fU', code: 'FA-C0017-1', name: '三角背撐架', spec: '上層H=0.75m', w: 35.07, basis: 'tierU', f: 1 },
  { id: 'fM', code: 'FA-C0018-1', name: '三角背撐架', spec: '中層H=4.0m', w: 413.94, basis: 'tierM', f: 1 },
  { id: 'fL', code: 'FA-C0019-1', name: '三角背撐架', spec: '下層H=1.5m', w: 246.86, basis: 'tierL', f: 1 },
  { id: 'jF', code: 'FA-C0027-5', name: '萬向牛角調整座', spec: '下調整座Ø63×460mm成品 實心藍漆', w: 21.99, basis: 'frame', f: 1 },
  { id: 'pF', code: 'FA-C0023-5', name: '前下調銜接板(L 型)', spec: '前方L型下調銜接版(成品)藍漆', w: 0, basis: 'frame', f: 1 },
  { id: 'jR', code: 'FA-C0026-5', name: '萬向牛角調整座', spec: '下調整座Ø63×460mm成品 實心藍漆', w: 20.88, basis: 'frame', f: 1 },
  { id: 'pR', code: 'FA-C0024-5', name: '後下調銜接板', spec: '後方下調銜接版(成品)藍漆', w: 0, basis: 'frame', f: 1 },
  { id: 'bS', code: '', name: 'Ø5/8" 螺絲組 (A325)', spec: '螺絲 5/8"×2-1/2" + 螺帽 5/8"×27×15mm 2H (若加華司，需注意螺絲長度是否足夠)', w: 0.18, basis: 'bolt', f: 1 },
  { id: 'bW', code: '', name: '三角背撐架-華司', spec: '新版背架孔徑18mm (看業務需求)', w: 0, basis: 'washer', f: 2 },
  { id: 'pb22', code: '', name: '壓梁', spec: '雙C槽鋼150×75×6.5×10mm，L=2.2m', w: 80, basis: 'pbeam220', f: 1 },
  { id: 'pb24', code: 'FA-B15075652400-1', name: '壓梁', spec: '雙C槽鋼150×75×6.5×10mm，L=2.4m', w: 87.62, basis: 'pbeam240', f: 1 },
  { id: 'hoist', code: '', name: '吊點-螺絲及螺帽', spec: '5/8"×140mm + 螺帽', w: 0.22, basis: 'frame', f: 1 },
  { id: 'tb24', code: 'TP24', name: '上頂梁 (Top Beam)', spec: '135 × 50 × t2.3mm  L2.4m', w: 13.26, basis: 'tb244', f: 1 },
  { id: 'tb30', code: 'TP30', name: '上頂梁 (Top Beam)', spec: '135 × 50 × t2.3mm  L3.0m', w: 16.32, basis: 'tb305', f: 1 },
  { id: 'tpH', code: 'TP-H', name: 'TB-H 夾', spec: 'Ø1/2" × 3"', w: 0.22, basis: 'cross', f: 2 },
  { id: 'plPost', code: '', name: '施工平台用立桿', spec: 'Ø48.6mm × 1.8t × 1500mm', w: 3.11, basis: 'platform', f: 1 },
  { id: 'plRail24', code: '', name: '施工平台用護欄', spec: 'Ø48.6mm × 1.8t × 2400mm', w: 0, basis: 'platform244', f: 1 },
  { id: 'plRail30', code: '', name: '施工平台用護欄', spec: 'Ø48.6mm × 1.8t × 3000mm', w: 6.54, basis: 'platform305', f: 1 },
  { id: 'plDeck24', code: '', name: '施工平台用踏板', spec: '215mm × 2420mm × 1.2t', w: 8.35, basis: 'panel244', f: 3 },
  { id: 'plDeck30', code: '', name: '施工平台用踏板', spec: '215mm × 3000mm × 1.2t', w: 11.5, basis: 'panel305', f: 3 },
  { id: 'plat', code: 'FA-C0016-1', name: 'TSF-2 用平台', spec: '新版三角背撐架施工平台 熱浸', w: 9.0, basis: 'platform', f: 1 },
  { id: 'gip2', code: '', name: '錏管', spec: 'Ø48.3×1.8T L=2.0m 鍍鋅 (橫向)', w: 4.14, basis: 'panel', f: 2 },
  { id: 'gip3', code: '', name: '錏管', spec: 'Ø48.3×1.8T L=3.0m 鍍鋅 (斜撐)', w: 6.21, basis: 'panel', f: 1 },
  { id: 'chan', code: '', name: '槽鋼', spec: '75×40×5×7mm L=2.0m(鉆孔)，藍漆', w: 13.84, basis: 'channel', f: 1 },
  { id: 'tie', code: '', name: '五分螺桿', spec: 'TR-81 Ø17(鋼)×1.1m 黑 (S45C)', w: 0, basis: 'panel', f: 36 },
  { id: 'wn', code: '', name: '盤帽', spec: 'WN-94，Ø17mm(鋼) 電', w: 0.57, basis: 'panel', f: 72 },
  { id: 'clamp', code: '', name: '單邊緊結', spec: 'CP-08單通用90˚(C)，螺絲組鍍鋅', w: 0.31, basis: 'bclamp', f: 1 },
  { id: 'clS', code: '', name: '緊結螺絲(短)', spec: '1/2"~12牙×20mmL', w: 0.03, basis: 'bclamp', f: 1 },
  { id: 'clN', code: '', name: '緊結螺帽', spec: '1/2"~12牙×19×8t', w: 0.02, basis: 'bclamp', f: 1 },
  { id: 'swivel', code: '', name: '鋼管緊結', spec: 'CP-08S通用90˚(C)，螺絲組鍍鋅', w: 0.63, basis: 'swivel', f: 1 },
  { id: 'ply24', code: '', name: '六分板', spec: '2440×1220mm×18t', w: 45, basis: 'ply244', f: 1 },
  { id: 'ply30', code: '', name: '六分板', spec: '3050×1525mm×18t', w: 55.84, basis: 'ply305', f: 1 },
  { id: 'aRod', code: 'FA-BS-261200-B0', name: '預埋件組-螺桿', spec: 'Ø26mm(珠)×1.2m黑 (SCM440)', w: 4.62, basis: 'anchor', f: 1 },
  { id: 'aNut', code: '', name: '預埋件組-六角螺母', spec: 'Ø26mm(珠)×60mm對邊43mm', w: 0.83, basis: 'anchor', f: 1 },
  { id: 'aPl', code: 'FA-PL1201201530-0', name: '預埋件組-方形華司', spec: '120mm×120mm×t:15mm，孔Ø30mm', w: 1.0, basis: 'anchor', f: 1 },
  { id: 'aJ', code: '', name: 'J 型螺桿', spec: 'Ø26(珠)黑 (SCM440)，預埋深度0.55m', w: 0, basis: 'anchor', f: 1 },
  { id: 'aCone', code: '', name: 'CONE-L', spec: 'CONE-LØ26(珠)×130mm電', w: 0.92, basis: 'anchor', f: 1 },
  { id: 'castU', code: 'FA-C0033-5(1版)', name: 'U型移模輪', spec: '藍漆', w: 7.41, basis: 'frame', f: 1 },
  { id: 'castT', code: 'FA-C0030-5(1版)', name: '三角移模輪', spec: '藍漆', w: 15.19, basis: 'frame', f: 1 },
  // 轉角 / 牆端 (選用頁面)
  { id: 'cornerB', code: 'H7-125278-5', name: '角隅連接器 (客製)', spec: '母邊，藍漆，雙C槽鋼125×65mm', w: 10.05, basis: 'corner', f: 0 },
  { id: 'endBr', code: 'H7-CO5802-5', name: '緊結式側撐連接器', spec: '380~580mm', w: 4.55, basis: 'end', f: 0 },
];

// 背架螺絲數 (每處接合)：每支背架有前、後下調整座各 1 處，下/中層接合 2 處 (前柱、斜桿)，中/上層接合 1 處 (前柱)；
// 槽鋼每支與每支背架接合 1 處。例 (上+中+下、5 支槽鋼)：2×6 + 2×6 + 1×4 + 5×2 = 38 支/背架 (同 CJ12)
const BOLTS_PER_JOINT = { jack: 6, LM: 6, MU: 4, channel: 2 };
const JOINTS_PER_FRAME = { jack: 2, LM: 2, MU: 1 };

// ---------- 型錄品名對照 (實固-模板系統目錄 2022-12) ----------
// 數量表品項與型錄產品相同、但名稱不同者：畫面以紅字顯示待使用者確認 (不自訂名稱)；
// 主檔品名改成與型錄相同後紅字即消失。
// old = 改名前的舊名稱：畫面上以灰字備註供核對新舊名稱，輸出 PDF 不顯示。
const CATALOG_NAME = {
  jF: { name: '萬向牛角調整座', page: 18, old: '前下調整座', note: '型錄實心牙棒 Ø63×460mm' },
  jR: { name: '萬向牛角調整座', page: 18, old: '後下調整座', note: '型錄實心牙棒 Ø63×460mm' },
  pF: { name: '前下調銜接板(L 型)', page: 18, old: '銜接底座版-直' },
  pR: { name: '後下調銜接板', page: 18, old: '銜接底座版-斜' },
  bS: { name: 'Ø5/8" 螺絲組', page: 5, old: '三角背撐架-螺絲(A325)、三角背撐架-螺母(A325)', note: '型錄螺絲 A325 與螺帽 2H 合為一組；背架各層以 Ø5/8" 螺絲組鎖固 (p.17)' },
  pb22: { name: '壓梁', page: 18, old: '三角背撐架 壓梁' }, pb24: { name: '壓梁', page: 18, old: '三角背撐架 壓梁' }, pbX: { name: '壓梁', page: 18, old: '三角背撐架 壓梁' },
  tb24: { name: '上頂梁 (Top Beam)', page: 11, old: 'Top Beam' }, tb30: { name: '上頂梁 (Top Beam)', page: 11, old: 'Top Beam' },
  tpH: { name: 'TB-H 夾', page: 14, old: '固定器-H型鋼', note: '日後改新款 (取代 TB-H 夾及 TB-B 夾)，請於品項主檔修改' },
  plat: { name: 'TSF-2 用平台', page: 18, old: '施工平台' },
  swivel: { name: '鋼管緊結', page: 23, old: '萬向活扣', note: '與單邊緊結、蜂巢鋼緊結不同' },
  aJ: { name: 'J 型螺桿', page: 18, old: '預埋件耗材-J型螺桿' },
  aCone: { name: 'CONE-L', page: 18, old: '預埋件組-蓮霧頭' },
  cornerB: { name: '角隅連接器 (客製)', page: 9, old: '角隅連接器B', note: '型錄母邊-雙C槽鋼125×65mm' },
};
/** 品項與型錄名稱不符時回傳型錄資料，否則 null (以型錄名稱開頭、後加註者視為相符) */
function catalogMismatch(r) {
  const c = CATALOG_NAME[r.id];
  return c && !String(r.name).trim().startsWith(c.name) ? c : null;
}
/** 舊名稱 (畫面備註用)；品名仍為舊名時不重複顯示 */
function catalogOld(r) {
  const c = CATALOG_NAME[r.id];
  return c && c.old && String(r.name).trim() !== c.old ? c.old : '';
}

if (typeof module !== 'undefined') module.exports = { SECTIONS, PB_SECTIONS, DEFAULTS, COMBOS, ITEMS, BOLTS_PER_JOINT, JOINTS_PER_FRAME, G, CATALOG_NAME, catalogMismatch, catalogOld };
