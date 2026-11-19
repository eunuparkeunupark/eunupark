/* WhyGames character core. Works with any three.js build (r128 global THREE in Basketball/Badminton,
   0.160 ES modules in the hub and Boxing), so it takes THREE, a GLTFLoader class and SkeletonUtils.clone.

   Classic script:  WhyCharacterKit(THREE, THREE.GLTFLoader, THREE.SkeletonUtils.clone)
   ES module:       import "/shared/character-core.js"; window.WhyCharacterKit(THREE, GLTFLoader, clone, baseUrl)

   kit.create(look, opts) -> avatar
     opts.lambert   use MeshLambertMaterial (matches the games' lighting)
     opts.colors    extra material colors by name, e.g. {Pants:"#0d58a6"}
   avatar.root / avatar.bones[name] / avatar.apply(look) / avatar.update(dt) (idle animation)
   avatar.bindRig(spec) then avatar.sync() each frame: the avatar copies the pose of the game's own rig
     (the game keeps animating its rig, hidden; see bindRig below).

   Models: Quaternius "Animated Men" (CC0). */
(function () {
  var SCRIPT_BASE = (typeof document !== "undefined" && document.currentScript && document.currentScript.src)
    ? new URL("../assets/character/", document.currentScript.src).href : null;

  window.WhyCharacterKit = function (THREE, GLTFLoader, cloneSkinned, baseUrl) {
    var BASE = baseUrl || SCRIPT_BASE || "/assets/character/";
    var OPTIONS = {
      skin: ["#ffffff", "#f5e6c8", "#fde3d8", "#d6a58a", "#a07457", "#4e3022"],
      hair: [{ id: "bald", label: "Bald" }, { id: "afro", label: "Afro" }, { id: "skinhead", label: "Skin Head" }, { id: "long", label: "Long Hair" }],
      hairColor: ["#f2f2f2", "#f0c232", "#cc0000", "#a07457", "#4e3022", "#111111"],
      shirt: [{ id: "none", label: "None" }, { id: "tshirt", label: "T-Shirts" }, { id: "tank", label: "Tank top" }, { id: "long", label: "Long Shirts" }, { id: "suit", label: "Suit" }],
      shirtColor: ["#cc0000", "#e8913a", "#f2c232", "#6aa84f", "#3d85c6", "#674ea7", "#111111"]
    };
    var DEFAULT_LOOK = { skin: "#f5e6c8", hair: "skinhead", hairColor: "#4e3022", shirt: "tshirt", shirtColor: "#3d85c6" };
    var MODEL_OF = { none: "casual", tshirt: "casual", tank: "casual", long: "longsleeve", suit: "suit" };
    var PANTS = { casual: "#3f3d44", longsleeve: "#2d3550", suit: "#232326" };

    function normalizeLook(l) {
      var o = Object.assign({}, DEFAULT_LOOK, l || {});
      if (!MODEL_OF[o.shirt]) o.shirt = DEFAULT_LOOK.shirt;
      if (!OPTIONS.hair.some(function (h) { return h.id === o.hair; })) o.hair = DEFAULT_LOOK.hair;
      return o;
    }

    function dominantBones(mesh, P) {
      var I = mesh.geometry.attributes.skinIndex, W = mesh.geometry.attributes.skinWeight, out = new Uint16Array(I.count);
      for (var i = 0; i < I.count; i++) {
        var best = 0, bw = -1;
        for (var k = 0; k < 4; k++) { var w = W.getComponent ? W.getComponent(i, k) : W.array[i * 4 + k]; if (w > bw) { bw = w; best = I.getComponent ? I.getComponent(i, k) : I.array[i * 4 + k]; } }
        out[i] = best;
      }
      return out;
    }

    // low-poly faceted look: Lambert where it supports flat shading (three >= r151), else Phong without highlights (r128)
    var LAMBERT_FLAT = new THREE.MeshLambertMaterial().flatShading !== undefined;
    function gameMaterial(color, extra) {
      var o = Object.assign({ color: new THREE.Color(color), flatShading: true }, extra || {});
      return LAMBERT_FLAT ? new THREE.MeshLambertMaterial(o) : new THREE.MeshPhongMaterial(Object.assign(o, { shininess: 0, specular: 0x000000 }));
    }

    var cache = {};
    function loadModel(name) {
      if (!cache[name]) {
        cache[name] = new Promise(function (res, rej) { new GLTFLoader().load(BASE + "male_" + name + ".glb", res, undefined, rej); }).then(function (g) {
          g.scene.updateMatrixWorld(true);
          var box = new THREE.Box3(), v = new THREE.Vector3();
          g.scene.traverse(function (c) {
            if (!c.isSkinnedMesh) return;
            var hi = c.skeleton.bones.findIndex(function (b) { return b.name === "Head"; });
            var P = c.geometry.attributes.position, dom = dominantBones(c);
            for (var i = 0; i < P.count; i++) if (dom[i] === hi) box.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(c.matrixWorld));
          });
          g.headBox = box;
          return g;
        });
      }
      return cache[name];
    }

    function hairMaterial(color, lambert) {
      if (lambert) return gameMaterial(color, { side: THREE.DoubleSide });
      return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), flatShading: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 });
    }

    // Afro / Long Hair are built in model space around the head and parented to the Head bone.
    function buildHair(style, color, hb, lambert) {
      if (style !== "afro" && style !== "long") return null;
      var g = new THREE.Group(), m = hairMaterial(color, lambert);
      var c = hb.getCenter(new THREE.Vector3()), s = hb.getSize(new THREE.Vector3()), w = s.x;
      if (style === "afro") {
        var R = w * 0.78, n = 26, ball = new THREE.IcosahedronGeometry(w * 0.36, 1);
        var ctr = c.clone().add(new THREE.Vector3(0, s.y * 0.16, -s.z * 0.06));
        for (var i = 0; i < n; i++) {
          var y = 1 - (i / (n - 1)) * 1.55, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996;
          var p = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
          if (p.z > 0.25 && p.y < 0.45) continue;
          var b = new THREE.Mesh(ball, m);
          b.position.copy(ctr).addScaledVector(p, R);
          b.scale.setScalar(0.85 + ((i * 37) % 10) / 30);
          b.castShadow = true;
          g.add(b);
        }
      } else {
        var cap = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), m);
        cap.scale.set(w * 0.58, s.y * 0.52, s.z * 0.6);
        cap.position.copy(c).add(new THREE.Vector3(0, s.y * 0.06, -s.z * 0.03));
        var back = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.56, w * 0.7, s.y * 1.0, 12, 1, true, Math.PI * 0.32, Math.PI * 1.36), m);
        back.position.copy(c).add(new THREE.Vector3(0, -s.y * 0.28, -s.z * 0.05));
        cap.castShadow = back.castShadow = true;
        g.add(cap); g.add(back);
      }
      return g;
    }

    function create(look, opts) {
      opts = opts || {};
      var root = new THREE.Group(), clips = {};
      var A = { root: root, model: null, bones: {}, look: null, mixer: null, bound: null, ready: null, onModel: null };
      var modelName = "", extraHair = null, tpl = null, cur = null;

      function mats(c) { return Array.isArray(c.material) ? c.material : [c.material]; }

      function setModel(name) {
        return loadModel(name).then(function (t) {
          tpl = t;
          if (A.model) { root.remove(A.model); A.mixer && A.mixer.stopAllAction(); }
          var model = cloneSkinned(tpl.scene);
          A.bones = {};
          model.traverse(function (c) {
            if (c.isMesh) {
              var ms = mats(c).map(function (x) {
                var n = opts.lambert ? gameMaterial(x.color) : x.clone();
                if (c.isSkinnedMesh && +THREE.REVISION < 129) n.skinning = true;   // r128 needs this to deform
                n.name = x.name; return n;
              });
              c.material = Array.isArray(c.material) ? ms : ms[0];
              c.castShadow = true; c.receiveShadow = !!opts.receiveShadow; c.frustumCulled = false;
            }
            if (c.isBone) A.bones[c.name] = c;
          });
          root.add(model);
          A.model = model; modelName = name; extraHair = null;
          A.mixer = new THREE.AnimationMixer(model);
          tpl.animations.forEach(function (a) { clips[a.name] = a; });
          if (!A.bound && (clips.Idle || tpl.animations[0])) A.mixer.clipAction(clips.Idle || tpl.animations[0]).play();
          if (A.bound) rebind();
          if (A.onModel) A.onModel(A);
        });
      }

      function paint(l) {
        var shirtless = l.shirt === "none", sleeveless = shirtless || l.shirt === "tank";
        var col = {
          Skin: l.skin, Eyes: "#151515", Socks: "#ffffff", Shoes: "#3a3a3a",
          Hair: l.hair === "bald" ? l.skin : l.hairColor, Hair2: l.hair === "bald" ? l.skin : l.hairColor,
          Shirt: shirtless ? l.skin : l.shirtColor, Shirt2: shirtless ? l.skin : l.shirtColor,
          Sleeve: sleeveless ? l.skin : l.shirtColor,
          Pants: l.pants || PANTS[modelName], Details: "#f4f4f4", TieTexture: "#f4f4f4"
        };
        Object.assign(col, opts.colors || {});
        A.model.traverse(function (c) {
          if (!c.isMesh) return;
          mats(c).forEach(function (m) { if (col[m.name]) m.color.set(col[m.name]); });
        });
      }

      function placeHair(l) {
        if (extraHair) { extraHair.parent && extraHair.parent.remove(extraHair); extraHair = null; }
        var h = buildHair(l.hair, l.hairColor, tpl.headBox, opts.lambert), head = A.bones.Head;
        if (!h || !head) return;
        // fit in rest pose, then restore the current pose
        var saved = [];
        A.model.traverse(function (c) { if (c.isBone) saved.push([c, c.position.clone(), c.quaternion.clone()]); });
        A.model.traverse(function (c) { if (c.isSkinnedMesh) c.skeleton.pose(); });
        root.updateMatrixWorld(true);
        h.applyMatrix4(A.model.matrixWorld);
        head.attach(h);
        saved.forEach(function (s) { s[0].position.copy(s[1]); s[0].quaternion.copy(s[2]); });
        root.updateMatrixWorld(true);
        extraHair = h;
      }

      A.apply = function (next) {
        var l = normalizeLook(next), name = MODEL_OF[l.shirt];
        var p = name !== modelName ? setModel(name) : Promise.resolve();
        return p.then(function () {
          paint(l);
          var model = name;
          if (!cur || cur.hair !== l.hair || cur.hairColor !== l.hairColor || MODEL_OF[cur.shirt] !== model || (!extraHair && (l.hair === "afro" || l.hair === "long"))) placeHair(l);
          cur = l; A.look = l;
          return A;
        });
      };
      A.play = function (name) {
        if (!A.mixer || !clips[name] || A.bound) return;
        var a = A.mixer.clipAction(clips[name]), idle = A.mixer.clipAction(clips.Idle);
        a.reset().setLoop(THREE.LoopOnce, 1).fadeIn(0.15).play();
        idle.fadeOut(0.15);
        setTimeout(function () { a.fadeOut(0.25); idle.reset().fadeIn(0.25).play(); }, clips[name].duration * 1000 - 250);
      };
      A.update = function (dt) { if (A.mixer && !A.bound) A.mixer.update(dt); };

      /* Mesh attribute helper: 1 where a vertex mostly follows a bone whose name matches re (e.g. arms for first person). */
      A.weightAttr = function (name, re) {
        A.model.traverse(function (c) {
          if (!c.isSkinnedMesh || c.geometry.attributes[name]) return;
          var dom = dominantBones(c), names = c.skeleton.bones.map(function (b) { return b.name; });
          var arr = new Float32Array(dom.length);
          for (var i = 0; i < dom.length; i++) arr[i] = re.test(names[dom[i]]) ? 1 : 0;
          c.geometry.setAttribute(name, new THREE.BufferAttribute(arr, 1));
        });
      };
      A.materials = function () { var out = []; if (A.model) A.model.traverse(function (c) { if (c.isMesh) out.push.apply(out, mats(c)); }); if (extraHair) extraHair.traverse(function (c) { if (c.isMesh && out.indexOf(c.material) < 0) out.push(c.material); }); return out; };

      /* ---------- pose mirroring ----------
         spec = { space,             // common parent: the avatar root is added here
                  height,            // the game rig's standing height in space units (sets avatar scale)
                  hipsRest,          // optional: hips position at rest, in space units
                  hips, spine, chest, neck, head, footL, footR,  // rotations copied (relative to the rig's rest pose)
                  shoulderL, elbowL, wristL, shoulderR, elbowR, wristR, hipL, kneeL, ankleL, hipR, kneeR, ankleR } // limb directions copied
         The rig must be in its rest pose (or have rotations that are zero at rest) when bindRig is called. */
      var tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion(), tq3 = new THREE.Quaternion(), tv = new THREE.Vector3(), tv2 = new THREE.Vector3();
      var DELTA = [["Body", "hips"], ["Abdomen", "spine"], ["Torso", "chest"], ["Neck", "neck"], ["Head", "head"]];
      var LIMBS = [["UpperArmL", "LowerArmL", "shoulderL", "elbowL"], ["LowerArmL", "PalmL", "elbowL", "wristL"],
                   ["UpperArmR", "LowerArmR", "shoulderR", "elbowR"], ["LowerArmR", "PalmR", "elbowR", "wristR"],
                   ["UpperLegL", "LowerLegL", "hipL", "kneeL"], ["LowerLegL", "LowerLegL_end", "kneeL", "ankleL"],
                   ["UpperLegR", "LowerLegR", "hipR", "kneeR"], ["LowerLegR", "LowerLegR_end", "kneeR", "ankleR"]];
      var FEET = [["FootL", "footL", "LowerLegL_end"], ["FootR", "footR", "LowerLegR_end"]];

      function aim(b, restDir, restLocal, worldDir) {
        if (worldDir.lengthSq() < 1e-12) return;
        b.parent.getWorldQuaternion(tq3).invert(); worldDir.applyQuaternion(tq3).normalize();
        b.quaternion.setFromUnitVectors(restDir, worldDir).multiply(restLocal);
        b.updateMatrixWorld(true);
      }
      function relQ(o, out) { o.getWorldQuaternion(out); A.bound.space.getWorldQuaternion(tq3).invert(); return out.premultiply(tq3); }
      function spacePos(o, out) { o.getWorldPosition(out); return A.bound.space.worldToLocal(out); }

      function rebind() {
        var S = A.bound, B = A.bones;
        A.mixer && A.mixer.stopAllAction();
        A.model.traverse(function (c) { if (c.isSkinnedMesh) c.skeleton.pose(); });
        root.scale.setScalar((S.height || 1.8) / 1.8);
        S.space.updateMatrixWorld(true);
        // game rig rest: zero the rotations of the rig joints (and their parents up to space) for a moment
        var src = [], seen = [];
        Object.keys(S).forEach(function (k) {
          var o = S[k];
          if (!o || !o.isObject3D || k === "space") return;
          for (; o && o !== S.space; o = o.parent) {
            if (seen.indexOf(o) >= 0) continue;
            seen.push(o); src.push([o, o.quaternion.clone()]); o.quaternion.set(0, 0, 0, 1);
          }
        });
        S.space.updateMatrixWorld(true);
        var rest = { src: {}, dst: {}, local: {}, dir: {}, foot: {} };
        ["hips", "spine", "chest", "neck", "head", "footL", "footR"].forEach(function (k) { if (S[k]) rest.src[k] = relQ(S[k], new THREE.Quaternion()); });
        rest.srcHips = S.hipsRest ? S.hipsRest.clone() : spacePos(S.hips, new THREE.Vector3());
        src.forEach(function (s) { s[0].quaternion.copy(s[1]); });
        S.space.updateMatrixWorld(true);
        Object.keys(B).forEach(function (n) { rest.dst[n] = relQ(B[n], new THREE.Quaternion()); rest.local[n] = B[n].quaternion.clone(); });
        rest.dstBody = spacePos(B.Body, new THREE.Vector3());
        LIMBS.forEach(function (L) { var b = B[L[0]], c = B[L[1]]; if (b && c) rest.dir[L[0]] = c.position.clone().applyQuaternion(b.quaternion).normalize(); });
        FEET.forEach(function (F) { if (B[F[0]] && B[F[2]]) rest.foot[F[0]] = spacePos(B[F[0]], new THREE.Vector3()).sub(spacePos(B[F[2]], new THREE.Vector3())); });
        S.rest = rest;
      }

      A.bindRig = function (spec) {
        A.bound = spec;
        if (root.parent !== spec.space) spec.space.add(root);
        if (A.model) rebind();
        return A;
      };

      A.sync = function () {
        var S = A.bound; if (!S || !S.rest || !A.model) return;
        var B = A.bones, R = S.rest;
        root.updateMatrixWorld(true);
        S.space.getWorldQuaternion(tq2);
        // hips position
        if (S.hips && B.Body) {
          spacePos(S.hips, tv).sub(R.srcHips).add(R.dstBody);
          S.space.localToWorld(tv); B.Body.parent.worldToLocal(tv); B.Body.position.copy(tv);
        }
        // torso chain: copy rotation relative to rest
        DELTA.forEach(function (d) {
          var b = B[d[0]], o = S[d[1]]; if (!b || !o || !R.src[d[1]]) return;
          relQ(o, tq).multiply(tq3.copy(R.src[d[1]]).invert());       // delta in space frame
          tq.multiply(R.dst[d[0]]).premultiply(tq2);                    // target world
          b.parent.getWorldQuaternion(tq3).invert();
          b.quaternion.copy(tq3.multiply(tq));
          b.updateMatrixWorld(true);
        });
        // limbs: two-bone IK so hands and feet land exactly where the game rig puts them (elbow/knee bend from the rig)
        for (var li = 0; li < LIMBS.length; li += 2) {
          var U = LIMBS[li], L = LIMBS[li + 1];
          var ub = B[U[0]], lb = B[L[0]], end = B[L[1]], sa = S[U[2]], sb = S[U[3]], sc = S[L[3]];
          if (!ub || !lb || !end || !sa || !sb || !sc || !R.dir[U[0]] || !R.dir[L[0]]) continue;
          var Sp = ub.getWorldPosition(new THREE.Vector3());
          var la = Sp.distanceTo(lb.getWorldPosition(tv)), lbn = tv.distanceTo(end.getWorldPosition(tv2));
          var T = sc.getWorldPosition(new THREE.Vector3()), pole = sb.getWorldPosition(new THREE.Vector3()).sub(sa.getWorldPosition(tv));
          var dir = T.clone().sub(Sp), Ln = dir.length(); if (Ln < 1e-6) continue; dir.divideScalar(Ln);
          Ln = Math.min(Math.max(Ln, Math.abs(la - lbn) + 1e-4), la + lbn - 1e-4);
          var cA = Math.min(1, Math.max(-1, (la * la + Ln * Ln - lbn * lbn) / (2 * la * Ln))), sA = Math.sqrt(1 - cA * cA);
          pole.addScaledVector(dir, -pole.dot(dir)); if (pole.lengthSq() < 1e-10) pole.set(0, 0, 1); pole.normalize();
          var E = Sp.clone().addScaledVector(dir, cA * la).addScaledVector(pole, sA * la);
          var Tt = Sp.clone().addScaledVector(dir, Ln);
          aim(ub, R.dir[U[0]], R.local[U[0]], E.sub(Sp));
          aim(lb, R.dir[L[0]], R.local[L[0]], Tt.sub(lb.getWorldPosition(tv)));
        }
        // feet (IK bones parented to the armature root): follow the shin end, turn like the game's foot
        FEET.forEach(function (F) {
          var f = B[F[0]], end = B[F[2]]; if (!f || !end || !R.foot[F[0]]) return;
          spacePos(end, tv).add(R.foot[F[0]]); S.space.localToWorld(tv); f.parent.worldToLocal(tv); f.position.copy(tv);
          if (S[F[1]] && R.src[F[1]]) { relQ(S[F[1]], tq).multiply(tq3.copy(R.src[F[1]]).invert()); }
          else { relQ(S.hips || S.space, tq).multiply(tq3.copy(R.src.hips || new THREE.Quaternion()).invert()); tq.x = 0; tq.z = 0; tq.normalize(); }
          tq.multiply(R.dst[F[0]]).premultiply(tq2);
          f.parent.getWorldQuaternion(tq3).invert();
          f.quaternion.copy(tq3.multiply(tq));
          f.updateMatrixWorld(true);
        });
      };

      A.ready = A.apply(look).then(function () { return A; });
      return A;
    }

    return { OPTIONS: OPTIONS, DEFAULT_LOOK: DEFAULT_LOOK, normalizeLook: normalizeLook, create: create, load: loadModel };
  };

  /* Look helpers for games: the signed-in player's look and the look of another player by uid. */
  window.WhyLook = {
    mine: function () { return (window.WhyProfile && WhyProfile.data && WhyProfile.data.character) || null; },
    // deterministic look for AI / roster players
    seeded: function (seed, extra) {
      var h = 2166136261; String(seed).split("").forEach(function (ch) { h = Math.imul(h ^ ch.charCodeAt(0), 16777619); });
      var r = function (n) { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) % n; };
      var skins = ["#f5e6c8", "#fde3d8", "#d6a58a", "#a07457", "#4e3022", "#f5e6c8"];
      var hairs = ["skinhead", "skinhead", "bald", "afro", "long", "skinhead"];
      var hcol = ["#111111", "#4e3022", "#a07457", "#f0c232", "#111111", "#cc0000"];
      return Object.assign({ skin: skins[r(6)], hair: hairs[r(6)], hairColor: hcol[r(6)], shirt: "tshirt", shirtColor: "#3d85c6" }, extra || {});
    }
  };
})();
