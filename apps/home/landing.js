// Landing: intro (Wae + tagline) -> services panel slides in from the right.
(function () {
  var body = document.body, busy = false;
  function view() { return body.dataset.view; }
  function set(v) {
    if (body.classList.contains('tableview') || view() === v || busy) return;
    busy = true; body.dataset.view = v;
    setTimeout(function () { busy = false; }, 800);
  }
  var next = function () { set('list'); }, prev = function () { set('intro'); };
  document.getElementById('goList').addEventListener('click', next);
  document.getElementById('goIntro').addEventListener('click', prev);

  // scroll / trackpad swipe
  window.addEventListener('wheel', function (e) {
    if (body.classList.contains('tableview')) return;
    var inList = e.target.closest && e.target.closest('#links');
    var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(d) < 12) return;
    if (d > 0) next(); else if (!inList || document.getElementById('links').scrollTop <= 0) prev();
  }, { passive: true });

  // drag / touch swipe
  var sx = 0, sy = 0, down = false;
  window.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest('button, a, input, textarea, dialog')) return; down = true; sx = e.clientX; sy = e.clientY; });
  window.addEventListener('pointerup', function (e) {
    if (!down) return; down = false;
    var dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) < 50 && Math.abs(dy) < 50) return;
    var d = Math.abs(dx) > Math.abs(dy) ? -dx : -dy;
    if (d > 0) next(); else prev();
  });
  window.addEventListener('pointercancel', function () { down = false; });

  window.addEventListener('keydown', function (e) {
    var t = e.target; if (t && /INPUT|TEXTAREA/.test(t.tagName) || (t && t.isContentEditable)) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { if (view() === 'intro' && !document.getElementById('unlock').matches(':focus')) next(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'Escape') prev();
  });
})();
