// Default org tree for page 1 of the editor (edits are stored in the browser).
var TREE_DEFAULT = (function () {
  var n = 0;
  function N(t, o, k) {
    var x = { id: 't' + (++n), t: t, m: '' };
    if (Array.isArray(o)) { k = o; o = null; }
    for (var p in (o || {})) x[p] = o[p];
    if (k) x.k = k;
    return x;
  }
  var AS1, OWNP, INF, Y0, Y5, Y10, Y20;
  var root = N('Wae', [
    N('Digital AI', { c: '#cfe2f3' }, [
      Y0 = N('Y0-5 / $0\nAI Platform', [
        N('Platform', { w: 150, tb: 1 })
      ]),
      Y5 = N('Y5-10 / $50M\nAI Data Factory', [
        N('B2B Data Transaction'),
        N('Own AI Data Factory', [
          N('OWN AI MODEL', [N('Chat'), N('API')])
        ])
      ])
    ]),
    N('Physical AI', { c: '#d9ead3' }, [
      Y10 = N('Y10-20 / $1B\nAI SCM Factory', [
        N('B2B Factory Technology Transaction', [N('AS', { w: 50 }), N('Install', { w: 50 })]),
        N('Own AI SCM Factory', [N('OEM', { w: 50 }), OWNP = N('Own Product', { w: 50 })])
      ]),
      Y20 = N('Y20-30 / $10B\nRetail & Market Outlets', [
        N('Kiosk Tech Transaction', [AS1 = N('AS', { w: 50 }), N('Install', { w: 50 })]),
        INF = N('Infinite Custom Apparel')
      ])
    ]),
    N('Infrastructure & Tech', { c: '#d5b8a8' }, [
      N('Energy', { w: 130 }), N('Tech & Robotics Lab', { w: 130 })
    ]),
    N('Business & Finance', { c: '#f4cccc' }, [
      N('Fundraising & Investing', { w: 88 }), N('Financial Management', { w: 88 }),
      N('People HR', { w: 88 }), N('Procurement & Logistics', { w: 88 })
    ]),
    N('Governance', { c: '#fff2cc' }, [
      N('Cyber security', { w: 88 }), N('IP & Legal', { w: 88 }), N('PR', { w: 88 }), N('Trust & Safety', { w: 88 })
    ])
  ]);
  return {
    n: n,
    root: root,
    links: [{ a: Y0.id, b: Y5.id }, { a: Y5.id, b: Y10.id }, { a: Y10.id, b: Y20.id }, { a: OWNP.id, b: INF.id }]
  };
})();
