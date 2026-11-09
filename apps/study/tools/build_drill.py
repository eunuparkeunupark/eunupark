#!/usr/bin/env python3
"""Turn the standalone SAT Vocab Drill HTML into the WhyStudy-embedded version.

Usage: python3 -I tools/build_drill.py [tools/vocab/sat_vocab_drill_src.html]
Writes app/public/vocab/drill.html and app/public/vocab/vocab.json
- adds a "내 단어장" deck fed by the parent app (postMessage)
- replaces clipboard save codes with automatic saving to the parent (Google account)
"""
import sys, os, re, json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tools/vocab/sat_vocab_drill_src.html')
s = open(src, encoding='utf-8').read()

def rep(old, new, count=1):
    global s
    if s.count(old) < 1: raise SystemExit(f'pattern not found: {old[:80]!r}')
    s = s.replace(old, new, count)

# --- deck chip
rep('<button class="chip" data-deck="trans" aria-pressed="false">전환어<small>표 배치 드릴</small></button>',
    '<button class="chip" data-deck="trans" aria-pressed="false">전환어<small>표 배치 드릴</small></button>\n'
    '        <button class="chip" data-deck="my" aria-pressed="false">내 단어장<small id="myCount">문제에서 추가한 단어</small></button>')

# --- deck data
rep('const DECKS = {vocab:ALL, math:MATH_ALL, form:FORM_ALL};\nconst IDXS  = {vocab:IDX, math:IDX_MATH, form:IDX_FORM};',
    'const MY_ALL = [];\nconst IDX_MY = new Map();\n'
    'const DECKS = {vocab:ALL, math:MATH_ALL, form:FORM_ALL, my:MY_ALL};\nconst IDXS  = {vocab:IDX, math:IDX_MATH, form:IDX_FORM, my:IDX_MY};')
rep('const DECK_LABEL = {vocab:"SAT 어휘", math:"수학 용어", form:"공식"};', 'const DECK_LABEL = {vocab:"SAT 어휘", math:"수학 용어", form:"공식", my:"내 단어장"};')
rep('const DECK_QHINT = {vocab:"이 단어의 뜻은?", math:"이 수학 용어의 뜻은?", form:"이 공식의 내용은?"};',
    'const DECK_QHINT = {vocab:"이 단어의 뜻은?", math:"이 수학 용어의 뜻은?", form:"이 공식의 내용은?", my:"이 단어의 뜻은?"};')
rep('for(const k of ["vocab","math","form"]){', 'for(const k of ["vocab","math","form","my"]){')

# --- deck switching / pool / counts
rep('$("catPanel").classList.toggle("hide", isVocab || isTrans);', '$("catPanel").classList.toggle("hide", isVocab || isTrans || cfg.deck==="my");')
rep('if(!isVocab && !isTrans) renderCatChips();', 'if(!isVocab && !isTrans && cfg.deck!=="my") renderCatChips();')
rep('''    $("catInfo").innerHTML = "선택: " + label + "<br>대상 항목 <b>" + sel + "개</b>";
    $("startBtn").disabled = sel < 4;''', '''    $("catInfo").innerHTML = "선택: " + label + "<br>대상 항목 <b>" + sel + "개</b>";
    $("startBtn").disabled = sel < (cfg.deck==="my" ? 1 : 4);''')
# distractors for my deck come from my words + the SAT vocab list
rep('''function buildChoices(item){
  const items = DECKS[state.deck];''', '''function buildChoices(item){
  const items = state.deck==="my" ? MY_ALL.concat(ALL) : DECKS[state.deck];''')
rep('$("qmode").textContent = state.deck === "vocab" ? "MEANING" : (state.deck==="math" ? "MATH" : "FORMULA");',
    '$("qmode").textContent = state.deck === "vocab" ? "MEANING" : state.deck==="my" ? "MY WORDS" : (state.deck==="math" ? "MATH" : "FORMULA");')
rep('''  } else {
    recallHtml = "<b>"+escapeHtml(item.w)+"</b> — " + escapeHtml(item.m)
      + " &nbsp;·&nbsp; 카테고리: " + escapeHtml(item.cat || "-");
  }''', '''  } else if(state.deck === "my"){
    recallHtml = "<b>"+escapeHtml(item.w)+"</b> — " + escapeHtml(item.m)
      + (item.s ? " &nbsp;·&nbsp; 유사어: " + escapeHtml(item.s) : "")
      + (item.ctx ? '<div class="ctxline">“' + escapeHtml(item.ctx) + '”</div>' : "");
  } else {
    recallHtml = "<b>"+escapeHtml(item.w)+"</b> — " + escapeHtml(item.m)
      + " &nbsp;·&nbsp; 카테고리: " + escapeHtml(item.cat || "-");
  }''')

# --- persistence: drop clipboard autosave, save to parent after every answer
rep('  $("peekTag").classList.add("hide");\n  maybeAutoSave();\n}', '  $("peekTag").classList.add("hide");\n  wsSave();\n}')
rep('function finish(){\n', 'function finish(){\n  setTimeout(wsSave, 0);\n')
rep('function renderExclUI(){\n', 'function renderExclUI(){\n  setTimeout(wsSave, 0);\n')

# hide save-code UI (saving is automatic now)
rep('<button class="ghost" id="saveBtn" style="padding:4px 10px;font-size:11px">진행 저장</button>',
    '<span class="autosave-note">자동 저장됨</span><button class="ghost hide" id="saveBtn" style="padding:4px 10px;font-size:11px">진행 저장</button>')
rep('<div class="panel" style="margin-top:16px">\n      <div class="lab">저장한 진행상황 불러오기</div>',
    '<div class="panel hide" style="margin-top:16px">\n      <div class="lab">저장한 진행상황 불러오기</div>')
