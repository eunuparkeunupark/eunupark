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
  var cfg = (window.WHYGAMES_CONFIG || {}).firebase || {};
  var PARTY_KEY = "whygames.party";
  var V = "10.12.2";
  var ready = !!(cfg.apiKey && cfg.projectId);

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

  var fb, unsub = null;
  function me() { var u = WhyAuth.user; return { name: u.name || "Player", photo: u.picture || "" }; }
  function ref(code) { return fb.db.collection("parties").doc(code); }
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
    return boot.then(function (f) { return f.auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); });
  };
  WhyAuth.signOut = function () {
    return WhyParty.leave().catch(function () {}).then(function () { return fb.auth.signOut(); });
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
  function watchProfile(u) {
    if (profUnsub) { profUnsub(); profUnsub = null; }
    remoteSave = null;
    if (!u) { WhyProfile.data = Object.assign({ character: null, games: {} }, readLocal()); emitProfile(); return; }
    var r = fb.db.collection("users").doc(u.uid);
    remoteSave = function (patch) {
      patch.name = u.displayName || ""; patch.photo = u.photoURL || "";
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

  boot.then(function (f) {
    fb = f;
    f.auth.onAuthStateChanged(function (u) {
      WhyAuth.user = u ? { uid: u.uid, name: u.displayName, email: u.email, picture: u.photoURL } : null;
      WhyAuth.ready = true; emitAuth();
      watchProfile(u);
      if (!u) { stop(); return; }
      var c = saved(); if (c && !WhyParty.current) watch(c);
    });
  }).catch(function () { WhyAuth.ready = true; emitAuth(); });
})();
