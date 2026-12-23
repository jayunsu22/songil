/* 새 모양 그림 그리기 (12/23 사장님: 현장마다 새 모양이 나오니 사진을 넣으면 맞는 그림이 만들어지게).
   AI 는 그림(SVG)을 직접 그리지 않고 '설계' 만 돌려준다 - 칸을 위에서 아래로 몇 개, 칸마다 종류와 살·홈 수.
   여기서 그 설계로 늘 같은 모양새의 단순 그림을 그린다. 숫자·정해진 낱말만 쓰니 이상한 글이 그림에 들어갈 수 없다.

   문·가구 문짝 설계: { 칸들: [{ 높이, 종류, 가로살, 세로살 }], 손잡이: true }
     종류 = 민자 | 유리 | 블라인드 | 판넬 | 음각 | 루바 | 가로홈 | 세로홈
     높이 = 칸끼리 비율 (1, 1 이면 반반)
   샤시 설계: { 틀: 일반 | 시스템 | 상가, 줄들: [{ 높이, 칸들: [{ 너비, 종류 }] }] }
     칸 종류 = 고정 | 미닫이 | 여닫이 | 들창
   손잡이 설계(12/23): { 종류: 막대 | 동그라미 | 홈 | 구멍 | 컷, 방향: 세로 | 가로, 자리: 위 | 가운데 | 아래, 쪽: 옆 | 중앙, 길이: cm }
   DOM/네트워크 없는 순수 모듈. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ShapeDesign = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const 선 = '#5b4a36', 판색 = '#efe6d8', 유리 = '#cfe3ef', 파임 = '#e2d3bb';
  const 샤시선 = '#4b5563', 샤시틀 = '#dcc6a2';
  const 문칸종류 = ['민자', '유리', '블라인드', '판넬', '음각', '루바', '가로홈', '세로홈'];
  const 샤시칸종류 = ['고정', '미닫이', '여닫이', '들창'];
  const 틀종류 = ['일반', '시스템', '상가'];

  function 수(v, 작은, 큰, 기본) {
    const n = Number(v);
    if (!isFinite(n)) return 기본;
    return Math.max(작은, Math.min(큰, n));
  }
  function 정수(v, 작은, 큰, 기본) { return Math.round(수(v, 작은, 큰, 기본)); }
  function r(n) { return Math.round(n * 10) / 10; }
  function 줄(x1, y1, x2, y2, w, c) { return '<path d="M' + r(x1) + ' ' + r(y1) + 'L' + r(x2) + ' ' + r(y2) + '" stroke="' + (c || 선) + '" stroke-width="' + (w || 1.4) + '" fill="none"/>'; }
  function 네모(x, y, w, h, 채움, 굵기, c, 점선) {
    return '<rect x="' + r(x) + '" y="' + r(y) + '" width="' + r(w) + '" height="' + r(h) + '" fill="' + (채움 || 'none') + '" stroke="' + (c || 선) + '" stroke-width="' + (굵기 || 1.4) + '"' + (점선 ? ' stroke-dasharray="3 2"' : '') + '/>';
  }

  /* 설계 다듬기: 모르는 종류는 민자/고정, 숫자는 범위 안으로. AI 답이나 손으로 고친 것 모두 여기를 지난다 */
  function 문설계정리(d) {
    d = d && typeof d === 'object' ? d : {};
    let 칸들 = Array.isArray(d.칸들) ? d.칸들.slice(0, 6) : [];
    칸들 = 칸들.map(function (k) {
      k = k && typeof k === 'object' ? k : {};
      return {
        높이: 수(k.높이, 0.2, 10, 1),
        종류: 문칸종류.indexOf(k.종류) >= 0 ? k.종류 : '민자',
        가로살: 정수(k.가로살, 0, 20, 0),
        세로살: 정수(k.세로살, 0, 8, 0),
      };
    });
    if (!칸들.length) 칸들 = [{ 높이: 1, 종류: '민자', 가로살: 0, 세로살: 0 }];
    return { 칸들: 칸들, 손잡이: d.손잡이 !== false };
  }
  function 샤시설계정리(d) {
    d = d && typeof d === 'object' ? d : {};
    let 줄들 = Array.isArray(d.줄들) ? d.줄들.slice(0, 4) : [];
    줄들 = 줄들.map(function (j) {
      j = j && typeof j === 'object' ? j : {};
      let 칸들 = Array.isArray(j.칸들) ? j.칸들.slice(0, 6) : [];
      칸들 = 칸들.map(function (k) {
        k = k && typeof k === 'object' ? k : {};
        return { 너비: 수(k.너비, 0.2, 10, 1), 종류: 샤시칸종류.indexOf(k.종류) >= 0 ? k.종류 : '고정' };
      });
      if (!칸들.length) 칸들 = [{ 너비: 1, 종류: '고정' }];
      return { 높이: 수(j.높이, 0.2, 10, 1), 칸들: 칸들 };
    });
    if (!줄들.length) 줄들 = [{ 높이: 1, 칸들: [{ 너비: 1, 종류: '미닫이' }, { 너비: 1, 종류: '미닫이' }] }];
    return { 틀: 틀종류.indexOf(d.틀) >= 0 ? d.틀 : '일반', 줄들: 줄들 };
  }
  const 손잡이종류 = ['막대', '동그라미', '홈', '구멍', '컷'];
  function 손잡이설계정리(d) {
    d = d && typeof d === 'object' ? d : {};
    const 중 = function (목록, v) { return 목록.indexOf(v) >= 0 ? v : 목록[0]; };
    return { 종류: 중(손잡이종류, d.종류), 방향: 중(['세로', '가로'], d.방향), 자리: 중(['가운데', '위', '아래'], d.자리),
      쪽: 중(['옆', '중앙'], d.쪽), 길이: 정수(d.길이, 5, 220, 20) };
  }
  function 정리(분류, d) { return 분류 === '샤시' ? 샤시설계정리(d) : 분류 === '손잡이' ? 손잡이설계정리(d) : 문설계정리(d); }
  // 가구 문짝(60×90) 위에 얹는 손잡이 덧그림. 문짝 높이를 180cm 로 보고 길이를 줄여 그린다
  function 손잡이짝(설계) {
    const d = 손잡이설계정리(설계), y = { 위: 14, 가운데: 45, 아래: 76 }[d.자리], x = d.쪽 === '중앙' ? 30 : 44;
    if (d.종류 === '동그라미') return '<circle cx="' + x + '" cy="' + y + '" r="3.2" fill="#9ca3af" stroke="#4b5563" stroke-width="1"/>';
    if (d.종류 === '구멍') return '<circle cx="' + x + '" cy="' + y + '" r="4" fill="#ffffff" stroke="' + 선 + '" stroke-width="1.4"/>';
    if (d.종류 === '컷') return '<path d="M51 ' + (y - 9) + 'Q41 ' + y + ' 51 ' + (y + 9) + '" stroke="' + 선 + '" stroke-width="1.6" fill="none"/>';
    const 가로 = d.방향 === '가로', L = Math.max(6, Math.min(가로 ? 38 : 76, d.길이 * 82 / 180)), t = d.종류 === '홈' ? 3 : 3.6;
    const w = 가로 ? L : t, h = 가로 ? t : L;
    const xx = Math.min(50 - w, Math.max(10, x - w / 2)), yy = Math.min(83 - h, Math.max(7, y - h / 2));
    return d.종류 === '홈' ? 네모(xx, yy, w, h, '#374151', 0.8, '#1f2937') : 네모(xx, yy, w, h, '#9ca3af', 1, 샤시선);
  }

  // 칸 하나 (x,y,w,h 안쪽)
  function 문칸(k, x, y, w, h) {
    let o = '';
    const 살 = function () {
      let s = '';
      for (let i = 1; i <= k.가로살; i++) s += 줄(x, y + h * i / (k.가로살 + 1), x + w, y + h * i / (k.가로살 + 1));
      for (let i = 1; i <= k.세로살; i++) s += 줄(x + w * i / (k.세로살 + 1), y, x + w * i / (k.세로살 + 1), y + h);
      return s;
    };
    if (k.종류 === '민자') return '';
    if (k.종류 === '유리') return 네모(x, y, w, h, 유리) + 살();
    if (k.종류 === '블라인드') {
      o = 네모(x, y, w, h, 유리);
      const n = k.가로살 || Math.max(4, Math.round(h / 4));
      for (let i = 1; i <= n; i++) o += 줄(x, y + h * i / (n + 1), x + w, y + h * i / (n + 1), 1);
      return o;
    }
    if (k.종류 === '판넬') {
      const n = Math.max(1, k.세로살 + 1), gap = 3, kw = (w - gap * (n - 1)) / n;
      for (let i = 0; i < n; i++) {
        const xx = x + i * (kw + gap);
        o += 네모(xx, y, kw, h) + 네모(xx + 2.5, y + 2.5, Math.max(1, kw - 5), Math.max(1, h - 5), '', 0.9);
      }
      return o;
    }
    if (k.종류 === '음각') return 네모(x, y, w, h, 파임) + 줄(x + 1, y + 1.5, x + w - 1, y + 1.5, 1.6) + 줄(x + 1.5, y + 1, x + 1.5, y + h - 1, 1.6) + 살();
    if (k.종류 === '루바') {
      o = 네모(x, y, w, h);
      const n = k.가로살 || Math.max(3, Math.round(h / 5));
      for (let i = 1; i <= n; i++) { const yy = y + h * i / (n + 1); o += 줄(x + 1, yy - 1.5, x + w - 1, yy + 1.5, 0.9); }
      return o;
    }
    if (k.종류 === '가로홈') {
      const n = k.가로살 || 3;
      for (let i = 1; i <= n; i++) o += 줄(x - 3, y + h * i / (n + 1), x + w + 3, y + h * i / (n + 1), 1.6);
      return o;
    }
    if (k.종류 === '세로홈') {
      const n = k.세로살 || 3;
      for (let i = 1; i <= n; i++) o += 줄(x + w * i / (n + 1), y - 3, x + w * i / (n + 1), y + h + 3, 1.6);
      return o;
    }
    return '';
  }

  /* 문(60×110, 문그림과 같은 틀) · 가구 문짝(60×90, quote_shape_art 가구판과 같은 틀) */
  function 문짝속(d, 판) {
    const 칸들 = d.칸들, gap = 4;
    const 합 = 칸들.reduce(function (a, k) { return a + k.높이; }, 0);
    const 안h = 판.h - 판.여백 * 2 - gap * (칸들.length - 1);
    let y = 판.y + 판.여백, o = '';
    칸들.forEach(function (k) {
      const h = 안h * k.높이 / 합;
      o += 문칸(k, 판.x + 판.옆, y, 판.w - 판.옆 * 2, h);
      y += h + gap;
    });
    return o;
  }
  function 문그림(설계, opts) {
    opts = opts || {};
    const d = 문설계정리(설계);
    const 판 = { x: 10, y: 4, w: 40, h: 102, 여백: 6, 옆: 5 };
    const 손 = d.손잡이 ? '<path d="M43 57h5" stroke="' + 선 + '" stroke-width="2.4" stroke-linecap="round"/>' : '';
    return '<svg width="' + (opts.w || 54) + '" height="' + (opts.h || 98) + '" viewBox="0 0 60 110" role="img" aria-label="새 모양">' +
      네모(10, 4, 40, 102, 판색, 2) + 문짝속(d, 판) + 손 + '</svg>';
  }
  // 가구 문짝 한 짝 속 (손잡이는 quote_shapes 가 덧그림)
  function 가구짝(설계) {
    const d = 문설계정리(설계);
    return 네모(8, 4, 44, 82, 판색, 2) + 문짝속(d, { x: 8, y: 4, w: 44, h: 82, 여백: 5, 옆: 5 });
  }

  // 샤시 (140×100, quote_shape_art 샤시와 같은 틀)
  function 샤시칸(k, x, y, w, h, 틀) {
    const 두께 = 틀 === '시스템' ? 5 : 틀 === '상가' ? 2.5 : 4;
    let o = 네모(x, y, w, h, 샤시틀, 1.4, 샤시선) + 네모(x + 두께, y + 두께, Math.max(1, w - 두께 * 2), Math.max(1, h - 두께 * 2), 유리, 1, 샤시선);
    if (k.종류 === '여닫이') o += '<path d="M' + r(x + 두께) + ' ' + r(y + 두께) + 'L' + r(x + w - 두께) + ' ' + r(y + h / 2) + 'L' + r(x + 두께) + ' ' + r(y + h - 두께) + '" stroke="' + 샤시선 + '" stroke-width="0.9" stroke-dasharray="3 2" fill="none"/>';
    if (k.종류 === '미닫이') o += 줄(x + w - 두께 - 4, y + h / 2 - 4, x + w - 두께 - 4, y + h / 2 + 4, 2.4, 샤시선);
    if (k.종류 === '들창') o += 줄(x + w / 2 - 6, y + h - 두께 - 3, x + w / 2 + 6, y + h - 두께 - 3, 2.4, 샤시선);
    return o;
  }
  function 샤시그림(설계, opts) {
    opts = opts || {};
    const d = 샤시설계정리(설계);
    const 겉 = d.틀 === '상가' ? 3 : 6, X = 4, Y = 4, W = 132, H = 92;
    const 합h = d.줄들.reduce(function (a, j) { return a + j.높이; }, 0);
    let y = Y + 겉, o = 네모(X, Y, W, H, 샤시틀, 2, 샤시선);
    const 안H = H - 겉 * 2 - 2 * (d.줄들.length - 1);
    d.줄들.forEach(function (j) {
      const h = 안H * j.높이 / 합h;
      const 합w = j.칸들.reduce(function (a, k) { return a + k.너비; }, 0);
      const 안W = W - 겉 * 2 - 2 * (j.칸들.length - 1);
      let x = X + 겉;
      j.칸들.forEach(function (k) {
        const w = 안W * k.너비 / 합w;
        o += 샤시칸(k, x, y, w, h, d.틀);
        x += w + 2;
      });
      y += h + 2;
    });
    return '<svg width="' + (opts.w || 84) + '" height="' + (opts.h || 60) + '" viewBox="0 0 140 100" role="img" aria-label="새 샤시 모양">' + o + '</svg>';
  }

  return {
    문칸종류: 문칸종류, 샤시칸종류: 샤시칸종류, 틀종류: 틀종류, 손잡이종류: 손잡이종류,
    손잡이설계정리: 손잡이설계정리, 손잡이짝: 손잡이짝,
    문설계정리: 문설계정리, 샤시설계정리: 샤시설계정리, 정리: 정리,
    문그림: 문그림, 가구짝: 가구짝, 샤시그림: 샤시그림,
  };
});