# resume bar at the top of setup
rep('<section id="setup">', '''<section id="setup">
    <div class="panel hide" id="resumePanel">
      <div class="lab">이어서 하기</div>
      <div id="resumeInfo" style="font-size:14px;margin-bottom:12px"></div>
      <div class="btnrow" style="display:flex;gap:8px">
        <button class="go" id="resumeBtn" style="flex:1;margin-top:0">이어서 시작</button>
        <button class="ghost" id="resumeDropBtn">버리기</button>
      </div>
    </div>''')

css = '''
.autosave-note{font-family:"Roboto Mono",monospace;font-size:10px;letter-spacing:.1em;color:var(--ok)}
.ctxline{margin-top:6px;font-family:"Instrument Serif",Georgia,serif;font-style:italic;font-size:15px;color:rgba(43,48,60,.75);line-height:1.4}
body.embedded{padding-top:12px}
body.embedded .mast{display:none}
'''
rep('</style>', css + '</style>')

bridge = r'''
<script>
/* ===== WhyStudy bridge: data in/out via postMessage, saved to the user's Google account ===== */
let wsReady = false;
let wsPendingSession = null;
function wsSerialize(){
  if(!state || !state.queue || state.queue.length === 0 || $("quiz").classList.contains("hide")) return null;
  return {deck:state.deck, mode:state.mode, tier:state.tier, vers:state.vers||[0], cats:state.cats||[],
          total:state.total, attempts:state.attempts, correct:state.correct,
          queue:state.queue.slice(), mastered:[...state.mastered], missed:[...state.missed.entries()], at:Date.now()};
}
function wsSave(){
  if(!wsReady || window.parent === window) return;
  window.parent.postMessage({type:"ws-drill-save", session: wsSerialize(), excluded:[...excluded]}, location.origin);
}
function wsSetMy(list){
  MY_ALL.length = 0; IDX_MY.clear();
  (list||[]).forEach(v => { if(v && v.w && v.m && !IDX_MY.has(v.w)){ IDX_MY.set(v.w, MY_ALL.length); MY_ALL.push({w:v.w, m:v.m, s:v.s||"", cat:v.cat||"내 단어", ctx:v.ctx||""}); } });
  const c = document.getElementById("myCount"); if(c) c.textContent = MY_ALL.length + "개";
}
function wsResume(st){
  const items = DECKS[st.deck]; const idx = IDXS[st.deck];
  if(!items || !idx) return false;
  const ok = w => idx.has(w);
  state = {deck:st.deck, mode:"m", tier:st.tier||0, vers:st.vers||[0], cats:st.cats||[], total:st.total,
           attempts:st.attempts||0, correct:st.correct||0, queue:(st.queue||[]).filter(ok),
           mastered:new Set((st.mastered||[]).filter(ok)), missed:new Map((st.missed||[]).filter(e=>ok(e[0]))),
           current:null, answered:false, history:[], peekIndex:null};
  if(state.queue.length === 0) return false;
  cfg.mode = "m"; cfg.deck = st.deck; cfg.tier = state.tier; cfg.vers = state.vers.length ? state.vers : [0]; cfg.cats = state.cats.slice();
  [...$("setOpts").querySelectorAll(".chip")].forEach(c=>c.setAttribute("aria-pressed", c.dataset.deck===cfg.deck ? "true":"false"));
  const isVocab = cfg.deck === "vocab";
  $("verPanel").classList.toggle("hide", !isVocab);
  $("tierPanel").classList.toggle("hide", !isVocab);
  $("catPanel").classList.toggle("hide", isVocab || cfg.deck==="my");
  if(!isVocab && cfg.deck!=="my") renderCatChips();
  enterQuiz();
  return true;
}
function wsShowResume(st){
  wsPendingSession = st;
  if(!st){ $("resumePanel").classList.add("hide"); return; }
  const done = st.mastered ? st.mastered.length : 0;
  $("resumeInfo").innerHTML = "<b>" + escapeHtml(DECK_LABEL[st.deck] || st.deck) + "</b> · " + done + " / " + st.total + " 완료 · 시도 " + (st.attempts||0) + "회";
  $("resumePanel").classList.remove("hide");
}
$("resumeBtn").onclick = () => { const st = wsPendingSession; wsShowResume(null); if(st && !wsResume(st)) refreshCounts(); };
$("resumeDropBtn").onclick = () => { wsShowResume(null); state = null; wsSave(); };
window.addEventListener("message", e => {
  if(e.origin !== location.origin || !e.data) return;
  if(e.data.type === "ws-drill-init"){
    wsSetMy(e.data.my);
    excluded = new Set(e.data.excluded || []);
    wsReady = true;
    renderExclUI(); refreshCounts();
    if($("quiz").classList.contains("hide")) wsShowResume(e.data.session || null);
  } else if(e.data.type === "ws-drill-my"){
    wsSetMy(e.data.my); refreshCounts();
  }
});
if(window.parent !== window){
  document.body.classList.add("embedded");
  window.parent.postMessage({type:"ws-drill-ready"}, location.origin);
}
</script>
</body>'''
rep('</body>', bridge)

out_dir = os.path.join(ROOT, 'app/public/vocab'); os.makedirs(out_dir, exist_ok=True)
open(os.path.join(out_dir, 'drill.html'), 'w', encoding='utf-8').write(s)
m = re.search(r'const VOCAB =\s*(\[.*?\])\s*;', s, re.S)
vocab = [{'w': v[0], 'm': v[1], 's': v[2]} for v in json.loads(m.group(1))]
json.dump(vocab, open(os.path.join(out_dir, 'vocab.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print('drill.html', len(s), 'bytes; vocab.json', len(vocab), 'words')
