/* WhyGames shared system: ONE Google login + ONE party for every game.
   Include in the hub and in each game (same origin, so login + party carry over):
     <script src="/shared/config.js"></script>
     <script src="/shared/whygames.js"></script>

   WhyAuth.user                  -> {uid, name, email, picture} | null
   WhyAuth.onChange(cb)          -> cb(user) now and on every change
   WhyAuth.signIn() / signOut()
   WhyAuth.userKey(name)         -> per-account localStorage key

   WhyParty.current              -> {code, hostUid, game, status, members:{uid:{name,photo}}} | null
   WhyParty.isHost / WhyParty.memberList()
   WhyParty.onChange(cb)
   WhyParty.create() / join(code) / leave()
   WhyParty.setGame(gameId, status)   (host only; status: "lobby" | "playing")

   WhyProfile.data               -> {character:{skin,hair,hairColor,shirt,shirtColor}, games:{<id>:{trophies,wins,losses}}}
   WhyProfile.onChange(cb)
   WhyProfile.saveCharacter(look)
   WhyProfile.reportResult(gameId, win)   -> call when a real (non-practice) match ends
   WhyProfile.tierOf(trophies)   -> {name, color}
   Signed out, the profile lives in this browser; on sign-in it moves to the account (Firestore users/{uid}).
*/
(function () {
  var SCRIPT_SRC = (document.currentScript && document.currentScript.src) || location.href;
  var cfg = (window.WHYGAMES_CONFIG || {}).firebase || {};
  var PARTY_KEY = "whygames.party";
  var V = "10.12.2";
  var ready = !!(cfg.apiKey && cfg.projectId);

  /* SSO (auth.eunupark.com): *.eunupark.com 에서는 세션 쿠키 -> 커스텀 토큰으로 Firebase 로그인한다.
     커스텀 토큰 사용자는 User 에 이름/이메일/사진이 없어서 세션 프로필을 함께 쓴다. */
  var SSO_ORIGIN = "https://auth.eunupark.com";
  var ssoHost = /(^|\.)eunupark\.com$/i.test(location.hostname);
  var PROFILE_KEY = "wae_sso_profile";
  var sso = null, ssoProfile = null, ssoReady = !ssoHost;
  function loadSsoProfile() { try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || "null"); } catch (e) { return null; } }
  function saveSsoProfile(p) { try { p ? localStorage.setItem(PROFILE_KEY, JSON.stringify(p)) : localStorage.removeItem(PROFILE_KEY); } catch (e) {} }
  // 통합 Firebase 프로젝트에서 다른 앱과 겹치지 않도록 컬렉션에 games_ 접두사를 쓴다
  var COL_USERS = "games_users", COL_PARTIES = "games_parties";

  var authL = [], partyL = [];
  var WhyAuth = {
    configured: ready, ready: false, user: null,
    onChange: function (cb) { authL.push(cb); cb(WhyAuth.user); },
    userKey: function (n) { return "whygames:" + (WhyAuth.user ? WhyAuth.user.uid : "guest") + ":" + n; }
  };
  var WhyParty = {
    current: null, isHost: false,
    onChange: function (cb) { partyL.push(cb); cb(WhyParty.current); },
    memberList: function () {
      var m = (WhyParty.current && WhyParty.current.members) || {};
      return Object.keys(m).map(function (id) { return Object.assign({ uid: id }, m[id]); });
    }
  };
  /* ---------- profile: character look + per-game trophies ---------- */
  var LOCAL_PROFILE = "whygames.profile";
  var TIERS = [[2500, "Master", "#d6337f"], [2000, "Diamond", "#3b82f6"], [1500, "Platinum", "#14a3a3"],
               [1000, "Gold", "#d4a017"], [500, "Silver", "#9a9a9a"], [0, "Bronze", "#9a6a4a"]];
  var profL = [];
  function readLocal() { try { return JSON.parse(localStorage.getItem(LOCAL_PROFILE)) || {}; } catch (e) { return {}; } }
  function writeLocal(d) { try { localStorage.setItem(LOCAL_PROFILE, JSON.stringify(d)); } catch (e) {} }
  var WhyProfile = {
    data: Object.assign({ character: null, games: {} }, readLocal()),
    onChange: function (cb) { profL.push(cb); cb(WhyProfile.data); },
    tierOf: function (t) { t = t || 0; for (var i = 0; i < TIERS.length; i++) if (t >= TIERS[i][0]) return { name: TIERS[i][1], color: TIERS[i][2] }; },
    game: function (id) { return (WhyProfile.data.games || {})[id] || { trophies: 0, wins: 0, losses: 0 }; }
  };
  function emitProfile() { profL.forEach(function (cb) { cb(WhyProfile.data); }); }
  // remote write hook, replaced once Firebase is up and a user is signed in
  var remoteSave = null;
  WhyProfile.saveCharacter = function (look) {
    WhyProfile.data.character = look; writeLocal(WhyProfile.data); emitProfile();
    return remoteSave ? remoteSave({ character: look }) : Promise.resolve();
  };
  WhyProfile.reportResult = function (id, win) {
    var g = Object.assign({ trophies: 0, wins: 0, losses: 0 }, WhyProfile.game(id));
    g.trophies = Math.max(0, g.trophies + (win ? 30 : -15));
    if (win) g.wins++; else g.losses++;
    WhyProfile.data.games = Object.assign({}, WhyProfile.data.games); WhyProfile.data.games[id] = g;
    writeLocal(WhyProfile.data); emitProfile();
    var up = { games: {} }; up.games[id] = g;
    return remoteSave ? remoteSave(up) : Promise.resolve();
  };
  window.WhyAuth = WhyAuth; window.WhyParty = WhyParty; window.WhyProfile = WhyProfile;

  function emitAuth() { authL.forEach(function (cb) { cb(WhyAuth.user); }); }
  function emitParty() {
    WhyParty.isHost = !!(WhyParty.current && WhyAuth.user && WhyParty.current.hostUid === WhyAuth.user.uid);
    partyL.forEach(function (cb) { cb(WhyParty.current); });
  }
  function noCfg() { return Promise.reject(new Error("Firebase 설정이 필요해요 (shared/config.js)")); }

  if (!ready) {
    ["signIn", "signOut"].forEach(function (k) { WhyAuth[k] = noCfg; });
    ["create", "join", "leave", "setGame"].forEach(function (k) { WhyParty[k] = noCfg; });
    return;
  }

  function load(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s);
    });
  }
  var base = "https://www.gstatic.com/firebasejs/" + V + "/firebase-";
  var boot = load(base + "app-compat.js").then(function () {
    return Promise.all([load(base + "auth-compat.js"), load(base + "firestore-compat.js")]);
  }).then(function () {
    firebase.initializeApp(cfg);
    return { auth: firebase.auth(), db: firebase.firestore(), F: firebase.firestore.FieldValue };
  });

  var ssoLoad = ssoHost
    ? import(SSO_ORIGIN + "/client.js").then(function (m) { sso = m; }, function (e) { sso = null; console.warn("SSO 클라이언트를 불러오지 못해 기존 로그인으로 동작합니다", e); })
    : Promise.resolve();

  var fb, unsub = null;
  function me() { var u = WhyAuth.user; return { name: u.name || "Player", photo: u.picture || "" }; }
  function ref(code) { return fb.db.collection(COL_PARTIES).doc(code); }
  function remember(code) { try { code ? localStorage.setItem(PARTY_KEY, code) : localStorage.removeItem(PARTY_KEY); } catch (e) {} }
  function saved() { try { return localStorage.getItem(PARTY_KEY); } catch (e) { return null; } }

  function watch(code) {
    if (unsub) unsub();
    remember(code);
    unsub = ref(code).onSnapshot(function (snap) {
      if (!snap.exists) { stop(); return; }
      var d = snap.data(); d.code = code;
      if (WhyAuth.user && !(d.members && d.members[WhyAuth.user.uid])) { stop(); return; } // removed
      WhyParty.current = d; emitParty();
    }, function () { stop(); });
  }
  function stop() {
    if (unsub) unsub(); unsub = null; remember(null);
    WhyParty.current = null; emitParty();
  }

  function code5() {
    var a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", s = "";
    for (var i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)];
    return s;
  }
  function need() { if (!WhyAuth.user) return Promise.reject(new Error("먼저 로그인해 주세요")); return Promise.resolve(); }

  WhyAuth.signIn = function () {
    return Promise.all([boot, ssoLoad]).then(function (r) {
      if (sso) { sso.goLogin(location.href, SSO_ORIGIN); return new Promise(function () {}); } // 인증 서버로 이동한다
      return r[0].auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
    });
  };
  WhyAuth.signOut = function () {
    return WhyParty.leave().catch(function () {}).then(function () {
      if (!sso) return null;
      return sso.logout({ authOrigin: SSO_ORIGIN }).then(function () { ssoProfile = null; saveSsoProfile(null); });
    }).then(function () { return fb.auth.signOut(); });
  };

  WhyParty.create = function () {
    return need().then(function () {
      if (WhyParty.current) return Promise.reject(new Error("이미 파티에 있어요"));
      var tries = 0;
      function attempt() {
        var code = code5();
        return ref(code).get().then(function (s) {
          if (s.exists && ++tries < 5) return attempt();
          var m = {}; m[WhyAuth.user.uid] = me();
          return ref(code).set({
            hostUid: WhyAuth.user.uid, game: null, status: "lobby",
            members: m, memberIds: [WhyAuth.user.uid],
            createdAt: fb.F.serverTimestamp()
          }).then(function () { watch(code); return code; });
        });
      }
      return attempt();
    });
  };
  WhyParty.join = function (code) {
    code = String(code || "").trim().toUpperCase();
    return need().then(function () {
      if (!code) return Promise.reject(new Error("코드를 입력해 주세요"));
      if (WhyParty.current) return Promise.reject(new Error("이미 파티에 있어요"));
      return ref(code).get().then(function (s) {
        if (!s.exists) return Promise.reject(new Error("없는 파티 코드예요"));
        var up = { memberIds: fb.F.arrayUnion(WhyAuth.user.uid) };
        up["members." + WhyAuth.user.uid] = me();
        return ref(code).update(up).then(function () { watch(code); });
      });
    });
  };
  WhyParty.leave = function () {
    var p = WhyParty.current;
    if (!p) return Promise.resolve();
    var uid = WhyAuth.user.uid, r = ref(p.code);
    var job = p.hostUid === uid ? r.delete() : (function () {
      var up = { memberIds: fb.F.arrayRemove(uid) }; up["members." + uid] = fb.F.delete(); return r.update(up);
    })();
    return job.then(stop);
  };
  WhyParty.setGame = function (game, status) {
    var p = WhyParty.current;
    if (!p || !WhyParty.isHost) return Promise.reject(new Error("파티장만 할 수 있어요"));
    return ref(p.code).update({ game: game, status: status || "lobby" });
  };

  var profUnsub = null;
  function watchProfile(u, au) {
    if (profUnsub) { profUnsub(); profUnsub = null; }
    remoteSave = null;
    if (!u) { WhyProfile.data = Object.assign({ character: null, games: {} }, readLocal()); emitProfile(); return; }
    var r = fb.db.collection(COL_USERS).doc(u.uid);
    remoteSave = function (patch) {
      patch.name = (au && au.name) || ""; patch.photo = (au && au.picture) || "";
      patch.updatedAt = fb.F.serverTimestamp();
      return r.set(patch, { merge: true });
    };
    var first = true;
    profUnsub = r.onSnapshot(function (snap) {
      var d = snap.exists ? snap.data() : null;
      if (first) {
        first = false;
        // first sign-in on this account: carry over what was made while signed out
        var loc = readLocal();
        if (!d || !d.character) { if (loc.character || loc.games) remoteSave({ character: loc.character || null, games: loc.games || {} }); }
      }
      if (d) {
        WhyProfile.data = { character: d.character || WhyProfile.data.character, games: d.games || {} };
        writeLocal(WhyProfile.data); emitProfile();
      }
    }, function () {});
  }

  var lastKey = null;
  function applyUser(u) {
    var p = ssoProfile && u && ssoProfile.uid === u.uid ? ssoProfile : null;
    var au = u ? { uid: u.uid, name: u.displayName || (p && p.name) || null, email: u.email || (p && p.email) || null, picture: u.photoURL || (p && p.picture) || null } : null;
    var key = au ? [au.uid, au.name, au.picture].join("|") : "";
    if (WhyAuth.ready && key === lastKey) return; // 같은 사용자/프로필이면 다시 알리지 않는다
    lastKey = key;
    WhyAuth.user = au;
    WhyAuth.ready = true; emitAuth();
    watchProfile(u, au);
    if (!u) { stop(); return; }
    var c = saved(); if (c && !WhyParty.current) watch(c);
  }

  // 세션 쿠키에 맞춰 Firebase 로그인 상태를 맞춘다. 인증 서버 장애는 로그아웃이 아니다(저장된 로그인 유지).
  function syncSso() {
    if (!sso) return Promise.resolve();
    var a = fb.auth;
    return (a.authStateReady ? a.authStateReady() : Promise.resolve()).then(function () {
      return sso.fetchSession(SSO_ORIGIN);
    }).then(function (s) {
      if (s.error) {
        var st = loadSsoProfile(), cu = a.currentUser;
        ssoProfile = st && cu && st.uid === cu.uid ? st : null;
        return;
      }
      ssoProfile = s.user || null; saveSsoProfile(ssoProfile);
      if (!s.user) return a.currentUser ? a.signOut().catch(function () {}) : null;
      if (!a.currentUser || a.currentUser.uid !== s.user.uid) return a.signInWithCustomToken(s.customToken);
    }).catch(function (e) { console.error("SSO sync failed", e); });
  }

  boot.then(function (f) {
    fb = f;
    return ssoLoad;
  }).then(function () {
    // SSO 호스트인데 클라이언트를 못 불러왔다면(인증 서버 장애) 마지막으로 확인한 프로필로 이름/사진을 채운다
    if (ssoHost && !sso) ssoProfile = loadSsoProfile();
    // SSO 에서는 세션 확인이 끝나기 전의 null 을 "로그아웃"으로 알리지 않는다
    fb.auth.onAuthStateChanged(function (u) { if (!sso || ssoReady) applyUser(u); });
    if (sso) {
      var resync = function () { return syncSso().then(function () { ssoReady = true; applyUser(fb.auth.currentUser); }); };
      resync();
      // 다른 탭/서비스에서 로그인·로그아웃하고 돌아왔을 때 반영
      document.addEventListener("visibilitychange", function () { if (!document.hidden && ssoReady) resync(); });
    }
  }).catch(function () { WhyAuth.ready = true; emitAuth(); });

  /* ---------- 로그인 게이트(공통 규격 apps/games/wae): 로그인 전에는 허브와 게임을 쓸 수 없다 ---------- */
  (function gate() {
    var base = new URL("../wae/", SCRIPT_SRC).href;
    var head = document.head || document.documentElement;
    function css(href) { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; head.appendChild(l); }
    if (!document.querySelector('link[href$="wae/wae.css"]')) css(base + "wae.css");
    if (!/Montserrat/.test(Array.prototype.map.call(document.querySelectorAll("link"), function (l) { return l.href; }).join(" ")))
      css("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Asta+Sans:wght@400;600;800&family=Montserrat:wght@800;900&display=swap");
    import(base + "wae-shell.js").then(function (m) {
      window.WaeShell = m;
      window.dispatchEvent(new Event("wae-shell"));
      if (!ready) return; // Firebase 설정이 없는 환경(개발)은 게이트 없이
      var start = function () {
        var g = m.createGate({ name: "Games", onLogin: function () { WhyAuth.signIn().catch(function () {}); } });
        var upd = function () { if (!WhyAuth.ready) g.loading(); else if (!WhyAuth.user) g.login(); else g.hide(); };
        authL.push(upd); upd();
      };
      if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
    }).catch(function (e) { console.error("wae-shell", e); });
  })();
})();
