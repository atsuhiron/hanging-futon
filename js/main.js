/*
 * 布団干しシミュレータ — 画面の組み立てと入力
 *  ・ステージ: 布団をつかんで回す。押した点を布団の中心から見た向きが変わったぶんだけ θ が変わる
 *  ・右のパネル: 角度、布団の大きさ、厚み
 *  ・下のグラフ: 角度ごとの日に当たる面積と必要なスペース。押すとその角度にする
 * 竿と支柱は、どの大きさの布団でも収まる長さ・高さに固定している(render.js)。
 * 今の条件は URL の # 以降に入れる(共有したり再読み込みしたりしても同じ状態から始まる)。
 */
(function () {
  'use strict';
  const M = window.FutonModel;
  const $ = (id) => document.getElementById(id);
  const DEG = M.DEG;
  const clamp = M.clamp;

  const LIMITS = {
    a: [100, 260],
    b: [50, 260],
    theta: [0, 90],
    gap: [1, 20],
    sunAlt: [10, 80],
  };
  const state = { a: 210, b: 100, theta: 0, thick: false, gap: 8, sunAlt: 45 };

  // ---------- 数の表示 ----------
  // 1.575 → "1.58" のように、2 進数の誤差で切り捨てられないように丸める
  const fix = (x, n) => {
    const p = 10 ** n;
    return (Math.round(x * p + (x >= 0 ? 1e-7 : -1e-7)) / p).toFixed(n);
  };
  const m2 = (cm2) => fix(cm2 / 1e4, 2);
  const pct = (r) => fix(r * 100, 1) + '%';
  const deg1 = (d) => fix(d, 1) + '°';
  const cm = (x) => Math.round(x) + ' cm';

  const shiftOf = () => (state.thick ? M.shadowShift(state.gap, state.sunAlt * DEG) : 0);

  // ---------- URL の # に条件を入れる ----------
  function readHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    const num = (key, lim) => {
      const v = parseFloat(p.get(key));
      return Number.isFinite(v) ? clamp(v, lim[0], lim[1]) : null;
    };
    const pairs = [['a', 'a'], ['b', 'b'], ['t', 'theta'], ['gap', 'gap'], ['sun', 'sunAlt']];
    for (const [key, name] of pairs) {
      const v = num(key, LIMITS[name]);
      if (v != null) state[name] = v;
    }
    if (p.get('thick') === '1') state.thick = true;
    if (state.b > state.a) [state.a, state.b] = [state.b, state.a];
  }
  let hashTimer = 0;
  function scheduleHash() {
    clearTimeout(hashTimer);
    hashTimer = setTimeout(() => {
      const p = new URLSearchParams({ a: state.a, b: state.b, t: fix(state.theta, 1) });
      if (state.thick) {
        p.set('thick', '1');
        p.set('gap', state.gap);
        p.set('sun', state.sunAlt);
      }
      history.replaceState(null, '', '#' + p.toString());
    }, 250);
  }

  // ---------- 角度ごとの値(大きさ・厚みが変わったときだけ計算し直す) ----------
  let cache = null;
  function curves() {
    const shift = shiftOf();
    const key = [state.a, state.b, shift].join('|');
    if (cache && cache.key === key) return cache;
    const thin = M.sample(state.a, state.b, 0, 0.25);
    const lit = shift > 0 ? M.sample(state.a, state.b, shift, 0.25) : thin;
    const xs = thin.map((p) => p.deg);
    const best = M.best(state.a, state.b, { shift, near: state.theta });
    cache = { key, shift, xs, thin, lit, best };
    return cache;
  }

  // ---------- 部品 ----------
  const canvas = $('scene');
  const stage = new window.FutonStage(canvas);
  const tip = $('chartTip');
  const { AngleChart } = window.FutonCharts;

  const ratioChart = new AngleChart($('chartRatio'), tip, {
    yFormat: (v) => v + '%',
    onPick: (deg) => userTheta(deg),
    tipRows: (i) => {
      const cv = curves();
      const rows = [{ key: 's1', value: pct(cv.lit[i].ratio), label: m2(cv.lit[i].sun) + ' m²' + (cv.shift > 0 ? '(厚みあり)' : '') }];
      if (cv.shift > 0) rows.push({ key: 'ref', value: pct(cv.thin[i].ratio), label: '厚みなし' });
      return rows;
    },
  });
  const spaceChart = new AngleChart($('chartSpace'), tip, {
    yFormat: (v) => v + ' cm',
    onPick: (deg) => userTheta(deg),
    tipRows: (i) => {
      const p = curves().thin[i];
      return [
        { key: 's2', value: cm(p.width), label: '幅' },
        { key: 's3', value: cm(p.depth), label: '深さ' },
      ];
    },
  });
  spaceChart.pad.l = 56;

  // ---------- 描画 ----------
  let raf = 0;
  function requestDraw() {
    if (!raf) raf = requestAnimationFrame(drawNow);
  }
  function drawNow() {
    raf = 0;
    const cv = curves();
    const res = M.evaluate(state.a, state.b, state.theta * DEG, cv.shift);
    res.shift = cv.shift;
    stage.layout(state);
    stage.draw(state, res);
    updateHud(res);
    updateCharts(cv, res);
  }

  function updateHud(res) {
    const area = res.area;
    $('hudSun').textContent = m2(res.sun);
    $('hudRatio').textContent = pct(res.ratio);
    const gain = res.sun - area / 2;
    $('hudGain').textContent = gain >= 50 ? '(+' + m2(gain) + ' m²)' : '';
    $('hudFront').textContent = m2(area / 2);
    $('hudBack').textContent = m2(area / 2 - res.shade);
    $('hudShade').textContent = m2(res.shade);
    const segs = [
      [$('segFront'), area / 2],
      [$('segBack'), area / 2 - res.shade],
      [$('segShade'), res.shade],
    ];
    for (const [el, v] of segs) {
      el.style.display = v > area * 1e-4 ? '' : 'none';
      el.style.flex = v / area + ' 1 0';
    }
    $('hudTheta').textContent = fix(state.theta, 1);
    $('hudW').textContent = Math.round(res.width);
    $('hudH').textContent = Math.round(res.depth);

    canvas.setAttribute('aria-valuenow', fix(state.theta, 1));
    canvas.setAttribute('aria-valuetext', deg1(state.theta) + '、日に当たる面積 ' + m2(res.sun) + ' 平方メートル(いつもの干し方の ' + pct(res.ratio) + ')');
  }

  function updateCharts(cv, res) {
    const th = theme();
    const alpha = M.alphaOf(state.a, state.b) / DEG;
    const refs = alpha < 44.95 ? [{ x: alpha, label: 'α' }, { x: 90 - alpha, label: '90°−α' }] : [{ x: 45, label: 'α' }];

    // 日に当たる面積の比
    const ys = cv.lit.map((p) => p.ratio * 100);
    const thinYs = cv.thin.map((p) => p.ratio * 100);
    const series = [];
    if (cv.shift > 0) series.push({ color: th.muted, width: 1.5, dash: [5, 4], ys: thinYs });
    series.push({ color: th.s1, width: 2, ys });
    const hi = Math.max(...ys, ...thinYs);
    const yMax = Math.ceil((hi + 9) / 10) * 10;
    const yMin = Math.floor((Math.min(100, ...ys) - 4) / 10) * 10;
    const peaks = cv.best.all.map((p) => ({ x: p.deg, y: p.ratio * 100, label: '最大 ' + pct(p.ratio) }));
    ratioChart.theta = state.theta;
    ratioChart.setData({
      xs: cv.xs,
      series,
      y: { min: yMin, max: yMax, step: yMax - yMin > 80 ? 20 : 10 },
      refs,
      peaks,
      now: [{ y: res.ratio * 100, color: th.s1 }],
    });
    ratioChart.draw();

    // 必要なスペース(幅は対角線の長さまで広がる)
    const top = Math.hypot(state.a, state.b) * 1.1;
    const step = 50;
    spaceChart.theta = state.theta;
    spaceChart.setData({
      xs: cv.xs,
      series: [
        { color: th.s2, width: 2, ys: cv.thin.map((p) => p.width), label: '幅' },
        { color: th.s3, width: 2, ys: cv.thin.map((p) => p.depth), label: '深さ' },
      ],
      y: { min: 0, max: Math.ceil(top / step) * step, step },
      refs: [],
      peaks: [],
      now: [
        { y: res.width, color: th.s2 },
        { y: res.depth, color: th.s3 },
      ],
    });
    spaceChart.draw();
  }

  let themeCache = null;
  function theme() {
    if (themeCache) return themeCache;
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue('--' + n).trim();
    themeCache = { s1: v('series-1'), s2: v('series-2'), s3: v('series-3'), muted: v('text-muted') };
    return themeCache;
  }

  // ---------- この布団では ----------
  // 2 列の表。項目のまとまり(角度と、そのときの値)ごとに tbody を分け、まとまりの間にだけ線を引く
  function updateFacts() {
    const cv = curves();
    const { a, b } = state;
    const area = a * b;
    const diag = Math.hypot(a, b);
    const alpha = M.alphaOf(a, b) / DEG;
    const gain = M.gainPerDegree(a, b);
    const facts = $('facts');
    facts.textContent = '';
    const group = (...rows) => {
      const body = document.createElement('tbody');
      rows.forEach(([label, value, note], i) => {
        const tr = document.createElement('tr');
        if (i) tr.className = 'sub';
        const th = document.createElement('th');
        th.scope = 'row';
        th.textContent = label;
        if (note) {
          const s = document.createElement('small');
          s.textContent = note;
          th.appendChild(s);
        }
        const td = document.createElement('td');
        td.textContent = value;
        tr.append(th, td);
        body.appendChild(tr);
      });
      facts.appendChild(body);
    };
    group(['布団の面積', m2(area) + ' m²'], ['短辺 ÷ 長辺', fix(b / a, 2)]);
    group(
      ['いちばん日に当たる角度', cv.best.all.map((p) => deg1(p.deg)).join('・'), cv.shift > 0 ? '厚みあり' : ''],
      ['そのときの面積', m2(cv.best.sun) + ' m²'],
      ['いつもの干し方との比', pct(cv.best.ratio)],
    );
    group(['α', deg1(alpha), '対角の 2 つの角が真下で重なる'], ['そのときの深さ(いちばん深い)', cm(diag / 2)]);
    group(['90° − α', deg1(90 - alpha), '対角線で折る'], ['そのときの幅(いちばん広い)', cm(diag)]);
    group(['ずらし始めの増え方(1° あたり)', '+' + Math.round(gain) + ' cm²(+' + fix((gain / (area / 2)) * 100, 1) + '%)', '厚みなし']);
  }

  // ---------- 角度の目盛り(スライダーの下) ----------
  const thumbPos = (p) => `calc(8px + (100% - 16px) * ${p})`;
  function updateAngleScale() {
    const alpha = M.alphaOf(state.a, state.b) / DEG;
    const el = $('angleScale');
    let html = '';
    for (const v of [0, 15, 30, 45, 60, 75, 90]) {
      html += `<span class="tick" style="left:${thumbPos(v / 90)}"></span>`;
      if (v % 45 === 0) html += `<span class="tick-label" style="left:${thumbPos(v / 90)}">${v}°</span>`;
    }
    const sp = alpha < 44.95 ? [[alpha, 'α'], [90 - alpha, '90°−α']] : [[45, 'α']];
    // 2 つのラベルが近すぎるとき(正方形に近い布団)は 90°−α の文字を省く
    const width = el.getBoundingClientRect().width || 280;
    const close = sp.length === 2 && ((90 - 2 * alpha) / 90) * (width - 16) < 46;
    sp.forEach(([v, label], i) => {
      html += `<span class="tick sp" style="left:${thumbPos(v / 90)}"></span>`;
      if (!(close && i === 1)) html += `<span class="tick-label sp" style="left:${thumbPos(v / 90)}">${label}</span>`;
    });
    el.innerHTML = html;
  }

  // ---------- 横から見た図(厚み) ----------
  function updateSideView() {
    const alt = state.sunAlt * DEG;
    const gx = 150; // 手前の布の下端
    const gy = 84;
    const backX = 165.5; // 奥の布の、太陽側の面
    const bottom = 124;
    const hitY = gy + (backX - gx) * Math.tan(alt);
    const R = Math.min(118, (gx - 24) / Math.cos(alt), (gy - 14) / Math.sin(alt));
    const sx = gx - R * Math.cos(alt);
    const sy = gy - R * Math.sin(alt);
    $('svSun').setAttribute('transform', `translate(${fix(sx, 1)} ${fix(sy, 1)})`);
    const lab = $('svSunLabel');
    lab.setAttribute('x', fix(sx - 14, 1));
    lab.setAttribute('y', fix(sy + 4, 1));
    const ray = $('svRay');
    const endY = Math.min(hitY, bottom);
    const endX = gx + (endY - gy) / Math.tan(alt);
    ray.setAttribute('x1', fix(sx, 1));
    ray.setAttribute('y1', fix(sy, 1));
    ray.setAttribute('x2', fix(endX, 1));
    ray.setAttribute('y2', fix(endY, 1));
    $('svShade').setAttribute('y2', fix(endY, 1));
    const litEl = $('svLit');
    litEl.setAttribute('y1', fix(endY, 1));
    litEl.style.display = hitY < bottom ? '' : 'none';
    $('svBracket').setAttribute('d', `M178 ${gy} H184 V${fix(endY, 1)} H178`);
    const sl = $('svShiftLabel');
    sl.setAttribute('y', fix((gy + endY) / 2 + 4, 1));
    const shift = M.shadowShift(state.gap, alt);
    $('shiftNote').textContent =
      '影のずれ ≈ すき間 ' + fix(state.gap, 1) + ' cm × tan ' + state.sunAlt + '° = ' + fix(shift, 1) + ' cm' + (state.thick ? '' : '(「厚みを考える」で計算に入れる)');
  }

  // ---------- 入力: 角度 ----------
  const thetaInput = $('theta');
  function setTheta(v) {
    state.theta = clamp(v, 0, 90);
    thetaInput.value = fix(state.theta, 1);
    $('thetaOut').textContent = deg1(state.theta);
    requestDraw();
    scheduleHash();
  }
  // 人が操作したとき(動いている途中のアニメーションは止める)
  function userTheta(v) {
    stopTween();
    hideHint();
    setTheta(v);
  }

  let tween = 0;
  function stopTween() {
    if (tween) cancelAnimationFrame(tween);
    tween = 0;
  }
  function animateTo(target) {
    stopTween();
    hideHint();
    const from = state.theta;
    const dist = Math.abs(target - from);
    if (dist < 0.01) return setTheta(target);
    const dur = 250 + 450 * Math.min(1, dist / 45);
    const t0 = performance.now();
    const step = (now) => {
      const u = Math.min(1, (now - t0) / dur);
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      setTheta(from + (target - from) * e);
      tween = u < 1 ? requestAnimationFrame(step) : 0;
    };
    tween = requestAnimationFrame(step);
  }

  thetaInput.addEventListener('input', () => userTheta(parseFloat(thetaInput.value)));
  for (const btn of document.querySelectorAll('.quick .btn')) {
    btn.addEventListener('click', () => {
      const v = btn.dataset.angle;
      if (v === 'alpha') return animateTo(M.alphaOf(state.a, state.b) / DEG);
      if (v === 'best') return animateTo(M.best(state.a, state.b, { shift: shiftOf(), near: state.theta }).deg);
      animateTo(parseFloat(v));
    });
  }

  // ---------- 入力: ステージ(布団をつかんで回す) ----------
  const hint = $('hint');
  function hideHint() {
    hint.classList.add('gone');
  }
  let drag = null;
  const angleAt = (e) => {
    const r = canvas.getBoundingClientRect();
    const [X, Y] = stage.toWorld(e.clientX - r.left, e.clientY - r.top);
    return { ang: Math.atan2(X, Y) / DEG, dist: Math.hypot(X, Y) * stage.view.k };
  };
  canvas.addEventListener('pointerdown', (e) => {
    stopTween();
    hideHint();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
    drag = { id: e.pointerId, last: angleAt(e).ang };
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { ang, dist } = angleAt(e);
    // 布団の中心のすぐ近くでは向きが定まらないので、そこでは回さない
    if (dist < 14) {
      drag.last = ang;
      return;
    }
    let d = ang - drag.last;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    drag.last = ang;
    setTheta(state.theta + d);
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    canvas.classList.remove('dragging');
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('keydown', (e) => {
    const big = e.shiftKey ? 5 : 0.5;
    let v = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') v = state.theta + big;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') v = state.theta - big;
    else if (e.key === 'PageUp') v = state.theta + 5;
    else if (e.key === 'PageDown') v = state.theta - 5;
    else if (e.key === 'Home') v = 0;
    else if (e.key === 'End') v = 90;
    else return;
    e.preventDefault();
    userTheta(v);
  });

  // ---------- 入力: 条件 ----------
  const sizeA = $('sizeA');
  const sizeB = $('sizeB');
  const thick = $('thick');
  const gap = $('gap');
  const sunAlt = $('sunAlt');

  function syncForm() {
    sizeA.value = state.a;
    sizeB.value = state.b;
    $('sizeAOut').textContent = state.a + ' cm';
    $('sizeBOut').textContent = state.b + ' cm';
    thick.checked = state.thick;
    gap.value = state.gap;
    sunAlt.value = state.sunAlt;
    gap.disabled = !state.thick;
    sunAlt.disabled = !state.thick;
    $('gapOut').textContent = fix(state.gap, 1) + ' cm';
    $('sunAltOut').textContent = state.sunAlt + '°';
    $('ratioLegend').hidden = !state.thick;
    thetaInput.value = fix(state.theta, 1);
    $('thetaOut').textContent = deg1(state.theta);
  }

  // 条件が変わったとき: 表示をそろえ、事実・目盛り・図を作り直す
  function conditionsChanged() {
    syncForm();
    updateFacts();
    updateAngleScale();
    updateSideView();
    requestDraw();
    scheduleHash();
  }

  // 短辺は長辺を超えない(超えるときは、もう一方を押して動かす)
  sizeA.addEventListener('input', () => {
    state.a = +sizeA.value;
    if (state.b > state.a) state.b = Math.max(LIMITS.b[0], state.a);
    conditionsChanged();
  });
  sizeB.addEventListener('input', () => {
    state.b = +sizeB.value;
    if (state.b > state.a) state.a = Math.min(LIMITS.a[1], state.b);
    if (state.b > state.a) state.b = state.a;
    conditionsChanged();
  });
  thick.addEventListener('change', () => {
    state.thick = thick.checked;
    conditionsChanged();
  });
  gap.addEventListener('input', () => {
    state.gap = +gap.value;
    conditionsChanged();
  });
  sunAlt.addEventListener('input', () => {
    state.sunAlt = +sunAlt.value;
    conditionsChanged();
  });
  $('settings').addEventListener('submit', (e) => e.preventDefault());

  // ---------- 使い方 ----------
  const help = $('helpPanel');
  $('helpBtn').addEventListener('click', () => help.showModal());
  $('helpClose').addEventListener('click', () => help.close());
  help.addEventListener('click', (e) => {
    if (e.target === help) help.close();
  });

  // ---------- 大きさ・配色の変化 ----------
  function resize() {
    stage.resize();
    const sr = $('stage').getBoundingClientRect();
    const bottoms = [$('hudLeft'), $('hudRight')].map((el) => el.getBoundingClientRect().bottom - sr.top);
    stage.reserveTop = Math.max(...bottoms);
    ratioChart.resize();
    spaceChart.resize();
    updateAngleScale();
    requestDraw();
  }
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => resize());
    ro.observe($('stage'));
    ro.observe($('chartRatio'));
    ro.observe($('chartSpace'));
    ro.observe($('angleScale'));
  } else {
    window.addEventListener('resize', resize);
  }
  const dark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  if (dark && dark.addEventListener) {
    dark.addEventListener('change', () => {
      themeCache = null;
      stage.readTheme();
      ratioChart.readTheme();
      spaceChart.readTheme();
      requestDraw();
    });
  }

  // ---------- 開始 ----------
  readHash();
  syncForm();
  updateFacts();
  updateSideView();
  resize();
  if (location.hash.length > 1) hideHint();
})();
