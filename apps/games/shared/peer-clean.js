/* 상대(PeerJS·MQTT·파티 문서)가 보낸 값을 받는 입구: 문자열의 < > " ` 를 전각 글자로 바꿔 화면에서 HTML 이 되지 않게 한다.
   packages/wae-ui/wae-peer.js 의 cleanPeer 와 같은 규칙(게임은 모듈이 아니라 전역 함수로 쓴다). 바이너리는 그대로 둔다. */
(function () {
  var BAD = /[<>"`]/, ALL = /[<>"`]/g, TO = { '<': '＜', '>': '＞', '"': '”', '`': '｀' };
  function text(s) { return BAD.test(s) ? s.replace(ALL, function (c) { return TO[c]; }) : s; }
  function clean(v, d) {
    if (typeof v === 'string') return text(v);
    if (!v || typeof v !== 'object') return v;
    if (d > 40) return null;
    if (Array.isArray(v)) { for (var i = 0; i < v.length; i++) if (typeof v[i] === 'string' || typeof v[i] === 'object') v[i] = clean(v[i], d + 1); return v; }
    var p = Object.getPrototypeOf(v); if (p !== Object.prototype && p !== null) return v;
    Object.keys(v).forEach(function (k) {
      if (k === '__proto__') { delete v[k]; return; }
      var x = v[k], nk = text(k), nx = typeof x === 'string' || typeof x === 'object' ? clean(x, d + 1) : x;
      if (nk !== k) { delete v[k]; v[nk] = nx; } else if (nx !== x) v[k] = nx;
    });
    return v;
  }
  window.WhyClean = function (v) { return clean(v, 0); };
})();
