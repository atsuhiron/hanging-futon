/*
 * 布団干しシミュレータ — 画面の組み立てと入力
 *  ・ステージ: 布団をつかんで回す。押した点を布団の中心から見た向きが変わったぶんだけ θ が変わる
 *  ・右のパネル: 角度、布団の大きさ、竿の長さ・高さ、厚み
 *  ・下のグラフ: 角度ごとの日に当たる面積と必要なスペース。押すとその角度にする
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
    poleLength: [100, 400],
    poleHeight: [60, 250],
    gap: [1, 20],
    sunAlt: [10, 80],
  };
  const state = { a: 210, b: 100, theta: 0, poleLength: 250, poleHeight: 160, thick: false, gap: 8, sunAlt: 45 };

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
  const space = () => ({ length: state.poleLength, height: state.poleHeight });

  // ---------- URL の # に条件を入れる ----------
  function readHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    const num = (key, lim) => {
      const v = parseFloat(p.get(key));
      return Number.isFinite(v) ? clamp(v, lim[0], lim[1]) : null;
    };
    const pairs = [['a', 'a'], ['b', 'b'], ['t', 'theta'], ['L', 'poleLength'], ['H', 'poleHeight'], ['gap', 'gap'], ['sun', 'sunAlt']];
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
      const p = new URLSearchParams({ a: state.a, b: state.b, t: fix(state.theta, 1), L: state.poleLength, H: state.poleHeight });
      if (state.thick) {
        p.set('thick', '1');
        p.set('gap', state.gap);
        p.set('sun', state.sunAlt);
      }
      history.replaceState(null, '', '#' + p.toString());
    }, 250);
  }

  // ---------- 角度ごとの値(大きさ・竿・厚みが変わったときだけ計算し直す) ----------
  let cache = null;
  function curves() {
    const shift = shiftOf();
    const key = [state.a, state.b, shift, state.poleLength, state.poleHeight].join('|');
    if (cache && cache.key === key) return cache;
    const thin = M.sample(state.a, state.b, 0, 0.25);
    const lit = shift > 0 ? M.sample(state.a, state.b, shift, 0.25) : thin;
    const xs = thin.map((p) => p.deg);
    const fitsAt = (deg) => M.fits(state.a, state.b, deg * DEG, space());
    const ok = xs.map(fitsAt);
    // 収まらない角度の帯。境目は二分法で詰める
    const edge = (lo, hi) => {
      const okLo = fitsAt(lo);
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2;
        if (fitsAt(mid) === okLo) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    };
    const bands = [];
    let start = null;
    for (let i = 0; i < xs.length; i++) {
      if (!ok[i] && start == null) start = i === 0 ? 0 : edge(xs[i - 1], xs[i]);
      if (ok[i] && start != null) {
        bands.push([start, edge(xs[i - 1], xs[i])]);
        start = null;
      }
    }
    if (start != null) bands.push([start, 90]);
    const best = M.best(state.a, state.b, { shift, near: state.theta });
    const bestFit = bands.length ? M.best(state.a, state.b, { shift, space: space(), near: state.theta }) : best;
    cache = { key, shift, xs, thin, lit, ok, bands, best, bestFit };
    return cache;
  }

  // 竿に収まる範囲での最大のうち、制限のないときの最大と違うもの(制限のせいで下がった山)
  function fitOnlyPeaks(cv) {
    if (!cv.bestFit) return [];
    return cv.bestFit.all.filter((p) => !cv.best.all.some((q) => Math.abs(q.deg - p.deg) < 0.05));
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
      if (!cv.ok[i]) rows.push({ value: '⚠', label: '竿に収まらない' });
      return rows;
    },
  });
  const spaceChart = new AngleChart($('chartSpace'), tip, {
    yFormat: (v) => v + ' cm',
    onPick: (deg) => userTheta(deg),
    tipRows: (i) => {
      const cv = curves();
      const p = cv.thin[i];
      const rows = [
        { key: 's2', value: cm(p.width), label: '幅' + (p.width > state.poleLength ? '(竿より長い)' : '') },
        { key: 's3', value: cm(p.depth), label: '深さ' + (p.depth > state.poleHeight ? '(地面につく)' : '') },
      ];
      return rows;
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
    updateTableNow();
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
    $('hudW').parentElement.classList.toggle('over', res.width > state.poleLength + 1e-9);
    $('hudH').parentElement.classList.toggle('over', res.depth > state.poleHeight + 1e-9);

    const msgs = [];
    if (res.width > state.poleLength + 1e-9) msgs.push('竿の長さが ' + Math.ceil(res.width - state.poleLength) + ' cm 足りません(幅 ' + cm(res.width) + ')');
    if (res.depth > state.poleHeight + 1e-9) msgs.push('布団が地面につきます(竿をあと ' + Math.ceil(res.depth - state.poleHeight) + ' cm 高く)');
    const warn = $('warn');
    warn.textContent = '';
    for (const m of msgs) {
      const p = document.createElement('p');
      p.textContent = m;
      warn.appendChild(p);
    }
    warn.hidden = !msgs.length;

    canvas.setAttribute('aria-valuenow', fix(state.theta, 1));
    canvas.setAttribute('aria-valuetext', deg1(state.theta) + '、日に当たる面積 ' + m2(res.sun) + ' 平方メートル(いつもの干し方の ' + pct(res.ratio) + ')' + (msgs.length ? '。' + msgs.join('。') : ''));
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
    for (const p of fitOnlyPeaks(cv)) peaks.push({ x: p.deg, y: p.ratio * 100, label: '収まる最大 ' + pct(p.ratio) });
    ratioChart.theta = state.theta;
    ratioChart.setData({
      xs: cv.xs,
      series,
      y: { min: yMin, max: yMax, step: yMax - yMin > 80 ? 20 : 10 },
      bands: cv.bands,
      refs,
      hlines: [],
      peaks,
      now: [{ y: res.ratio * 100, color: th.s1 }],
    });
    ratioChart.draw();

    // 必要なスペース
    const diag = Math.hypot(state.a, state.b);
    const top = Math.max(diag, state.poleLength, state.poleHeight) * 1.1;
    const step = top > 400 ? 100 : 50;
    spaceChart.theta = state.theta;
    spaceChart.setData({
      xs: cv.xs,
      series: [
        { color: th.s2, width: 2, ys: cv.thin.map((p) => p.width), label: '幅' },
        { color: th.s3, width: 2, ys: cv.thin.map((p) => p.depth), label: '深さ' },
      ],
      y: { min: 0, max: Math.ceil(top / step) * step, step },
      bands: cv.bands,
      refs: [],
      hlines: [
        { y: state.poleLength, color: th.s2, label: '竿の長さ ' + state.poleLength + ' cm' },
        { y: state.poleHeight, color: th.s3, label: '竿の高さ ' + state.poleHeight + ' cm', below: true },
      ],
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

  // ---------- 表(5° ごと) ----------
  let tableKey = '';
  function updateTable() {
    const cv = curves();
    if (tableKey === cv.key) return;
    tableKey = cv.key;
    const body = $('valuesBody');
    body.textContent = '';
    for (let deg = 0; deg <= 90; deg += 5) {
      const th = deg * DEG;
      const sun = M.litArea(state.a, state.b, th, cv.shift);
      const sp = M.spread(state.a, state.b, th);
      const ok = M.fits(state.a, state.b, th, space());
      const tr = document.createElement('tr');
      tr.dataset.deg = deg;
      const cells = [deg + '°', m2(sun) + ' m²', pct(sun / ((state.a * state.b) / 2)), cm(sp.width), cm(sp.depth), ok ? '収まる' : '⚠ 収まらない'];
      cells.forEach((text, i) => {
        const td = document.createElement('td');
        td.textContent = text;
        if (i === 5 && !ok) td.className = 'no';
        tr.appendChild(td);
      });
      body.appendChild(tr);
    }
  }
  function updateTableNow() {
    updateTable();
    const near = Math.round(state.theta / 5) * 5;
    for (const tr of $('valuesBody').children) tr.classList.toggle('now', +tr.dataset.deg === near);
  }

  // ---------- この布団では ----------
  function updateFacts() {
    const cv = curves();
    const { a, b } = state;
    const area = a * b;
    const diag = Math.hypot(a, b);
    const alpha = M.alphaOf(a, b) / DEG;
    const gain = M.gainPerDegree(a, b);
    const facts = $('facts');
    facts.textContent = '';
    const add = (dt, dd, note, over) => {
      const div = document.createElement('div');
      const t = document.createElement('dt');
      t.textContent = dt;
      const d = document.createElement('dd');
      d.textContent = dd;
      if (note) {
        const s = document.createElement('small');
        s.textContent = note;
        d.appendChild(s);
      }
      if (over) d.className = 'over';
      div.append(t, d);
      facts.appendChild(div);
    };
    const thickNote = cv.shift > 0 ? '(厚みあり)' : '';
    add('布団の面積', m2(area) + ' m²', '(短辺 ÷ 長辺 = ' + fix(b / a, 2) + ')');
    add(
      'いちばん日に当たる角度' + thickNote,
      cv.best.all.map((p) => deg1(p.deg)).join(' または ') + ' で ' + pct(cv.best.ratio),
      '(' + m2(cv.best.sun) + ' m²)',
    );
    if (cv.bands.length) {
      const fit = fitOnlyPeaks(cv);
      if (!cv.bestFit) add('竿に収まる範囲では', '⚠ どの角度でも収まりません', '', true);
      else if (fit.length) {
        add('竿に収まる範囲では', fit.map((p) => deg1(p.deg)).join(' または ') + ' で ' + pct(fit[0].ratio), '(' + m2(fit[0].sun) + ' m²)');
      }
    }
    add('α(対角の 2 つの角が真下で重なる)', deg1(alpha), '。深さがいちばん深い ' + cm(diag / 2));
    add('幅がいちばん広くなる角度', deg1(90 - alpha), '(対角線で折る)。幅 ' + cm(diag));
    add('少しずらすと(厚みなし)', '1° ごとに +' + Math.round(gain) + ' cm²', '(+' + fix((gain / (area / 2)) * 100, 1) + '%)');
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
  // 人が操作したとき(自動回転・アニメーションは止める)
  function userTheta(v) {
    stopPlay();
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
    stopPlay();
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

  // 自動で回す: 0° → 90° → 0° を 12 秒で 1 往復
  let play = null;
  const playBtn = $('playBtn');
  function startPlay() {
    stopTween();
    hideHint();
    const phase0 = Math.acos(clamp(1 - state.theta / 45, -1, 1));
    play = { t0: performance.now(), phase0, raf: 0 };
    const tick = (now) => {
      if (!play) return;
      const ph = play.phase0 + ((now - play.t0) / 1000) * (Math.PI / 6);
      setTheta(45 - 45 * Math.cos(ph));
      play.raf = requestAnimationFrame(tick);
    };
    play.raf = requestAnimationFrame(tick);
    playBtn.setAttribute('aria-pressed', 'true');
    playBtn.textContent = '止める(Space)';
  }
  function stopPlay() {
    if (!play) return;
    cancelAnimationFrame(play.raf);
    play = null;
    playBtn.setAttribute('aria-pressed', 'false');
    playBtn.textContent = '自動で回す(Space)';
  }
  playBtn.addEventListener('click', () => (play ? stopPlay() : startPlay()));

  thetaInput.addEventListener('input', () => userTheta(parseFloat(thetaInput.value)));
  for (const btn of document.querySelectorAll('.quick .btn')) {
    btn.addEventListener('click', () => {
      const v = btn.dataset.angle;
      if (v === 'alpha') return animateTo(M.alphaOf(state.a, state.b) / DEG);
      if (v === 'best') {
        const shift = shiftOf();
        const best = M.best(state.a, state.b, { shift, space: space(), near: state.theta }) || M.best(state.a, state.b, { shift, near: state.theta });
        return animateTo(best.deg);
      }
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
    stopPlay();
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
    else if (e.key === ' ') {
      e.preventDefault();
      if (play) stopPlay();
      else startPlay();
      return;
    } else return;
    e.preventDefault();
    userTheta(v);
  });

  // ---------- 入力: 条件 ----------
  const presetSel = $('preset');
  presetSel.innerHTML =
    M.FUTONS.map((f) => `<option value="${f.id}">${f.name}(${f.b}×${f.a} cm)</option>`).join('') + '<option value="custom">自由に決める</option>';
  const sizeA = $('sizeA');
  const sizeB = $('sizeB');
  const poleL = $('poleL');
  const poleH = $('poleH');
  const thick = $('thick');
  const gap = $('gap');
  const sunAlt = $('sunAlt');

  function syncForm() {
    const match = M.FUTONS.find((f) => f.a === state.a && f.b === state.b);
    presetSel.value = match ? match.id : 'custom';
    sizeA.value = state.a;
    sizeB.value = state.b;
    $('sizeAOut').textContent = state.a + ' cm';
    $('sizeBOut').textContent = state.b + ' cm';
    poleL.value = state.poleLength;
    poleH.value = state.poleHeight;
    $('poleLOut').textContent = state.poleLength + ' cm';
    $('poleHOut').textContent = state.poleHeight + ' cm';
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

  // 条件が変わったとき: 表示をそろえ、事実・目盛り・図・表を作り直す
  function conditionsChanged() {
    syncForm();
    updateFacts();
    updateAngleScale();
    updateSideView();
    tableKey = '';
    requestDraw();
    scheduleHash();
  }

  presetSel.addEventListener('change', () => {
    const f = M.FUTONS.find((p) => p.id === presetSel.value);
    if (f) {
      state.a = f.a;
      state.b = f.b;
    }
    conditionsChanged();
  });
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
  poleL.addEventListener('input', () => {
    state.poleLength = +poleL.value;
    conditionsChanged();
  });
  poleH.addEventListener('input', () => {
    state.poleHeight = +poleH.value;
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
