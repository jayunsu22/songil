/* 🧊 모양 이름(quote_shapes.js 와 같은 이름) → 3D 문짝·붙박이장 (2026-12-23 사장님). 단위는 m.
   three.js 는 무거워서 3D 를 볼 때만 받는다 (quote_side3d.js 가 부른다). 옆면 넓이는 quote_side.js 의 표와 같다 (시험으로 확인). */
(function (root) {
  let T = root.THREE;   // 나중에 받으므로 쓰기() 로 넣는다

  // 필름 무늬를 그대로 이어 붙이려고 모든 면의 무늬 좌표를 실제 길이(1 = 1m)로 맞춘다
  function realUV(g) {
    g = g.index ? g.toNonIndexed() : g;
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (az >= ax && az >= ay) { uv[2 * i] = x; uv[2 * i + 1] = y; }
      else if (ax >= ay) { uv[2 * i] = z; uv[2 * i + 1] = y; }
      else { uv[2 * i] = z; uv[2 * i + 1] = x; }
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    return g;
  }
  function mesh(g, m) { const o = new T.Mesh(realUV(g), m); o.castShadow = o.receiveShadow = true; return o; }
  // 왼쪽 아래 뒤 모서리(x,y,z)에서 시작하는 상자
  function box(x, y, z, w, h, d, m) {
    const g = new T.BoxGeometry(w, h, d); g.translate(x + w / 2, y + h / 2, z + d / 2);
    return mesh(g, m);
  }
  function rectPath(P, x, y, w, h) { const s = new P(); s.moveTo(x, y); s.lineTo(x + w, y); s.lineTo(x + w, y + h); s.lineTo(x, y + h); s.closePath(); return s; }
  // 뚫는 자리 하나 (c.arch = 위가 둥근 아치 유리)
  function cutPath(P, c) {
    if (!c.arch) return rectPath(P, c.x, c.y, c.w, c.h);
    const s = new P(), r = c.w / 2, y = c.y + c.h - r;
    s.moveTo(c.x, c.y); s.lineTo(c.x + c.w, c.y); s.lineTo(c.x + c.w, y); s.absarc(c.x + r, y, r, 0, Math.PI, false); s.closePath(); return s;
  }
  function plate(shape, z, d, m, bevel) {
    const b = bevel || 0;
    const g = new T.ExtrudeGeometry(shape, { depth: d - b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 20 });
    g.translate(0, 0, z); return mesh(g, m);
  }
  function molding(x, y, w, h, z, m) {
    const s = rectPath(T.Shape, x, y, w, h), t = .022;
    s.holes.push(rectPath(T.Path, x + t, y + t, w - 2 * t, h - 2 * t));
    return plate(s, z, .014, m, .005);
  }

  const 기본손 = {
    '바 손잡이': { 종류: '막대', 방향: '세로', 자리: '가운데', 쪽: '옆', 길이: 26 }, '노브': { 종류: '동그라미', 자리: '가운데', 쪽: '옆', 길이: 5 },
    '구멍(타공)': { 종류: '구멍', 자리: '가운데', 쪽: '옆', 길이: 5 }, '곡선 컷': { 종류: '컷', 자리: '가운데', 쪽: '옆', 길이: 5 },
  };
  // 새로 넣은 문짝: quote_shape_design.js 설계(위에서 아래로 칸들)를 입체로
  function designSpec(d, w, h) {
    const m = Math.min(.065, w * .16), gap = .05, 합 = d.칸들.reduce((a, k) => a + k.높이, 0), H = h - 2 * m - gap * (d.칸들.length - 1), W = w - 2 * m;
    const out = { cuts: [], bars: [], molds: [] }; let top = h - m;
    d.칸들.forEach(k => {
      const kh = H * k.높이 / 합, y = top - kh, 가 = k.가로살, 세 = k.세로살; top = y - gap;
      const 살 = (n, 세로, b) => { for (let i = 1; i <= n; i++) out.bars.push(세로 ? { x: m + W * i / (n + 1) - b / 2, y, w: b, h: kh } : { x: m, y: y + kh * i / (n + 1) - b / 2, w: W, h: b }); };
      if (k.종류 === '유리' || k.종류 === '음각') { out.cuts.push({ k: k.종류 === '유리' ? 'glass' : 'panel', x: m, y, w: W, h: kh }); 살(가, false, .02); 살(세, true, .02); }
      if (k.종류 === '블라인드') { out.cuts.push({ k: 'glass', x: m, y, w: W, h: kh }); 살(가 || Math.max(4, Math.round(kh / .05)), false, .012); }
      if (k.종류 === '루바') out.cuts.push({ k: 'louver', x: m, y, w: W, h: kh });
      if (k.종류 === '판넬') { const n = 세 + 1, g = .03, a = (W - g * (n - 1)) / n; if (a > .06 && kh > .06) for (let i = 0; i < n; i++) out.molds.push({ x: m + i * (a + g), y, w: a, h: kh }); }
      if (k.종류 === '가로홈') for (let i = 1, n = 가 || 3; i <= n; i++) out.cuts.push({ k: 'groove', x: .002, y: y + kh * i / (n + 1), w: w - .004, h: .008 });
      if (k.종류 === '세로홈') for (let i = 1, n = 세 || 3; i <= n; i++) out.cuts.push({ k: 'groove', x: m + W * i / (n + 1) - .004, y, w: .008, h: kh });
    });
    out.전체 = !out.cuts.length && !out.molds.length;   // 파인 데가 없는 새 모양은 문짝 전체가 손 많이 가는 곳
    return out;
  }

  /* 문짝 한 장. 홈(groove)·파임(panel)·유리(glass)·루바(louver)는 앞판에 구멍을 내서 진짜로 파이게 한다 */
  function leaf(w, h, spec, M, hand) {
    const G = new T.Group(), t = .02, f = .012, glass = [], front = [];
    (spec.cuts || []).forEach(c => { front.push(c); if (c.k === 'glass') glass.push(c); });
    const side = hand && hand.side === 'left' ? -1 : 1;
    // 손잡이 자리: 기본 손잡이도 새로 넣은 손잡이도 같은 설계(종류·방향·자리·쪽·길이cm)로 그린다
    const H = hand && (hand.설계 || 기본손[hand.name]), 옆으로 = !!H && H.방향 === '가로';
    const edge = H && H.종류 === '구멍' ? .06 : .045, hx = H && H.쪽 === '중앙' ? w / 2 : side > 0 ? w - edge : edge;
    const hy = !H || H.자리 === '가운데' ? h * .47 : H.자리 === '위' ? h - Math.min(.12, h * .2) : Math.min(.12, h * .2);
    const HL = H ? Math.max(.05, Math.min(옆으로 ? w - .05 : h - .06, H.길이 / 100)) : 0, 끼움 = (v, 반, 끝) => Math.max(반 + .02, Math.min(끝 - 반 - .02, v));
    const bx = 옆으로 ? 끼움(hx, HL / 2, w) : hx, by = 옆으로 ? hy : 끼움(hy, HL / 2, h), 컷 = !!H && H.종류 === '컷';
    const outline = () => {
      const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(w, 0);
      if (컷 && side > 0) { s.lineTo(w, hy - .08); s.quadraticCurveTo(w - .07, hy, w, hy + .08); }
      s.lineTo(w, h); s.lineTo(0, h);
      if (컷 && side < 0) { s.lineTo(0, hy + .08); s.quadraticCurveTo(.07, hy, 0, hy - .08); }
      s.closePath(); return s;
    };
    const back = outline(), face = outline();
    glass.forEach(c => back.holes.push(cutPath(T.Path, c)));
    front.forEach(c => face.holes.push(cutPath(T.Path, c)));
    if (H && H.종류 === '구멍') {
      const c = new T.Path(); c.absarc(hx, hy, .0175, 0, Math.PI * 2, true); face.holes.push(c);
      const d = new T.Mesh(new T.CircleGeometry(.0176, 28), M.dark); d.position.set(hx, hy, t - f + .0006); G.add(d);
    }
    // 손 많이 가는 문짝: 홈은 앞면 전체, 유리·파임은 둘레, 루바·살·몰딩은 그것만 주황색 (12/25 사장님)
    const 뜨 = M.hot || M.film, 앞색 = spec.전체 || front.some(c => c.k !== 'louver') ? 뜨 : M.film;
    G.add(plate(back, 0, t - f, M.film)); G.add(plate(face, t - f, f, 앞색, .0015));
    front.forEach(c => {
      if (c.k === 'glass') { const g = c.arch ? plate(cutPath(T.Shape, c), .007, .005, M.glass) : box(c.x, c.y, .007, c.w, c.h, .005, M.glass); g.castShadow = false; G.add(g); }
      if (c.k === 'groove') G.add(box(c.x, c.y, t - f, c.w, c.h, .0005, M.groove));
      if (c.k === 'louver') for (let y = c.y + .018; y < c.y + c.h - .01; y += .036) {
        const s = mesh(new T.BoxGeometry(c.w, .034, .006), 뜨); s.position.set(c.x + c.w / 2, y, t - .004); s.rotation.x = -.42; G.add(s);
      }
    });
    // 흰 문짝은 멀리서 보면 파인 자리·몰딩이 안 보인다 - 실물처럼 모서리에 옅은 그늘을 넣는다
    if (M.shade) {
      const 그늘 = (x, y, a, b, z, s) => [[x, y, a, s], [x, y + b - s, a, s], [x, y, s, b], [x + a - s, y, s, b]].forEach(r => { const m = box(r[0], r[1], z, r[2], r[3], .0004, M.shade); m.castShadow = false; G.add(m); });
      front.forEach(c => {
        if (c.k === 'panel') 그늘(c.x, c.y, c.w, c.h, t - f, .007);
        if (c.k === 'louver') G.add(box(c.x, c.y, t - f, c.w, c.h, .0004, M.shade));
      });
      (spec.molds || []).forEach(b => { 그늘(b.x - .004, b.y - .004, b.w + .008, b.h + .008, t, .004); 그늘(b.x + .022, b.y + .022, b.w - .044, b.h - .044, t, .004); });
    }
    (spec.bars || []).forEach(b => G.add(box(b.x, b.y, .001, b.w, b.h, t - .001, 뜨)));
    (spec.molds || []).forEach(b => G.add(molding(b.x, b.y, b.w, b.h, t, 뜨)));
    if (H) {
      const rod = (r, l, 가로) => { const m = mesh(new T.CylinderGeometry(r, r, l, 20), M.metal); if (가로) m.rotation.z = Math.PI / 2; return m; };
      const pin = (r, l) => { const m = mesh(new T.CylinderGeometry(r, r, l, 20), M.metal); m.rotation.x = Math.PI / 2; return m; };
      if (H.종류 === '막대') {
        const a = rod(.006, HL, 옆으로); a.position.set(bx, by, t + .03); G.add(a);
        [-1, 1].forEach(d => { const p = pin(.004, .03), e = d * HL * .39; p.position.set(bx + (옆으로 ? e : 0), by + (옆으로 ? 0 : e), t + .015); G.add(p); });
      } else if (H.종류 === '동그라미') {
        const p = pin(.006, .02); p.position.set(hx, hy, t + .01); G.add(p);
        const k = mesh(new T.SphereGeometry(.015, 24, 16), M.metal); k.scale.z = .7; k.position.set(hx, hy, t + .024); G.add(k);
      } else if (H.종류 === '홈') {
        const a = 옆으로 ? HL : .02, b = 옆으로 ? .02 : HL; G.add(box(bx - a / 2, by - b / 2, t - .001, a, b, .002, M.line));
      }
    }
    if (hand && hand.name === '세로 라인') G.add(box(side > 0 ? w - .02 : 0, .002, t - .001, .02, h - .004, .002, M.line));
    return G;
  }

  // 가구 문짝: 테두리 폭은 실제 치수(6~7cm)로
  function furnitureSpec(name, w, h) {
    const m = Math.min(.065, w * .16), g = .008, L = [.25, .5, .75];
    const panel = k => ({ k, x: m, y: m, w: w - 2 * m, h: h - 2 * m });
    return {
      '민자': {}, '가로 분할·라인': { cuts: L.map(r => ({ k: 'groove', x: .002, y: h * r, w: w - .004, h: g })) },
      '테두리 음각': { cuts: [panel('panel')] }, '유리 문짝': { cuts: [panel('glass')] }, '루바': { cuts: [panel('louver')] },
      '클래식 2단 판넬': { molds: [{ x: m, y: h * .61, w: w - 2 * m, h: h * .39 - m }, { x: m, y: m, w: w - 2 * m, h: h * .56 - m }] },
      '세로홈': { cuts: [.2, .4, .6, .8].map(r => ({ k: 'groove', x: w * r, y: .03, w: g, h: h - .06 })) },
    }[name] || {};
  }
  // 방문: quote_shapes.js 문속 그림의 자리(가로 40 × 세로 102 칸)를 그대로 옮긴다
  function doorSpec(name, w, h) {
    const R = (k, x, y, a, b) => ({ k, x: (x - 10) / 40 * w, y: h - (y + b - 4) / 102 * h, w: a / 40 * w, h: b / 102 * h });
    const hg = y => ({ k: 'groove', x: .1 * w, y: h - (y - 4) / 102 * h, w: .8 * w, h: .009 }), vg = x => ({ k: 'groove', x: (x - 10) / 40 * w - .0045, y: h * .05, w: .009, h: h * .9 });
    const barY = (y, t) => ({ x: .15 * w, w: .7 * w, y: h - (y - 4) / 102 * h - t / 2, h: t }), barX = x => ({ x: (x - 10) / 40 * w - .0125, w: .025, y: h * .08, h: h * .86 });
    return {
      '민자': {}, '가로홈': { cuts: [30, 55, 80].map(hg) }, '세로홈': { cuts: [20, 30, 40].map(vg) },
      '사각 몰딩 판넬': { molds: [R('', 15, 10, 30, 40), R('', 15, 60, 30, 40)] },
      '6판 판넬': { molds: [[15, 10, 18], [33, 10, 18], [15, 34, 18], [33, 34, 18], [15, 62, 36], [33, 62, 36]].map(a => R('', a[0], a[1], 12, a[2])) },
      '테두리 음각': { cuts: [R('panel', 16, 12, 28, 88)] }, '작은 창': { cuts: [R('glass', 22, 14, 16, 22)] },
      '세로 긴 유리': { cuts: [R('glass', 24, 10, 12, 88)] }, '위 유리·아래 루바': { cuts: [R('glass', 16, 10, 28, 40), R('louver', 16, 58, 28, 40)] },
      '통유리': { cuts: [R('glass', 15, 10, 30, 90)] }, '이단 유리': { cuts: [R('glass', 16, 10, 28, 88)], bars: [barY(54, .06)] },
      '가로살 유리': { cuts: [R('glass', 16, 10, 28, 88)], bars: [32, 54, 76].map(y => barY(y, .025)) },
      '바둑판 유리': { cuts: [R('glass', 16, 10, 28, 88)], bars: [32, 54, 76].map(y => barY(y, .025)).concat(barX(30)) },
    }[name] || {};
  }

  // 안함 = '문짝' | '문틀' : 시공 안 하는 쪽은 원래 나무색으로 (1분견적 문짝·문틀 체크)
  function door(name, M, 설계, 안함) {
    const 옛 = (p) => (안함 === p && M.old ? Object.assign({}, M, { film: M.old, side: M.old, shade: M.old }) : M), MT = 옛('문틀');
    const G = new T.Group(), w = .9, h = 2.1, c = .07, d = .16;
    const L = leaf(w - .008, h - .008, 설계 ? designSpec(설계, w - .008, h - .008) : doorSpec(name, w - .008, h - .008), 옛('문짝')); L.position.set(.004, .006, -.045); L.scale.z = 1.9; G.add(L);
    [[-c, 0, c, h + c], [w, 0, c, h + c], [0, h, w, c]].forEach(a => { G.add(box(a[0], a[1], -d + .015, a[2], a[3], d, MT.film)); });
    [[-c, 0, .012, h], [w, 0, .012, h]].forEach((a, i) => G.add(box(i ? w - .012 : 0, 0, -.075, .012, h, .03, MT.film)));
    const hx = w - .06, hy = 1, rod = (r, l) => mesh(new T.CylinderGeometry(r, r, l, 24), M.metal);
    const rose = rod(.026, .008); rose.rotation.x = Math.PI / 2; rose.position.set(hx, hy, -.003); G.add(rose);
    const neck = rod(.009, .045); neck.rotation.x = Math.PI / 2; neck.position.set(hx, hy, .02); G.add(neck);
    const lever = rod(.009, .12); lever.rotation.z = Math.PI / 2; lever.position.set(hx - .05, hy, .042); G.add(lever);
    return { group: G, w: w, h: h + c };
  }

  /* 붙박이장. 앞 = z 0, 오른쪽 옆면 = x W, 왼쪽 옆면 = x 0.
     o: 폭·높이·깊이·안깊이(m), 문수, 문짝, 손잡이, 옆면(오른쪽), 왼옆면, 거울칸, 거울자리(왼쪽부터 0)
     옆면: 없음(벽에 붙음) / 평평 / 사진(위 선반 + 거울 칸 + 아래 문) / 선반(전부 오픈 선반)
     거울칸(앞면 한 칸): 없음 / 거울민자(위 거울 + 아래 민자 문) / 움푹(안으로 들어간 거울 칸 + 아래 민자 문) / 전체(문 전체 거울) */
  const TOP = .08, BASE = .04, 칸있음 = k => k === '사진' || k === '선반';
  function openings(o, kind) {
    const H = o.높이, k = H / 2.3;
    const f = .06, w = o.깊이 - 2 * f, lo = .66 * k, mid = 1.75 * k, hi = H - .13;
    if (kind === '사진') return { f, w, list: [{ y: mid + .03, h: hi - mid - .03 }, { y: lo + .03, h: mid - lo - .03, mirror: true }], door: { y: .05, h: lo - .06 } };
    if (kind === '선반') { const n = 5, t = .03, e = (hi - .08 - t * (n - 1)) / n; return { f, w, list: Array.from({ length: n }, (_, i) => ({ y: .08 + i * (e + t), h: e })) }; }
    return { f, w, list: [] };
  }
  const endOf = (o, kind) => 칸있음(kind) ? o.안깊이 + .03 : 0;
  function bays(o) {
    const L = endOf(o, o.왼옆면), W1 = o.폭 - L - endOf(o, o.옆면), hh = o.높이 - TOP - BASE;
    return { L, W1, bw: W1 / o.문수, hh, low: hh * .36, m: o.거울칸 && o.거울칸 !== '없음' ? Math.min(o.거울자리 || 0, o.문수 - 1) : -1 };
  }
  // 오른쪽 옆면 한 벌 (왼쪽은 뒤집어서 쓴다)
  function sideUnit(o, kind, M) {
    const S = new T.Group(), W = o.폭, H = o.높이, D = o.깊이, t = .018, F = M.film, SF = 칸있음(kind) && M.hotSide || M.side;
    if (!칸있음(kind)) { S.add(box(W - t, 0, -D, t, H, D - .0202, kind === '평평' ? SF : F)); return S; }
    const op = openings(o, kind), end = endOf(o, kind), x0 = W - end;
    S.add(box(x0, 0, -t, end, H, t, F));                                   // 앞쪽 막음판
    S.add(box(x0, 0, -D, .012, H, D - t, SF));                             // 칸 안쪽 뒤판
    const s = rectPath(T.Shape, 0, 0, D - t, H);                           // 옆면 테두리 (구멍 = 칸)
    op.list.concat(op.door ? [op.door] : []).forEach(c => s.holes.push(rectPath(T.Path, op.f, c.y, op.w - t, c.h)));
    const face = plate(s, 0, t, SF); face.rotation.y = Math.PI / 2; face.position.set(W - t, 0, -t); S.add(face);
    const zA = -t - op.f, zB = zA - (op.w - t), dx = W - t - x0;
    S.add(box(x0, 0, zA, dx, H, .012, SF), box(x0, 0, zB - .012, dx, H, .012, SF));
    op.list.forEach(c => {
      [c.y - .012, c.y + c.h].forEach(y => S.add(box(x0, y, zB, dx, .012, op.w - t, SF)));
      if (c.mirror) S.add(box(x0 + .012, c.y, zB + .001, .004, c.h, op.w - t - .002, M.mirror));
    });
    if (op.door) {
      const c = op.door, L = leaf(op.w - t - .006, c.h - .006, {}, Object.assign({}, M, { film: SF }));
      L.rotation.y = Math.PI / 2; L.position.set(W - .02, c.y + .003, zA - .003); S.add(L);
      S.add(box(W - .03, c.y, zB, .003, c.h, op.w - t, M.dark));
    }
    return S;
  }
  function cabinet(o, M0) {
    // 틀만·문짝만 하는 가구: 시공 안 하는 쪽은 나무색 (12/24)
    const 옛 = M0.old ? Object.assign({}, M0, { film: M0.old, side: M0.old, shade: M0.old }) : M0, M = o.안함 === '틀' ? 옛 : M0, MD = o.안함 === '문짝' ? 옛 : M0;
    const 더 = root.Shape3DMore && root.Shape3DMore.찾기(o.문짝), 더문 = 더 && 더.분류 === '붙박이장' ? 더.번 : 0;   // 손잡이까지 한 모양인 문짝 (quote_shape3d_more.js)
    const G = new T.Group(), W = o.폭, H = o.높이, D = o.깊이, t = .018, F = M.film;
    const { L, W1, bw, hh, low, m } = bays(o), open = o.문짝 === '오픈 선반', seen = open || o.문짝 === '유리 문짝' || !!o.문짝설계 && o.문짝설계.칸들.some(k => k.종류 === '유리' || k.종류 === '블라인드'), y0 = BASE, n = o.문수, 속 = open && M.hot || F;
    const e = .0006, x = L + e, w1 = W1 - 2 * e;
    // 뒤판 + 위 막음 + 아래 받침
    G.add(box(x, H - TOP, -D, w1, TOP, D, F), box(x, .0005, -D, w1, BASE, D, F), box(x, 0, -D, w1, H - .001, .01, F));
    if (seen) for (let i = 1; i < n; i++) G.add(box(L + i * bw - t / 2, y0, -D, t, hh, D - .022, 속));
    if (속 !== F) G.add(box(x + .002, y0, -D + .0101, w1 - .004, hh, .001, 속));
    const J = o.손잡이 === '손잡이 없음' && !open ? .03 : 0;
    const dark = (i, h) => G.add(box(L + i * bw + .001, y0, -.0255, bw - .002, h, .005, M.dark));
    for (let i = 0; i < n; i++) {
      const bx = L + i * bw, w = bw - .007, hand = { name: o.손잡이, 설계: o.손잡이설계, side: i % 2 && o.손잡이 !== '세로 라인' ? 'left' : 'right' };
      const put = (h, spec, hd, y) => { const f = leaf(w, h, spec, MD, hd); f.position.set(bx + .0035, y, -.02); G.add(f); };
      if (i === m) {
        const all = o.거울칸 === '전체', nic = o.거울칸 === '움푹';
        dark(i, nic ? low : hh);
        if (!all) put(low - .004 - J, {}, hand, y0 + .002);
        const my = all ? y0 + .002 : y0 + low + .002, mh = y0 + hh - .002 - my;
        if (!nic) G.add(box(bx + .002, my, -.02, w, mh, .014, F), box(bx + .004, my + .002, -.006, w - .004, mh - .004, .005, M.mirror));
        else {
          const d = o.안깊이, a = .012, zb = -d;
          G.add(box(bx, y0 + low, zb, a, hh - low, d, F), box(bx + bw - a, y0 + low, zb, a, hh - low, d, F),
            box(bx + a, y0 + low, zb, bw - 2 * a, a, d, F), box(bx + a, y0 + hh - a, zb, bw - 2 * a, a, d, F),
            box(bx, y0 + low, zb - a, bw, hh - low, a, F), box(bx + a, y0 + low + a, zb, bw - 2 * a, hh - low - 2 * a, .004, M.mirror));
        }
        continue;
      }
      if (더문) { root.Shape3DMore.장문(더문, G, bx, bw, y0, hh, D, i, MD); continue; }
      if (seen) for (let s = 1; s < 6; s++) G.add(box(bx, y0 + hh * s / 6, -D, bw, t, D - .025, 속)); else dark(i, hh);
      if (!open) { const h = hh - .004 - J; put(h, o.문짝설계 ? designSpec(o.문짝설계, w, h) : furnitureSpec(o.문짝, w, h), hand, y0 + .002); }
    }
    G.add(sideUnit(o, o.옆면, M));
    const left = sideUnit(o, o.왼옆면 || '없음', M); left.scale.x = -1; left.position.x = W; G.add(left);
    return { group: G, w: W, h: H, d: D };
  }

  /* 싱크대. 앞 = z 0. o: 폭, 문수, 문짝, 손잡이(설계들), 종류 싱크대(위+아래) | 상부장 | 하부장, 싱크 = QuoteSide.싱크 치수.
     손잡이는 아래 장은 문짝 위쪽, 위 장은 문짝 아래쪽에 붙인다 */
  const 상부y = 1.45;
  function kitchen(o, M) {
    if (o.모양) return layout(o, M);
    const 더 = root.Shape3DMore && root.Shape3DMore.찾기(o.문짝);
    if (더 && 더.분류 === '싱크대') return root.Shape3DMore.싱크줄(더.번, o, M);
    const G = new T.Group(), W = o.폭, n = o.문수, bw = W / n, t = .018, F = M.film, open = o.문짝 === '오픈 선반', 속 = open && M.hot || F;
    const seen = open || o.문짝 === '유리 문짝' || !!o.문짝설계 && o.문짝설계.칸들.some(k => k.종류 === '유리' || k.종류 === '블라인드');
    const J = o.손잡이 === '손잡이 없음' && !open ? .03 : 0, 손 = o.손잡이설계 || 기본손[o.손잡이];
    // y0 = 장 아랫면, 받침 = 문짝 아래 어두운 걸레받이 높이, z = 장 앞면
    const 장 = (y0, H, D, 받침, z, 자리) => {
      const U = new T.Group(), lo = 받침, hh = H - lo;
      U.add(box(0, 0, -D, t, H, D - .0202, F), box(W - t, 0, -D, t, H, D - .0202, F), box(t, H - t, -D, W - 2 * t, t, D - .0202, F),
        box(t, lo, -D, W - 2 * t, t, D - .0202, F), box(t, lo, -D, W - 2 * t, hh, .01, F));
      if (lo) U.add(box(t, 0, -.06, W - 2 * t, lo, .01, M.dark));
      if (seen) { U.add(box(t, lo + hh / 2, -D, W - 2 * t, t, D - .03, 속)); if (속 !== F) U.add(box(t, lo, -D + .0101, W - 2 * t, hh, .001, 속)); for (let i = 1; i < n; i++) U.add(box(i * bw - t / 2, lo, -D, t, hh, D - .022, 속)); }
      else U.add(box(t, lo, -.0255, W - 2 * t, hh - .001, .005, M.dark));
      if (!open) for (let i = 0; i < n; i++) {
        const w = bw - .007, h = hh - .004 - J, side = i % 2 && o.손잡이 !== '세로 라인' ? 'left' : 'right';
        const f = leaf(w, h, o.문짝설계 ? designSpec(o.문짝설계, w, h) : furnitureSpec(o.문짝, w, h), M, { name: o.손잡이, side, 설계: 손 ? Object.assign({}, 손, { 자리 }) : null });
        f.position.set(i * bw + .0035, lo + .002 + (자리 === '아래' ? J : 0), -.02); U.add(f);
      }
      U.position.set(0, y0, z); G.add(U);
    };
    const { 상부, 하부 } = o.싱크;
    if (o.종류 !== '상부장') {
      장(0, 하부.높이, 하부.깊이, .1, 0, '위');
      // 상판과 물 쓰는 자리 (필름은 안 붙인다)
      const y = 하부.높이, a = Math.min(.7, W * .5), x = (W - a) / 2;
      G.add(box(-.005, y, -하부.깊이, W + .01, .035, 하부.깊이 + .012, M.top));
      if (M.tile) G.add(box(0, y + .035, -하부.깊이, W, 상부y - y - .035, .006, M.tile));   // 벽 타일
      if (o.꺾임줄) G.add(box(x, y + .0352, -하부.깊이 + .1, a, .006, .36, M.black || M.dark));   // 꺾인 쪽엔 전기레인지 자리
      else G.add(box(x, y + .0352, -하부.깊이 + .1, a, .002, .38, M.dark), box(W / 2 - .012, y + .035, -하부.깊이 + .05, .024, .26, .024, M.metal), box(W / 2 - .012, y + .28, -하부.깊이 + .05, .024, .02, .19, M.metal));
    }
    if (o.종류 !== '하부장') 장(상부y, 상부.높이, 상부.깊이, 0, 상부.깊이 - 하부.깊이, '아래');
    return { group: G, w: W, h: o.종류 === '하부장' ? 하부.높이 + .04 : 상부y + 상부.높이, d: 하부.깊이, y0: o.종류 === '상부장' ? 1.1 : 0 };
  }

  /* 싱크대 모양 (ㄱ자·ㄷ자 + 식탁 + 큰 장). o.모양 = QuoteSide 정리 값(배치·꺾1·꺾2·식탁·식탁폭·냉장고장·키큰장·뒤집기).
     가운데 벽 앞면 = z 0, x 0~W. 꺾인 쪽은 왼쪽이 x 0 을, 오른쪽이 x W 를 앞면으로 z 0 부터 앞으로 나온다.
     안 뒤집었을 때 일자·ㄱ자는 왼쪽 끝에 식탁·오른쪽 끝에 큰 장, ㄷ자는 그 반대 (quote_side.js 끝가림 과 같다) */
  const 큰장높이 = 2.15;
  function layout(o, M) {
    const M전 = M, 섬M = M.hotSide ? Object.assign({}, M, { film: M.hotSide }) : M;   // 아일랜드는 통째로 손이 더 가는 곳
    const G = new T.Group(), s = o.모양, S = o.싱크, 위 = o.종류 !== '하부장', 아래 = o.종류 !== '상부장', F = M.film;
    const D = S.하부.깊이, H = S.하부.높이, UD = S.상부.깊이, UH = S.상부.높이, t = .018;
    const ㄷ = s.배치 === 'ㄷ자', A = s.배치 && s.배치 !== '일자' ? s.꺾1 : 0, B = ㄷ ? s.꺾2 : 0, W = Math.max(.5, o.폭 - A - B);
    const 더 = root.Shape3DMore, 이음 = root.QuoteShapes.더모양.아일랜드.findIndex((x) => x.이름 === s.이음) + 1;
    const 줄 = (폭, 꺾임줄, 불만) => kitchen(Object.assign({}, o, { 모양: null, 폭, 꺾임줄: 꺾임줄 || 불만, 문수: 꺾임줄 ? Math.max(1, Math.round(폭 / .45)) : Math.min(o.문수, Math.max(1, Math.floor(폭 / .2))) }), M).group;
    G.add(줄(W, false, 이음 === 6 && s.식탁 === '붙은'));   // 싱크볼이 아일랜드에 있으면 벽 쪽은 전기레인지만
    const 팔 = (길이, 왼) => {
      const g = 줄(길이, true);
      g.rotation.y = 왼 ? Math.PI / 2 : -Math.PI / 2; g.position.set(왼 ? 0 : W, 0, 왼 ? 길이 : 0); G.add(g);
      const x = 왼 ? -D : W;   // 모서리: 상판과 상부장 막음판
      if (아래) G.add(box(x, 0, -D, D, H, D - .0005, F), box(x, H, -D, D, .035, D + .001, M.top));
      if (아래 && M.tile) G.add(box(x, H + .035, -D, D, 상부y - H - .035, .006, M.tile), box(왼 ? -D : W + D - .006, H + .035, -D, .006, 상부y - H - .035, D, M.tile));
      if (위 && !(더 && 더.위없음(o.문짝))) G.add(box(x, 상부y, -D, D, UH, UD, F), box(왼 ? -D : W + D - UD, 상부y, UD - D, UD, UH, D - UD, F));
    };
    if (A) 팔(A, true);
    if (B) 팔(B, false);

    const 유리문 = o.문짝 === '유리 문짝' || !!o.문짝설계 && o.문짝설계.칸들.some(k => k.종류 === '유리' || k.종류 === '블라인드');   // 뒤에 검은 판을 대지 않는다
    // 큰 장·식탁 문짝도 싱크대와 같은 모양으로 (오픈 선반이면 민자 문)
    const 모양문 = (w, h, i, 자리, M1) => {
      const M = M1 || M전;
      if (o.문짝 === '오픈 선반') return leaf(w, h, {}, M);
      const 손 = o.손잡이설계 || 기본손[o.손잡이];
      return leaf(w, h, o.문짝설계 ? designSpec(o.문짝설계, w, h) : furnitureSpec(더 ? 더.바탕(o.문짝) : o.문짝, w, h), M,
        { name: o.손잡이, side: i % 2 && o.손잡이 !== '세로 라인' ? 'left' : 'right', 설계: 손 ? Object.assign({}, 손, { 자리 }) : null });
    };
    // 문짝 두 겹 사이에 어두운 틈을 둔 통짜 장 한 칸 (앞 = z 0)
    const 문들 = (g, x, y, w, h, n, 자리) => { if (!유리문) g.add(box(x, y, -.0255, w, h, .005, M.dark)); for (let i = 0; i < n; i++) { const f = 모양문(w / n - .004, h - .004, i, 자리); f.position.set(x + i * w / n + .002, y + .002, -.02); g.add(f); } };
    if (s.냉장고장 || s.키큰장) {
      const g = new T.Group(), C = 큰장높이, d = .66; let x = 0;
      if (s.키큰장) {
        const w = .62;
        g.add(box(x, 0, -d, t, C, d - .0202, F), box(x + w - t, 0, -d, t, C, d - .0202, F), box(x, C - t, -d, w, t, d - .0202, F), box(x, 0, -d, w, C, .01, F), box(x, .8, -d, w, t, d - .0202, F), box(x, 1.27, -d, w, t, d - .0202, F));
        g.add(box(x + t, 0, -.06, w - 2 * t, .08, .01, M.dark));
        if (M.black) g.add(box(x + .06, .819, -.5, w - .12, .3, .42, M.steel), box(x + .08, .84, -.08, w - .25, .26, .004, M.black));   // 전자레인지
        문들(g, x, .08, w, .72, 1, '위'); 문들(g, x, 1.29, w, C - 1.29, 1, '아래'); x += w;
      }
      if (s.냉장고장) {
        const w = 1, 문y = 1.8;
        g.add(box(x, 0, -d, t * 1.6, C, d, F), box(x + w - t * 1.6, 0, -d, t * 1.6, C, d, F), box(x, 0, -d, w, C, .01, F), box(x, 문y, -d, w, t, d - .0202, F), box(x, C - t, -d, w, t, d - .0202, F));
        if (M.steel) { g.add(box(x + .05, .03, -d + .02, w - .1, 1.72, d - .04, M.steel), box(x + w / 2 - .002, .03, -.0195, .004, 1.72, .001, M.dark)); [-1, 1].forEach(k => g.add(box(x + w / 2 + k * .035 - .008, .6, -.012, .016, .75, .02, M.metal))); }   // 냉장고
        문들(g, x + t * 1.6, 문y, w - t * 3.2, C - 문y, 2, '아래');
      }
      if (ㄷ) { g.rotation.y = Math.PI / 2; g.position.set(0, 0, A + x + (s.냉장고장 ? 1 : 0)); } else g.position.set(W, 0, 0);
      G.add(g);
    }

    const 식 = s.식탁, L = s.식탁폭 || 1.5;
    if (식) {
      const 깊 = 식 === '섬' ? .8 : .6, g = new T.Group();   // g: 길이 x 0~L, 거실 쪽 뒷판 = z 깊
      if (식 === '다리') {
        g.add(box(0, .72, 0, L, .035, 깊, M.top));
        [.08, 깊 - .12].forEach(z => g.add(box(L - .12, 0, z, .04, .72, .04, M.metal)));
      } else if (식 === '붙은' && 이음 && 더) {
        더.아일랜드단(이음, g, L, 깊, 섬M, (w, h, i) => 모양문(w, h, i, '위', 섬M));
      } else {
        g.add(box(0, 0, .02, L, H, 깊 - .02, 섬M.film), box(-.01, H, -.01, L + .02, .035, 깊 + .02, M.top));
        const n = Math.max(2, Math.round(L / .5)), b = new T.Group();   // 주방 쪽 문짝
        b.add(box(0, .1, -.004, L, H - .1, .002, M.dark));
        for (let i = 0; i < n; i++) { const f = 모양문(L / n - .004, H - .104, i, '위', 섬M); f.position.set(i * L / n + .002, .102, 0); b.add(f); }
        b.rotation.y = Math.PI; b.position.set(L, 0, .02); g.add(b);
      }
      if (식 === '섬') g.position.set(ㄷ ? (W - L) / 2 : A ? Math.max(.8, (W - L) / 2) : (W - L) / 2, 0, ㄷ ? Math.max(A, B) + .6 : 1);
      else if (ㄷ) { g.scale.x = -1; g.position.set(W + D, 0, B); }
      else if (A) g.position.set(-D, 0, A);
      else { g.rotation.y = -Math.PI / 2; g.position.set(0, 0, -D); }   // 일자: 왼쪽 끝에서 앞으로 나온다
      G.add(g);
    }
    const R = new T.Group(); R.add(G);
    if (s.뒤집기) G.scale.x = -1;
    return { group: R, w: W, h: 큰장높이, d: D, 모양: true, 팔들: [A, B], y0: 아래 ? 0 : 1.1 };
  }

  /* 필름이 붙는 면적(㎡)과 따로 재단하는 면 수. 거울은 뺀다. 문짝 모서리 감는 분량·버리는 분량도 뺀 값 */
  function measureSide(o, kind) {
    if (!kind || kind === '없음') return { area: 0, flat: 0, n: 0 };
    const op = openings(o, kind), flat = o.높이 * o.깊이; let area = flat, n = 1;
    op.list.forEach(c => {
      area += 2 * (op.w + c.h) * o.안깊이 - (c.mirror ? op.w * c.h : 0); n += c.mirror ? 4 : 5;
    });
    return { area, flat, n: n + (op.door ? 1 : 0) };
  }
  function measure(o) {
    const { bw, hh, low, m } = bays(o), R = measureSide(o, o.옆면), L = measureSide(o, o.왼옆면), open = o.문짝 === '오픈 선반';
    let front = o.폭 * o.높이, frontN = 1 + (칸있음(o.옆면) ? 1 : 0) + (칸있음(o.왼옆면) ? 1 : 0) + (open ? 0 : o.문수), mirror = 0;
    if (m >= 0) {
      const all = o.거울칸 === '전체', h = all ? hh : hh - low;
      mirror = bw * h; front -= mirror; frontN += (open ? 1 : 0) - (all ? 1 : 0);
      if (o.거울칸 === '움푹') { front += 2 * (bw + h) * o.안깊이; frontN += 4; }
    }
    return { front, frontN, mirror, side: R.area + L.area, flat: R.flat + L.flat, sideN: R.n + L.n, right: R.area, left: L.area };
  }
  root.Shape3D = { door, cabinet, kitchen, measure, sideUnit, box, leaf, plate, cutPath, rectPath, furnitureSpec, doorSpec, designSpec, three: () => T, 쓰기(three) { T = three; } };
})(self);
