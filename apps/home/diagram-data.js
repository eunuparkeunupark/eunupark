// Default diagram for page 2 (editable in the app; edits are stored in the browser).
var DIAGRAM_DEFAULT = (function () {
  var sn = 0, an = 0, shapes = [], arrows = [];
  function S(k, x, y, w, h, t, o) {
    var s = { id: 's' + (++sn), k: k, x: x, y: y, w: w, h: h, t: t, fill: '#ffffff', stroke: '#555555', bw: 1.5, r: 8, tc: '#111111', fs: 16, b: 1 };
    for (var p in (o || {})) s[p] = o[p];
    shapes.push(s); return s;
  }
  function A(pts, o) {
    var a = { id: 'a' + (++an), pts: pts, c: '#555555', w: 2, head: 0, dash: 0 };
    for (var p in (o || {})) a[p] = o[p];
    arrows.push(a); return a;
  }
  var GROUP = function (x, y, w, h, t, fill, stroke, fs) { return S('group', x, y, w, h, t, { fill: fill, stroke: stroke, r: 28, fs: fs || 26, v: 'top' }); };

  // big containers
  GROUP(35, 22, 658, 550, 'Digital AI', '#cfe2f3', '#8a8a8a');
  GROUP(703, 22, 658, 550, 'Physical AI', '#d9ead3', '#8a8a8a');
  GROUP(15, 603, 358, 166, 'Infrastructure & Tech', '#d5b8a8', '#8a8a8a', 24);
  GROUP(387, 603, 484, 166, 'Business & Finance', '#f4cccc', '#8a8a8a', 24);
  GROUP(880, 603, 480, 166, 'Governance', '#fff2cc', '#8a8a8a', 24);

  // tier 1 (white)
  [[48, 'Y0-5 / $0\nAI Platform'], [382, 'Y5-10 / $50M\nAI Data Factory'], [716, 'Y10-20 / $1B\nAI SCM Factory'], [1050, 'Y20-30 / $10B\nRetail & Market Outlets']].forEach(function (p) {
    S('box', p[0], 97, 298, 64, p[1], { r: 8, fs: 17 });
  });

  // tier 2 (pink)
  var PK = { fill: '#e6b8b7', stroke: '#a05a5a', fs: 17, b: 0 };
  function pink(x, y, w, h, t, fs) { var o = {}; for (var p in PK) o[p] = PK[p]; if (fs) o.fs = fs; return S('box', x, y, w, h, t, o); }
  pink(85, 224, 222, 62, 'Platform');
  pink(382, 224, 148, 62, 'B2B Data\nTransaction');
  pink(521, 224, 158, 62, 'Own AI Data\nFactory');
  pink(716, 224, 148, 62, 'B2B Factory\nTechnology\nTransaction', 12);
  pink(854, 224, 160, 62, 'Own AI SCM\nFactory');
  pink(1050, 224, 148, 62, 'Kiosk Tech\nTransaction');
  pink(1199, 224, 148, 62, 'Infinite Custom\nApparel');

  // tier 3 (yellow)
  var YL = { fill: '#ffe599', stroke: '#bf9000', b: 0 };
  function yel(x, y, w, h, t, fs) { var o = {}; for (var p in YL) o[p] = YL[p]; o.fs = fs || 17; return S('box', x, y, w, h, t, o); }
  yel(85, 348, 106, 62, 'AD\nEarning');
  yel(197, 348, 110, 62, 'Data Collect\n(Reverse Pay)', 12);
  yel(531, 348, 148, 62, 'OWN AI\nMODEL');
  yel(716, 348, 70, 62, 'AS');
  yel(791, 348, 73, 62, 'Install');
  yel(866, 348, 72, 62, 'OEM', 14);
  yel(939, 348, 72, 62, 'Own\nProduct', 13);
  yel(1050, 348, 72, 62, 'AS');
  yel(1125, 348, 72, 62, 'Install');

  // tier 4 (green)
  var GR = { fill: '#b6d7a8', stroke: '#38761d', b: 0, fs: 20 };
  S('box', 531, 472, 72, 62, 'Chat', GR);
  S('box', 606, 472, 72, 62, 'API', GR);

  // bottom small boxes
  var SM = { fill: '#f7f7f7', stroke: '#555555', r: 10 };
  function sm(x, t, fs, bold) { var o = { fs: fs, b: bold ? 1 : 1 }; for (var p in SM) o[p] = SM[p]; return S('box', x, 656, 106, 92, t, o); }
  sm(87, 'Energy', 18);
  sm(195, 'Tech &\nRobotics Lab', 13);
  sm(411, 'Fundraising\n& Investing', 13);
  sm(519, 'Financial\nManagement', 12);
  sm(627, 'People HR', 16);
  sm(735, 'Procurement\n& Logistics', 13);
  sm(897, 'Cyber\nsecurity', 14);
  sm(1005, 'IP & Legal', 16);
  sm(1113, 'PR', 18);
  sm(1221, 'Trust\n&\nSafety', 17);

  // header arrows between tiers
  A([[346, 129], [382, 129]], { head: 1 });
  A([[680, 129], [716, 129]], { head: 1 });
  A([[1014, 129], [1050, 129]], { head: 1 });
  // loop back to the start
  A([[1348, 129], [1372, 129], [1372, 13], [12, 13], [12, 129], [48, 129]], { head: 1, w: 2.5 });

  // tree connectors
  [[197, 161, 197, 224],
   [531, 161, 457, 224], [531, 161, 605, 224],
   [197, 286, 140, 348], [197, 286, 252, 348],
   [605, 286, 605, 348],
   [605, 410, 568, 472], [605, 410, 642, 472],
   [865, 161, 790, 224], [865, 161, 940, 224],
   [790, 286, 754, 348], [790, 286, 826, 348],
   [938, 286, 902, 348], [938, 286, 975, 348],
   [1200, 161, 1124, 224], [1200, 161, 1273, 224],
   [1124, 286, 1088, 348], [1124, 286, 1161, 348]].forEach(function (l) { A([[l[0], l[1]], [l[2], l[3]]]); });

  // red path arrows
  A([[307, 380], [382, 135]], { c: '#ff0000', w: 3, head: 1 });
  A([[1011, 380], [1034, 380], [1034, 203], [1273, 203], [1273, 224]], { c: '#ff0000', w: 3, head: 1 });

  return { shapes: shapes, arrows: arrows, n: 1000 };
})();
