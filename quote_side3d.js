/* 🧊 붙박이장 3D 그림 (2026-12-23 사장님: 앞면만이 아니라 옆면까지 실제처럼). 방문견적 옆면 고르기 창과 견적서가 같이 쓴다.
   three.js 는 무거워서 처음 볼 때만 받는다. 필름은 고객이 정하므로 흰색 한 가지.
   장 = { 종류: 장(기본)·싱크대·상부장·하부장 | 문, 폭(m), 문짝, 손잡이, 문짝설계, 손잡이설계, 옆면: QuoteSide.정리 값 | null }
     종류 '문' 은 문짝(모양 이름)과 문짝설계만 본다
   장.강조 = 손 많이 가는 곳을 주황색으로 칠할까 (true = 모양·옆면, false = 옆면만, 없으면 안 칠함)
   QuoteSide3D.크게(제목, 장)                                                화면 가득 열어 돌려 보는 창
   QuoteSide3D.보기(칸, 장) → Promise<{ 그리기(장), 시점(이름), 끄기() }>   손가락으로 돌려 보는 화면
   QuoteSide3D.사진(장, 너비, 높이) → Promise<그림 주소>                    견적서에 넣는 멈춘 그림 */
(function (root) {
  const 틀 = 'https://cdn.jsdelivr.net/npm/three@0.147.0/';
  const 받을것 = [
    ['build/three.min.js', 'sha384-vV17nr/rMaJqmeZkFUzXLpHdQ+ME5QHKdydaqqN+3Ga39RJlNrTatJxHwGV4ml2C'],
    ['examples/js/controls/OrbitControls.js', 'sha384-I0DMsfimAPIqWT8lF+oA997gRgdUi3jhidoTq3fN0zmn35smXZukD01FLnsPRU9i'],
  ];
  let 받는중 = null;
  function 받기([길, 지문]) {
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 틀 + 길; s.integrity = 지문; s.crossOrigin = 'anonymous';
      s.onload = ok; s.onerror = () => no(new Error('3D 그림을 받지 못했어요'));
      document.head.appendChild(s);
    });
  }
  function 준비() {
    if (!받는중) {
      받는중 = 받기(받을것[0]).then(() => 받기(받을것[1])).then(() => root.Shape3D.쓰기(root.THREE));
      받는중.catch(() => { 받는중 = null; });   // 다음에 다시 받는다
    }
    return 받는중;
  }

  function 치수(장) {
    const 섬 = root.QuoteShapes.섬모양(장.문짝), s = root.QuoteSide.섬그림(장.문짝, 장.옆면, Number(장.폭) || 1, 장.종류) || {}, 폭 = Math.min(s.배치 && s.배치 !== '일자' ? 12 : 6, Math.max(1, Number(장.폭) || 1));
    return Object.assign({
      종류: 장.종류 || '장', 싱크: root.QuoteSide.싱크, 폭: 폭, 문수: s.문수 || 장.문수 || root.QuoteSide.기본문수(폭, 장.종류), 문짝: 섬 ? '민자' : 장.문짝 || '민자', 손잡이: 장.손잡이 || '',
      문짝설계: 장.문짝설계, 손잡이설계: 장.손잡이설계, 옆면: s.오른 || '없음', 왼옆면: s.왼 || '없음',
      거울칸: s.거울칸 || '없음', 거울자리: s.거울자리 || 0,
      모양: 장.종류 && 장.종류 !== '장' && root.QuoteSide.모양있음(s) ? s : null,
    }, root.QuoteSide.크기);
  }

  /* 바닥·상판·타일 무늬 (12/23 사장님: 실물처럼). 그림 파일 없이 그때 그린다. 가구는 흰색 그대로 - 필름은 고객이 정한다.
     칸 = 무늬 한 장이 덮는 실제 길이(m). 모든 면의 무늬 좌표가 1 = 1m 라 그대로 이어진다 (quote_shape3d.js realUV) */
  const 무늬들 = {};
  function 무늬(이름, 칸, 그리는법) {
    if (!무늬들[이름]) {
      const c = document.createElement('canvas');
      c.width = c.height = 1024;
      let 씨 = 7;   // 볼 때마다 같은 무늬가 나오게 정해진 난수
      그리는법(c.getContext('2d'), () => (씨 = (씨 * 16807) % 2147483647) / 2147483647);
      무늬들[이름] = c;
    }
    const t = new root.THREE.CanvasTexture(무늬들[이름]);
    t.wrapS = t.wrapT = root.THREE.RepeatWrapping;
    t.repeat.set(1 / 칸, 1 / 칸);
    t.encoding = root.THREE.sRGBEncoding;
    t.anisotropy = 8;
    return t;
  }
  function 마루(g, r) {
    const 줄 = 12, h = 1024 / 줄;
    for (let i = 0; i < 줄; i++) for (let k = 0, 밀림 = Math.floor(r() * 1024); k < 1; k++) {
      const x = 밀림, 밝 = 46 + r() * 9;
      [x, x - 1024].forEach((x0) => { g.fillStyle = 'hsl(' + (31 + r() * 4) + ',29%,' + 밝 + '%)'; g.fillRect(x0, i * h, 1024, h); });
      for (let n = 0; n < 26; n++) {
        const y = i * h + r() * h, 휨 = (r() - 0.5) * 10;
        g.strokeStyle = 'rgba(105,66,30,' + (0.05 + r() * 0.12) + ')'; g.lineWidth = 0.6 + r() * 1.8;
        [x, x - 1024].forEach((x0) => {
          g.save(); g.beginPath(); g.rect(x0, i * h, 1024, h); g.clip();
          g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo(x0 + 512, y + 휨, x0 + 1024, y); g.stroke(); g.restore();
        });
      }
      g.fillStyle = 'rgba(70,42,20,.55)';
      [x, x - 1024].forEach((x0) => g.fillRect(x0, i * h, 2, h));
      g.fillRect(0, i * h, 1024, 1.5);
    }
  }
  function 돌(g, r) {
    g.fillStyle = '#a8a199'; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 9000; i++) {
      const v = r();
      g.fillStyle = v < 0.45 ? 'rgba(120,112,102,.35)' : v < 0.8 ? 'rgba(225,220,212,.5)' : 'rgba(80,72,64,.4)';
      const a = 1 + r() * 4; g.fillRect(r() * 1024, r() * 1024, a, a);
    }
  }
  function 타일(g, r) {
    const w = 256, h = 128;
    g.fillStyle = '#a9a295'; g.fillRect(0, 0, 1024, 1024);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) {
      g.fillStyle = 'hsl(42,20%,' + (84 + ((x + 4 + y * 3) % 4)) + '%)';
      g.fillRect(x * w + (y % 2 ? w / 2 : 0) + 3, y * h + 3, w - 6, h - 6);
      if (y % 2 && x === -1) g.fillRect(3 * w + w / 2 + 3, y * h + 3, w / 2, h - 6);
    }
  }

  function 무대(cv) {
    const T = root.THREE, R = new T.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
    R.outputEncoding = T.sRGBEncoding;
    R.shadowMap.enabled = true;
    R.shadowMap.type = T.PCFSoftShadowMap;
    R.shadowMap.autoUpdate = false;
    R.toneMapping = T.ACESFilmicToneMapping;
    R.toneMappingExposure = 0.92;
    const sc = new T.Scene();
    sc.background = new T.Color('#f1ede6').convertSRGBToLinear();
    // 거울·손잡이에 비치는 작은 방: 큰 창 하나 + 천장 등
    const env = new T.Scene();
    env.add(new T.Mesh(new T.BoxGeometry(10, 6, 10), new T.MeshBasicMaterial({ color: '#5d5a56', side: T.BackSide })));
    const lamp = (x, y, z, w, h, ry, rx, c) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c, c, c), side: T.DoubleSide }));
      m.position.set(x, y, z); m.rotation.set(rx, ry, 0); env.add(m);
    };
    lamp(-4.8, 0.5, 2, 5, 3.5, Math.PI / 2, 0, 2.2);
    lamp(0, 2.9, 1, 4, 4, 0, Math.PI / 2, 1.6);
    lamp(4.8, 0, 3, 2, 3, Math.PI / 2, 0, 0.5);
    sc.environment = new T.PMREMGenerator(R).fromScene(env, 0.03).texture;
    const cam = new T.PerspectiveCamera(42, 1, 0.05, 40);
    const sun = new T.DirectionalLight('#ffe9cc', 1.45);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 6;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.012;
    Object.assign(sun.shadow.camera, { left: -4.6, right: 4.6, top: 3.6, bottom: -3.6, near: 0.1, far: 14 });
    sc.add(sun, sun.target);
    sc.add(new T.HemisphereLight('#ffffff', '#d9b98f', 0.22));
    // three 0.147 은 색 글자(#…)를 화면 색이 아니라 빛 양으로 읽어 온통 뿌옇게 나온다 - 바꿔서 넣는다
    const std = (o) => { const m = new T.MeshStandardMaterial(Object.assign({ envMapIntensity: 0.55 }, o)); if (o.color) m.color.convertSRGBToLinear(); return m; };
    const 흰 = std({ color: '#ebe7df', roughness: 0.42 });
    const 재질 = {
      rail: std({ color: '#ff5a18', roughness: 0.6, envMapIntensity: 0.4, emissive: '#701800' }),   // 2중창 가운데 레일 (2027-01-01 사장님: 흰색이라 안 보임)
      film: 흰, side: 흰, old: std({ color: '#a98557', roughness: 0.6 }),
      dark: std({ color: '#24211e', roughness: 1, envMapIntensity: 0.3 }), groove: std({ color: '#37322c', roughness: 1, envMapIntensity: 0.5 }),
      shade: std({ color: '#a59d91', roughness: 1, envMapIntensity: 0.3 }),
      line: std({ color: '#4b4a49', roughness: 0.4, metalness: 0.5 }), metal: std({ color: '#b9bbbd', roughness: 0.28, metalness: 1 }),
      glass: std({ color: '#d7e8ee', roughness: 0.12, transparent: true, opacity: 0.42, depthWrite: false }),
      top: std({ map: 무늬('돌', 0.6, 돌), roughness: 0.22 }), tile: std({ map: 무늬('타일', 0.6, 타일), roughness: 0.18 }),
      steel: std({ color: '#aeb2b5', roughness: 0.32, metalness: 0.85 }), black: std({ color: '#16171a', roughness: 0.12 }),
      mirror: std({ color: '#93a8ad', roughness: 0.05, metalness: 1, envMapIntensity: 0.6 }),
    };
    const wall = std({ color: '#cbbfae', roughness: 0.95 }), floor = std({ map: 무늬('마루', 1.9, 마루), roughness: 0.42 }), skirt = std({ color: '#efe8dc', roughness: 0.6 }),
      sky = std({ color: '#a9c6d8', roughness: 1, envMapIntensity: 0.9 }), ceil = std({ color: '#d9d0c2', roughness: 0.95, emissive: '#4a4239' }), glassy = std({ color: '#c3d2d6', roughness: 0.12, metalness: 0.25 });
    const 전구 = std({ color: '#fff3d6', roughness: 1, emissive: '#ffe9b8' });   // 켜진 등·전구
    let G = null, 크기 = null;

    // 손이 많이 가는 곳은 주황색으로 (12/25 사장님 '가 · 면 전체를 색칠'). hot = 고른 모양에서, hotSide = 옆면 선반·아일랜드에서
    const 주황 = std({ color: '#ff5a36', roughness: 0.5, envMapIntensity: 0.4 });
    function 그리기(장) {
      const M = 장.강조 == null ? 재질 : Object.assign({}, 재질, 장.강조 ? { hot: 주황 } : {}, 장.강조 || !root.QuoteShapes.섬모양(장.문짝) ? { hotSide: 주황 } : {});
      if (G) { sc.remove(G); G.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
      const o = 치수(장), B = root.Shape3D.box, W = o.폭, D = o.종류 === '장' ? o.깊이 : o.싱크.하부.깊이, H = o.높이;
      const 왼 = o.왼옆면 !== '없음', 오른 = o.옆면 !== '없음', 양쪽 = 왼 && 오른, 막힘 = !왼 && !오른, 쪽 = 왼 && !오른 ? -1 : 1;
      G = new T.Group();
      R.shadowMap.needsUpdate = true;
      sun.position.set(2.6 * 쪽, 4.1, 3.4);
      sun.target.position.set(0, 0.9, -0.3);
      // 샤시·화장대·벽·몰딩·아치 (quote_shape3d_items.js, 12/24)
      if (root.Shape3DItems && root.Shape3DItems.있나(o.종류)) {
        const r = root.Shape3DItems.그리기(장, o, M, { wall: wall, floor: floor, skirt: skirt, sky: sky, ceil: ceil, glassy: glassy, lamp: 전구 });
        G.add(r.group);
        sc.add(G);
        크기 = r.크기;
        return;
      }
      // 정해진 크기로 그리는 새 모양: 중문·현관문·냉장고장 (quote_shape3d_more.js). 냉장고장은 고른 옆면 선반도 붙인다
      // 미닫이문은 방문 모양을 골라도 옆으로 미는 문으로, 모양을 안 고른 중문(민자)은 3연동으로 (2027-01-02, 장.꼴 = 품목종류)
      const 더 = root.Shape3DMore && (root.Shape3DMore.찾기(o.문짝) || (o.종류 === '문' && !장.안함 && (장.꼴 === '슬라이딩도어' || (장.꼴 === '중문' && o.문짝 === '민자')) ? { 분류: 장.꼴, 번: 0 } : null));
      if (더 && (o.종류 === '문' ? 더.분류 === '중문' || 더.분류 === '현관문' || 더.분류 === '슬라이딩도어' : o.종류 === '장' && 더.분류 === '냉장고장')) {
        const d = root.Shape3DMore.만들기(더.분류, 더.번, M, o.문짝, o.문짝설계), 천 = Math.max(2.4, d.h + 0.05);
        let w = d.w, x0 = 0;
        const 오른 = d.오른 || 0;   // 열린 미닫이문이 벽 앞으로 나온 만큼
        const 끝 = o.안깊이 + 0.03, 옆 = (이름) => root.Shape3D.sideUnit(Object.assign({}, o, { 폭: 끝, 깊이: d.d }), 이름, M), 칸있나 = (이름) => 이름 === '사진' || 이름 === '선반';
        G.add(d.group);
        if (o.종류 === '장') {
          if (칸있나(o.왼옆면)) { const g = 옆(o.왼옆면); g.scale.x = -1; G.add(g); x0 = -끝; }
          if (칸있나(o.옆면)) { const g = 옆(o.옆면); g.position.x = w; G.add(g); w += 끝; }
        }
        if (d.벽 === '구멍') G.add(B(-2.4, 0, -0.13, 2.4 - d.틀, 천, 0.13, wall), B(w + d.틀, 0, -0.13, 2.4 - d.틀, 천, 0.13, wall), B(-d.틀, d.구멍높 || d.h, -0.13, w + 2 * d.틀, 천 - (d.구멍높 || d.h), 0.13, wall),
          B(-2.4, 0, -2.6, w + 4.8, 천, 0.05, wall), B(-3, -0.05, -2.6, w + 6, 0.05, 7, floor), B(-2.4, 0, 0, 2.4 - d.틀, 0.07, 0.012, skirt), B(w + d.틀, 0, 0, 2.4 - d.틀, 0.07, 0.012, skirt));
        else G.add(B(x0 - 1.6, 0, -d.d - 0.1, w - x0 + 3.2, 천, 0.1, wall), B(x0 - 2.6, -0.05, -d.d - 0.1, w - x0 + 5.2, 0.05, d.d + 3.4, floor));
        if (d.벽 === '구석') G.add(B(-0.1, 0, -d.d, 0.1, 천, d.d, wall));
        G.position.x = -(w + 오른 + x0) / 2;
        sc.add(G);
        크기 = { W: w + 오른 - x0 + 0.15, D: d.벽 === '구멍' ? 0.1 : d.d, H: d.h, y0: 0, 쪽: o.종류 === '장' && 쪽 < 0 ? -1 : 1, 각: d.벽 === '구석' ? 0.75 : 0.45 };
        return;
      }
      if (o.종류 === '문') {
        const d = root.Shape3D.door(o.문짝, M, o.문짝설계, 장.안함), w = d.w, 천 = 2.4;
        G.add(d.group, B(-2.4, 0, -0.13, 2.33, 천, 0.13, wall), B(w + 0.07, 0, -0.13, 2.33, 천, 0.13, wall), B(-0.07, d.h, -0.13, w + 0.14, 천 - d.h, 0.13, wall),
          B(-2.4, 0, -2.6, 5.7, 천, 0.05, wall), B(-3, -0.05, -2.6, 7, 0.05, 7, floor), B(-2.4, 0, 0, 2.33, 0.07, 0.012, skirt), B(w + 0.07, 0, 0, 2.33, 0.07, 0.012, skirt));
        G.position.x = -w / 2;
        sc.add(G);
        크기 = { W: w + 0.2, D: 0.1, H: d.h, y0: 0, 쪽: 1, 각: 0.55 };
        return;
      }
      const 물건 = o.종류 === '장' ? root.Shape3D.cabinet(Object.assign(o, { 안함: 장.안함 }), M) : root.Shape3D.kitchen(o, M);
      G.add(물건.group);
      if (물건.모양) {
        // 싱크대 모양: 식탁·꺾인 쪽까지 재서 화면 가운데에 둔다. 벽은 뒤쪽과, 꺾인 쪽이 붙은 옆만
        const b = new T.Box3().setFromObject(물건.group), 뒤 = -물건.d, 벽 = 2.3, 뒤집 = !!o.모양.뒤집기;
        const [왼팔, 오른팔] = 뒤집 ? [물건.팔들[1], 물건.팔들[0]] : 물건.팔들;
        const x0 = b.min.x - (왼팔 ? 0 : 1.2), x1 = b.max.x + (오른팔 ? 0 : 1.2);
        G.add(B(x0 - 0.1, 0, 뒤 - 0.1, x1 - x0 + 0.2, 벽, 0.1, wall), B(x0 - 2, -0.05, 뒤 - 0.1, x1 - x0 + 4, 0.05, b.max.z - 뒤 + 3, floor));
        if (왼팔) G.add(B(b.min.x - 0.1, 0, 뒤, 0.1, 벽, 왼팔 - 뒤, wall));
        if (오른팔) G.add(B(b.max.x, 0, 뒤, 0.1, 벽, 오른팔 - 뒤, wall));
        G.position.x = -(b.min.x + b.max.x) / 2;
        sc.add(G);
        // 일자에 이어진 식탁은 뒷판이 왼쪽을 보므로 왼쪽에서, 나머지는 꺾인 쪽 앞면이 보이는 쪽에서 본다
        const 앞쪽 = 물건.팔들[0] || o.모양.식탁 !== '붙은' ? 1 : -1;
        크기 = { W: b.max.x - b.min.x, D: 물건.d, 앞: b.max.z, 벽가운데: (뒤집 ? -1 : 1) * 물건.w / 2 + G.position.x, H: 물건.h, y0: 물건.y0, 쪽: 뒤집 ? -앞쪽 : 앞쪽, 각: 물건.팔들[1] ? 0.3 : 0.55, 위: 1.5 };
        sun.position.set(크기.쪽 * 2.2, 3, 크기.앞 + 3.6);
        sun.target.position.set(0, 0.9, 크기.앞 / 2);
        return;
      }
      // 방은 '오른쪽이 보이는 장' 으로 짓고, 왼쪽만 보이면 방만 뒤집는다
      const 방 = new T.Group(), x0 = 양쪽 ? -5 : -0.1;
      방.add(B(x0, 0, -D - 0.1, W - x0 + (막힘 ? 0 : 양쪽 ? 5 : 1.6), H + 0.02, 0.1, wall), B(x0, -0.05, -D - 0.1, W + (양쪽 ? 10 : 3), 0.05, D + 3.2, floor));
      if (양쪽) 방.add(B(-5, 0, -D, 5, 0.07, 0.012, skirt));
      else 방.add(B(-0.1, 0, -D, 0.1, H + 0.02, D + 1.5, wall), B(0, 0, 0, 0.012, 0.07, 1.5, skirt));
      if (막힘) 방.add(B(W, 0, -D - 0.1, 0.1, H + 0.02, D + 0.1, wall));
      else 방.add(B(W, 0, -D, 양쪽 ? 5 : 1.6, 0.07, 0.012, skirt));
      if (쪽 < 0) { 방.scale.x = -1; 방.position.x = W; }
      G.add(방);
      G.position.x = -W / 2;
      sc.add(G);
      크기 = { W: W, D: D, H: 물건.h, y0: 물건.y0 || 0, 쪽: 쪽, 각: 0.86 };
    }

    // 이름: 비스듬히 | 앞 | 옆 | 왼쪽 | 오른쪽 | 가까이(문짝 모양이 보이게 앞면 가운데로 다가간다). 카메라가 볼 곳과 거리를 돌려준다
    function 시점(이름) {
      const b = 크기, a = cam.aspect, tan = Math.tan(cam.fov * Math.PI / 360);
      if (이름 === '가까이') {
        const t = new T.Vector3(b.벽가운데 || 0, Math.max(b.y0 + 0.35, Math.min(1.2, (b.y0 + b.H) / 2)), 0), r = 1.75;
        cam.position.set(t.x + Math.sin(0.4) * r * b.쪽, t.y + 0.25, Math.cos(0.4) * r);
        cam.lookAt(t);
        cam.updateMatrixWorld();
        return { t: t, 거리: r };
      }
      const 앞 = 이름 === '앞', 옆 = 이름 === '옆', 쪽 = 이름 === '왼쪽' ? -1 : 이름 === '오른쪽' ? 1 : b.쪽;
      const t = new T.Vector3(0, (b.y0 + b.H) / 2, 앞 ? b.앞 || 0 : ((b.앞 || 0) - b.D) / 2), q = 앞 ? 0 : 옆 ? Math.PI * 0.47 : b.각;
      const 놓기 = (r) => {
        cam.position.set(Math.sin(q) * r * 쪽, t.y + (앞 ? 0.1 : 0.32) + (b.위 || 0) * (앞 ? 0.5 : 1), t.z + Math.cos(q) * r);
        cam.lookAt(t);
        cam.updateMatrixWorld();
      };
      // 장의 여덟 모서리가 화면 안에 다 들어올 때까지 조금씩 물러난다
      const 들어옴 = () => [-1, 1].every((x) => [b.y0, b.H].every((y) => [b.앞 || 0, -b.D].every((z) => {
        const p = new T.Vector3(x * b.W / 2, y, z).project(cam);
        return Math.abs(p.x) < 0.96 && Math.abs(p.y) < 0.96 && p.z < 1;
      })));
      let 거리 = (b.H - b.y0 + 0.1) / 2 / tan * Math.max(1, 0.8 / a);
      for (놓기(거리); !들어옴() && 거리 < 24; ) 놓기(거리 += 0.1);
      return { t: t, 거리: 거리 };
    }
    function 맞추기(w, h, 배) {
      R.setPixelRatio(배);
      R.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    }
    return { cam: cam, 그리기: 그리기, 시점: 시점, 맞추기: 맞추기, 찍기: () => R.render(sc, cam), 끊김: () => R.getContext().isContextLost(), 주소: () => cv.toDataURL('image/jpeg', 0.88),
             끄기: () => { R.dispose(); R.forceContextLoss(); } };
  }

  function 보기(칸, 장) {
    return 준비().then(() => {
      const cv = document.createElement('canvas');
      cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';
      cv.setAttribute('aria-label', '손가락으로 돌려 보는 붙박이장 3D 그림');
      칸.replaceChildren(cv);
      const m = 무대(cv), ctl = new root.THREE.OrbitControls(m.cam, cv);
      ctl.enablePan = false;
      ctl.minDistance = 1;
      ctl.maxPolarAngle = Math.PI * 0.56;
      ctl.minPolarAngle = 0.5;
      let 지금 = '비스듬히', 줄섬 = false, 꺼짐 = false;
      const 칠 = () => {
        if (줄섬) return;
        줄섬 = true;
        requestAnimationFrame(() => { 줄섬 = false; if (!꺼짐) m.찍기(); });
      };
      const 보내기 = (이름) => {
        지금 = 이름;
        const v = m.시점(이름);
        ctl.maxDistance = v.거리 + 2.5;
        ctl.target.copy(v.t);
        ctl.update();
        칠();
      };
      ctl.addEventListener('change', 칠);
      ctl.addEventListener('start', () => { 지금 = ''; });   // 손으로 돌린 뒤에는 그 각도를 지킨다
      const 재기 = () => {
        const w = 칸.clientWidth, h = 칸.clientHeight;
        if (!w || !h) return;
        m.맞추기(w, h, Math.min(2, root.devicePixelRatio || 1));
        if (지금) 보내기(지금); else 칠();
      };
      m.그리기(장);
      보내기(지금);
      재기();
      const ro = new ResizeObserver(재기);
      ro.observe(칸);
      return {
        그리기: (새) => { m.그리기(새); if (지금) 보내기(지금); else 칠(); },
        시점: 보내기,
        끄기: () => { 꺼짐 = true; ro.disconnect(); ctl.dispose(); m.끄기(); },
      };
    });
  }

  // 견적서에 장이 여러 개여도 화면 하나로 차례로 찍는다 (폰은 3D 화면을 몇 개까지만 열 수 있다).
  // 화면을 새로 여는 데가 가장 오래 걸려서, 이어서 찍는 동안은 열어 두고 4초 쉬면 끈다
  let 차례 = Promise.resolve(), 찍는무대 = null, 끌때 = 0;
  function 무대끄기() { clearTimeout(끌때); if (찍는무대) 찍는무대.끄기(); 찍는무대 = null; }
  function 사진(장, 너비, 높이) {
    const 일 = 차례.then(준비).then(() => {
      clearTimeout(끌때);
      try {
        const m = 찍는무대 || (찍는무대 = 무대(document.createElement('canvas')));
        m.맞추기(너비, 높이, 2);
        m.그리기(장);
        m.시점('비스듬히');
        m.찍기();
        // 폰이 화면을 거둬 가면 까만 그림이 나온다 - 버리고 다음엔 새로 연다
        if (m.끊김()) throw new Error('3D 화면이 끊겼어요');
        끌때 = setTimeout(무대끄기, 4000);
        return m.주소();
      } catch (e) { 무대끄기(); throw e; }
    });
    차례 = 일.catch(() => {});
    return 일;
  }

  const css = `
.q3d-big{position:fixed;inset:0;z-index:2147483600;display:flex;flex-direction:column;background:#211e1b;color:#fff}
.q3d-bar,.q3d-at{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:8px 12px}
.q3d-at{padding-bottom:calc(12px + env(safe-area-inset-bottom))}
.q3d-big button{min-height:44px;padding:0 16px;border:0;border-radius:22px;background:#fff;color:#211e1b;font:inherit;font-size:15px;font-weight:700;cursor:pointer;white-space:nowrap}
.q3d-at button{flex:1}
.q3d-view{flex:1;min-width:0;min-height:0;line-height:3;text-align:center;color:#211e1b;background:#bdb6ab;overflow:hidden}
.q3d-bar small{display:block;font-weight:400;font-size:13px}
`;
  let 붙임 = false;
  function 크게(제목, 장) {
    if (!붙임) {
      붙임 = true;
      const st = document.createElement('style');
      st.textContent = css;
      document.head.appendChild(st);
    }
    const s = 장.옆면 || {}, 양쪽 = (s.왼 || '없음') !== '없음' && (s.오른 || '없음') !== '없음';
    const 창 = document.createElement('div');
    창.className = 'q3d-big';
    창.setAttribute('role', 'dialog');
    창.setAttribute('aria-label', 제목 + ' 3D 그림');
    창.innerHTML = '<div class="q3d-bar"><b><span></span><small>손가락으로 돌려 보세요</small></b><button type="button" class="x">닫기</button></div><div class="q3d-view">3D 그림을 불러오고 있어요…</div>' +
      '<div class="q3d-at">' + (양쪽 ? ['왼쪽', '앞', '오른쪽'] : 장.종류 === '문' || root.Shape3DItems && root.Shape3DItems.있나(장.종류) ? ['비스듬히', '앞'] : ['비스듬히', '앞', '옆']).map((v) => '<button type="button" data-at="' + v + '">' + v + (v === '비스듬히' ? '' : '에서') + '</button>').join('') + '</div>';
    창.querySelector('b span').textContent = 제목;
    document.body.appendChild(창);
    let 화면 = null, 닫힘 = false;
    const 닫기 = () => { 닫힘 = true; if (화면) 화면.끄기(); document.removeEventListener('keydown', 키); 창.remove(); };
    const 키 = (e) => { if (e.key === 'Escape') 닫기(); };
    document.addEventListener('keydown', 키);
    창.addEventListener('click', (e) => {
      if (e.target.closest('.x')) 닫기();
      else if (e.target.dataset.at && 화면) 화면.시점(e.target.dataset.at);
    });
    보기(창.querySelector('.q3d-view'), 장).then((v) => { if (닫힘) v.끄기(); else 화면 = v; })
      .catch(() => { if (!닫힘) 창.querySelector('.q3d-view').textContent = '이 기기에서는 3D 그림을 열 수 없어요.'; });
  }

  root.QuoteSide3D = { 보기: 보기, 사진: 사진, 크게: 크게 };
})(self);
