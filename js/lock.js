// 開啟密碼畫面 (預設密碼 0000)。密碼以 SHA-256 雜湊存在此瀏覽器的 localStorage。
// 注意：這是前端密碼，只能擋一般使用者，無法防止懂程式的人查看原始碼。
(function () {
  var KEY = 'twf_pw_hash';
  var OK_KEY = 'twf_unlocked';
  var DEFAULT_PW = '0000';

  function sha256(str) {
    function rr(n, x) { return (x >>> n) | (x << (32 - n)); }
    var K = [], H = [], i, j, p = 2, c = 0;
    function frac(x) { return ((x - Math.floor(x)) * 4294967296) | 0; }
    while (c < 64) { for (j = 2; j * j <= p; j++) if (p % j === 0) break; if (j * j > p) { if (c < 8) H[c] = frac(Math.pow(p, 1 / 2)); K[c++] = frac(Math.pow(p, 1 / 3)); } p++; }
    var b = unescape(encodeURIComponent(str)), l = b.length, w = [];
    for (i = 0; i < l; i++) w[i >> 2] |= b.charCodeAt(i) << (24 - (i % 4) * 8);
    w[l >> 2] |= 0x80 << (24 - (l % 4) * 8);
    w[((l + 8) >> 6 << 4) + 15] = l * 8;
    for (i = 0; i < w.length; i += 16) {
      var W = [], a = H.slice(0);
      for (j = 0; j < 64; j++) {
        if (j < 16) W[j] = w[i + j] | 0;
        else W[j] = (W[j - 16] + (rr(7, W[j - 15]) ^ rr(18, W[j - 15]) ^ (W[j - 15] >>> 3)) + W[j - 7] + (rr(17, W[j - 2]) ^ rr(19, W[j - 2]) ^ (W[j - 2] >>> 10))) | 0;
        var t1 = (a[7] + (rr(6, a[4]) ^ rr(11, a[4]) ^ rr(25, a[4])) + ((a[4] & a[5]) ^ (~a[4] & a[6])) + K[j] + W[j]) | 0;
        var t2 = ((rr(2, a[0]) ^ rr(13, a[0]) ^ rr(22, a[0])) + ((a[0] & a[1]) ^ (a[0] & a[2]) ^ (a[1] & a[2]))) | 0;
        a = [(t1 + t2) | 0].concat(a.slice(0, 7)); a[4] = (a[4] + t1) | 0;
      }
      for (j = 0; j < 8; j++) H[j] = (H[j] + a[j]) | 0;
    }
    var s = '';
    for (i = 0; i < 8; i++) s += ('00000000' + (H[i] >>> 0).toString(16)).slice(-8);
    return s;
  }

  function get(k, s) { try { return (s || localStorage).getItem(k); } catch (e) { return null; } }
  function set(k, v, s) { try { (s || localStorage).setItem(k, v); return true; } catch (e) { return false; } }
  function storedHash() { return get(KEY) || sha256(DEFAULT_PW); }

  var box = document.getElementById('lock');
  var form = document.getElementById('lockForm');
  var pw = document.getElementById('lockPw');
  var pw2Row = document.getElementById('lockNewRow');
  var pwNew = document.getElementById('lockNew');
  var pwNew2 = document.getElementById('lockNew2');
  var msg = document.getElementById('lockMsg');
  var title = document.getElementById('lockTitle');
  var btnCancel = document.getElementById('lockCancel');
  var mode = 'open';

  function show(m) {
    mode = m;
    title.textContent = m === 'change' ? '變更密碼' : '請輸入密碼';
    pw.placeholder = m === 'change' ? '目前密碼' : '密碼';
    pw2Row.hidden = m !== 'change';
    btnCancel.hidden = m !== 'change';
    msg.textContent = '';
    pw.value = pwNew.value = pwNew2.value = '';
    box.hidden = false;
    document.body.classList.add('locked');
    setTimeout(function () { pw.focus(); }, 0);
  }
  function hide() { box.hidden = true; document.body.classList.remove('locked'); }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (sha256(pw.value) !== storedHash()) { msg.textContent = '密碼錯誤'; pw.select(); return; }
    if (mode === 'change') {
      if (!pwNew.value) { msg.textContent = '請輸入新密碼'; return; }
      if (pwNew.value !== pwNew2.value) { msg.textContent = '兩次輸入的新密碼不同'; return; }
      if (!set(KEY, sha256(pwNew.value))) { msg.textContent = '此瀏覽器無法儲存密碼'; return; }
    }
    set(OK_KEY, '1', sessionStorage);
    hide();
  });
  btnCancel.addEventListener('click', hide);
  var bPw = document.getElementById('bPw');
  if (bPw) bPw.addEventListener('click', function () { show('change'); });

  if (get(OK_KEY, sessionStorage) === '1') hide(); else show('open');
})();
