// 설정 창(I 로 열고 닫음, Esc 로도 닫음): 소리(전체·BGM·효과음·사람 목소리·내 마이크), 마이크 장치, 잡음 줄이기(끄기·보통·강하게), 마우스 감도·상하 반전, 시야각(FOV), 해상도, 이름표, 화면 흔들림, 로비로 나가기.
// 값은 이 브라우저(localStorage epw.set)에 남는다.
import { TIER, setTier, Q } from './quality.js';
import { shared } from './shared.js';
const KEY = 'epw.set';
const DEF = { master: 1, bgm: 0.5, sfx: 1, voice: 1, micVol: 1, micId: '', nr: 1, sens: 1, invY: false, fov: 70, res: 1, tags: true, shake: true, perf: false, fps: 0 };
export const prefs = (() => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEF }; } })();
const subs = new Set();
export const onPrefs = (f) => { subs.add(f); f(prefs); return () => subs.delete(f); };
function save(patch) {
  Object.assign(prefs, patch);
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {}
  for (const f of subs) f(prefs);
}

const pct = (v) => Math.round(v * 100) + '%';
const fovTxt = (v) => (v >= 110 ? 'Quake Pro' : v === 70 ? 'Normal' : String(v));

export const createSettings = shared((A) => {
  const { root } = A;
  root.innerHTML = `<div class="sp" role="dialog" aria-label="설정">
    <h2><span class="hl k">설</span><span class="hl g">정</span></h2>
    <h4>소리</h4>
    ${slider('master', '전체 소리', 0, 1, 0.01)}
    ${slider('bgm', '배경 음악', 0, 1, 0.01)}
    ${slider('sfx', '효과음', 0, 1, 0.01)}
    ${slider('voice', '사람들 목소리', 0, 1, 0.01)}
    ${slider('micVol', '내 목소리', 0, 2, 0.01)}
    <label class="row"><span>마이크</span><select data-k="micId"><option value="">기본 마이크</option></select></label>
    <label class="row"><span>잡음 줄이기</span><select data-k="nr" data-num="1"><option value="0">끄기</option><option value="1">보통</option><option value="2">강하게</option></select></label>
    <h4>조작</h4>
    ${slider('sens', '마우스 감도', 0.2, 3, 0.05)}
    <label class="row"><span>상하 반전</span><input type="checkbox" data-k="invY"></label>
    <h4>화면</h4>
    <div class="row g"><span>그래픽</span><div class="gfx">${[['low', '하'], ['mid', '중'], ['high', '상']].map(([k, l]) => `<button type="button" data-g="${k}"${k === TIER ? ' class="on"' : ''}>${l}</button>`).join('')}</div></div>
    <div class="gfx-note">${{ low: '그림자 없음 · 가까운 곳만 그림', mid: Q.touch ? '휴대폰용: 발밑 그림자 · 75m 까지 그림' : '기본', high: Q.touch ? '실그림자 · 무거움' : '반사 · AO · 색 보정, 고사양 PC 권장' }[TIER]}</div>
    ${slider('fov', '시야각 (FOV)', 50, 110, 1)}
    ${slider('res', '해상도', 0.5, 1, 0.05)}
    <label class="row"><span>프레임</span><select data-k="fps" data-num="1"><option value="0">자동</option><option value="60">60</option><option value="30">30 (배터리 절약)</option></select></label>
    <label class="row"><span>이름표</span><input type="checkbox" data-k="tags"></label>
    <label class="row"><span>화면 흔들림</span><input type="checkbox" data-k="shake"></label>
    <label class="row"><span>성능 표시</span><input type="checkbox" data-k="perf"></label>
    <div class="row"><span>차단한 사람</span><button type="button" class="w-btn w-sm" data-b="blocked">보기</button></div>
    <div class="btns"><button type="button" data-b="lobby">로비로 나가기</button><button type="button" class="go" data-b="back">게임으로</button></div>
  </div>`;
  function slider(k, label, min, max, step) {
    return `<label class="row"><span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}"><em data-v="${k}"></em></label>`;
  }
  const fmt = { fov: fovTxt, sens: (v) => v.toFixed(2) + 'x' };
  const paint = () => {
    for (const el of root.querySelectorAll('[data-k]')) {
      const k = el.dataset.k;
      if (el.type === 'checkbox') el.checked = !!prefs[k];
      else if (el.tagName !== 'SELECT' || el.dataset.num) el.value = prefs[k];
      const em = root.querySelector(`[data-v="${k}"]`); if (em) em.textContent = (fmt[k] || pct)(+prefs[k]);
    }
  };
  root.addEventListener('input', (e) => {
    const el = e.target, k = el.dataset.k; if (!k) return;
    save({ [k]: el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? (el.dataset.num ? +el.value : el.value) : +el.value });
    paint();
  });
  root.addEventListener('click', (e) => {
    const g = e.target.closest('[data-g]');
    if (g) { // 그래픽 단계는 다시 불러와야 적용된다(로비를 건너뛰고 바로 공원으로)
      if (g.dataset.g === TIER) return;
      setTier(g.dataset.g);
      // 다시 불러와도 지금 자리·시점 그대로 시작하게(main.js 가 읽고 지움)
      const W = window.__world;
      if (W) try { sessionStorage.setItem('epw.resume', JSON.stringify({ x: W.P.x, z: W.P.z, ry: W.P.ry, yaw: W.camYaw, pitch: W.camPitch, view: W.view, t: Date.now() })); } catch {}
      const u = new URL(location.href); u.searchParams.set('enter', ''); u.searchParams.delete('gfx'); location.replace(u.href);
      return;
    }
    const b = e.target.closest('[data-b]'); if (e.target === root) return close();
    if (!b) return;
    if (b.dataset.b === 'back') close();
    else if (b.dataset.b === 'lobby') A.onLobby();
    else if (b.dataset.b === 'blocked') A.onBlocked?.();
  });

  const sel = root.querySelector('select');
  async function listMics() {
    try {
      const ds = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
      sel.innerHTML = '<option value="">기본 마이크</option>' + ds.filter((d) => d.deviceId && d.deviceId !== 'default')
        .map((d, i) => `<option value="${d.deviceId.replace(/"/g, '')}">${(d.label || '마이크 ' + (i + 1)).replace(/[<>&]/g, '')}</option>`).join('');
      sel.value = ds.some((d) => d.deviceId === prefs.micId) ? prefs.micId : '';
    } catch {}
  }

  let open = false;
  function show() {
    if (open || !A.canOpen?.()) return;
    open = true; root.hidden = false; paint(); listMics();
    A.controls.unlock();
  }
  function close() {
    if (!open) return;
    open = false; root.hidden = true;
    A.controls?.relock?.(); // 닫는 클릭 안에서 바로 다시 잠근다(Esc 로 닫으면 브라우저가 막아서 다음 클릭에)
  }
  // I 로 열고 닫는다(잠겨 있었으면 닫을 때 다시 잠금). Esc 는 열려 있을 때 닫기만
  addEventListener('keydown', (e) => {
    const isI = (e.key === 'i' || e.key === 'I') && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (!isI && !(e.key === 'Escape' && open)) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
    e.preventDefault();
    if (e.repeat) return;
    open ? close() : show();
  });
  return { show, close, get open() { return open; } };
});
