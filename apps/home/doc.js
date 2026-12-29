// 글 페이지(약관·개인정보·계정 삭제): 언어 고르기(?lang= → 공통 언어 쿠키 → 브라우저)와 문의처
(function () {
  // 앱스토어·개인정보 처리방침에 공개하는 문의 이메일. 비어 있으면 "준비 중"으로 보인다
  var CONTACT = 'help@eunupark.com';
  var m = /(?:^|;\s*)wae_lang=(en|ko)/.exec(document.cookie), q = new URLSearchParams(location.search).get('lang');
  var lang = q === 'en' || q === 'ko' ? q : m ? m[1] : /^ko/i.test(navigator.language) ? 'ko' : 'en';
  function paint() {
    document.documentElement.lang = lang;
    document.querySelectorAll('article').forEach(function (a) { a.hidden = a.lang !== lang; });
    document.querySelectorAll('[data-lang]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === lang)); });
    document.querySelectorAll('[data-ko]').forEach(function (a) { if (!a.dataset.en) a.dataset.en = a.textContent; a.textContent = a.dataset[lang]; });
    document.title = document.querySelector('article:not([hidden]) h1').textContent + ' · Eunu Park';
    document.querySelectorAll('.contact').forEach(function (c) {
      if (!CONTACT) { c.textContent = c.closest('article').lang === 'ko' ? '준비 중' : 'coming soon'; return; }
      var a = document.createElement('a'); a.href = 'mailto:' + CONTACT; a.textContent = CONTACT; c.replaceChildren(a);
    });
  }
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-lang]'); if (b) { lang = b.dataset.lang; paint(); } });
  paint();
})();
