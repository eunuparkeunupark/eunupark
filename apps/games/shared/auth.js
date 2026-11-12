/* WhyAuth: one Google login shared by every game (same origin => same localStorage).
   Games just include <script src="/shared/config.js"></script><script src="/shared/auth.js"></script>
   and use WhyAuth.user / WhyAuth.onChange(cb) / WhyAuth.userKey(name) for per-account storage. */
(function () {
  var KEY = "whygames.user";
  var listeners = [];
  var cfg = window.WHYGAMES_CONFIG || {};

  function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function decode(jwt) {
    var p = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(decodeURIComponent(escape(atob(p))));
  }
  var WhyAuth = {
    user: load(),
    configured: !!cfg.GOOGLE_CLIENT_ID,
    onChange: function (cb) { listeners.push(cb); cb(WhyAuth.user); },
    // Namespaced localStorage key so progress/records follow the Google account.
    userKey: function (name) { return "whygames:" + (WhyAuth.user ? WhyAuth.user.sub : "guest") + ":" + name; },
    signOut: function () {
      try { localStorage.removeItem(KEY); } catch (e) {}
      if (window.google && google.accounts) google.accounts.id.disableAutoSelect();
      set(null);
    },
    renderButton: function (el) {
      if (!WhyAuth.configured || !window.google) return false;
      google.accounts.id.renderButton(el, { theme: "outline", size: "large", shape: "pill", text: "signin_with", width: 240 });
      return true;
    }
  };
  function set(u) {
    WhyAuth.user = u;
    if (u) try { localStorage.setItem(KEY, JSON.stringify(u)); } catch (e) {}
    listeners.forEach(function (cb) { cb(u); });
  }
  window.addEventListener("storage", function (e) { if (e.key === KEY) set(load()); });
  window.WhyAuth = WhyAuth;

  if (!WhyAuth.configured) return;
  var s = document.createElement("script");
  s.src = "https://accounts.google.com/gsi/client"; s.async = true; s.defer = true;
  s.onload = function () {
    google.accounts.id.initialize({
      client_id: cfg.GOOGLE_CLIENT_ID,
      auto_select: true,
      callback: function (r) {
        var c = decode(r.credential);
        set({ sub: c.sub, name: c.name, email: c.email, picture: c.picture });
      }
    });
    document.dispatchEvent(new Event("whyauth-ready"));
    if (!WhyAuth.user) google.accounts.id.prompt();
  };
  document.head.appendChild(s);
})();
