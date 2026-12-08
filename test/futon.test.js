'use strict';
// 日当たりモデルの単体テスト:  node --test
// 値は futon_angle.md の表と式から取っている
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/futon.js');

const D = M.DEG;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} と ${b} の差が ${tol} を超えた`);
const pct1 = (r) => Math.round(r * 1000 + 1e-7) / 10; // 比を % で小数 1 桁に丸める

test('まとめの式の H(θ) は、多角形を直接切って求めた重なりと一致する(付記)', () => {
  for (const r of [1, 0.95, 0.9, 0.815, 0.756, 0.7, 0.48, 0.3, 0.1]) {
    const a = 1;
    const b = r;
    for (let i = 0; i <= 900; i++) {
      const th = i * 0.1 * D;
      const poly = M.polygonArea(M.hanging(a, b, th).overlap);
      near(M.overlapArea(a, b, th), poly, 1e-12, `r = ${r}, θ = ${i / 10}°`);
    }
  }
});

test('日に当たる面積の比 s(θ) は §3.2 の表どおり', () => {
  const degs = [0, 5, 10, 15, 20, 22.5, 25, 30, 35, 40, 45];
  const table = {
    '100x210': [100.0, 109.9, 117.8, 124.4, 130.7, 134.0, 137.9, 145.0, 149.3, 151.6, 152.4],
    '150x210': [100.0, 107.8, 113.4, 117.2, 119.7, 120.5, 121.1, 122.1, 124.0, 127.5, 128.6],
    '190x210': [100.0, 107.4, 112.4, 115.6, 117.2, 117.5, 117.3, 116.0, 113.4, 109.8, 109.5],
    '210x210': [100.0, 107.3, 112.3, 115.5, 117.0, 117.2, 117.0, 115.5, 112.3, 107.3, 100.0],
  };
  for (const [size, row] of Object.entries(table)) {
    const [b, a] = size.split('x').map(Number);
    degs.forEach((deg, i) => assert.equal(pct1(M.ratio(a, b, deg * D)), row[i], `${size} の ${deg}°`));
  }
});

test('45° を軸に左右対称で、0° と 90° はどちらも ab/2(§2.3)', () => {
  for (const [a, b] of [[210, 100], [210, 170], [210, 210], [300, 40]]) {
    near(M.sunArea(a, b, 0), (a * b) / 2, 1e-9, '0°');
    near(M.sunArea(a, b, 90 * D), (a * b) / 2, 1e-9, '90°');
    for (let deg = 0; deg <= 45; deg += 0.5) {
      near(M.sunArea(a, b, deg * D), M.sunArea(a, b, (90 - deg) * D), 1e-9 * a * b, `${a}×${b} の ${deg}°`);
    }
  }
});

test('代表的な角度の値: s(α) = (3 − r²)/2、s(45°) = 2 − r、正方形の山は 4 − 2√2(§2.4・§3.3)', () => {
  for (const r of [0.3, 0.48, 0.7, 0.9]) {
    const alpha = Math.atan(r);
    near(M.ratio(1, r, alpha), (3 - r * r) / 2, 1e-12, `r = ${r} の α`);
    near(M.ratio(1, r, 90 * D - alpha), (3 - r * r) / 2, 1e-12, `r = ${r} の 90° − α`);
    near(M.ratio(1, r, 45 * D), 2 - r, 1e-12, `r = ${r} の 45°`);
  }
  near(M.ratio(210, 210, 22.5 * D), 4 - 2 * Math.SQRT2, 1e-12, '正方形の 22.5°');
  near(M.ratio(210, 210, 45 * D), 1, 1e-12, '正方形の 45° は 2 枚がぴったり重なる');
});

test('少しずらしたときの増え方は 1° あたり (a² + b²)π/720(§3.1)', () => {
  const a = 210;
  const b = 100;
  near(M.gainPerDegree(a, b), 236.06, 0.01, '100×210 の 1° あたり');
  const slope = (M.sunArea(a, b, 0.001 * D) - M.sunArea(a, b, 0)) / 0.001;
  near(slope, M.gainPerDegree(a, b), 0.01, '数値微分');
});

test('最大になる角度と値は §3.4 の表どおり', () => {
  const rows = [
    // [長辺, 短辺, 最大の角度(小さい方), 最大の比 %, 最大の面積 m²]
    [210, 100, 45.0, 152.4, 1.6],
    [210, 140, 45.0, 133.3, 1.96],
    [210, 150, 45.0, 128.6, 2.03],
    [210, 170, 45.0, 119.0, 2.13],
    [210, 190, 22.9, 117.5, 2.34],
    [210, 210, 22.5, 117.2, 2.58],
  ];
  for (const [a, b, deg, ratio, m2] of rows) {
    const best = M.best(a, b);
    assert.equal(Math.round(best.all[0].deg * 10) / 10, deg, `${b}×${a} の角度`);
    assert.equal(pct1(best.ratio), ratio, `${b}×${a} の比`);
    assert.equal(Math.round(best.sun / 100 + 1e-7) / 100, m2, `${b}×${a} の面積`);
    if (deg < 45) {
      assert.equal(best.all.length, 2, `${b}×${a} は θ と 90° − θ の 2 か所で最大`);
      near(best.all[1].deg, 90 - best.all[0].deg, 0.02, `${b}×${a} の鏡像`);
    }
  }
  // 170×210 は境目に近く、24.9° の山も 45° とほぼ同じ高さ(※)
  near(pct1(M.ratio(210, 170, 24.9 * D)), 118.6, 0.05, '170×210 の 24.9°');
});

test('最大になる角度が 45° から途中の山に移る境目は r ≈ 0.815(§3.3)', () => {
  const interiorPeak = (r) => {
    let top = 0;
    for (let i = 1; i < 4500; i++) top = Math.max(top, M.ratio(1, r, i * 0.01 * D));
    return top;
  };
  let lo = 0.78;
  let hi = 0.85;
  for (let k = 0; k < 30; k++) {
    const mid = (lo + hi) / 2;
    if (interiorPeak(mid) > 2 - mid) hi = mid;
    else lo = mid;
  }
  near((lo + hi) / 2, 0.815, 0.0006, '境目の縦横比');
  // r = (3√3 − √2)/5 ≈ 0.756 より細長いと 0°〜45° で単調に増える
  for (const r of [0.48, 0.7, 0.75]) {
    for (let i = 1; i <= 4500; i++) {
      assert.ok(M.ratio(1, r, i * 0.01 * D) >= M.ratio(1, r, (i - 1) * 0.01 * D) - 1e-12, `r = ${r} は単調`);
    }
  }
  near(M.best(1, 0.81).deg, 45, 1e-4, 'r = 0.81 は 45° で最大');
  assert.ok(M.best(1, 0.82).all[0].deg < 25, 'r = 0.82 は途中の山で最大');
});

test('干すのに必要な幅と深さは §4 の表どおり', () => {
  const rows = [
    [210, 100, 45, 219, 110],
    [210, 150, 45, 255, 127],
    [210, 190, 22.9, 257, 134],
    [210, 210, 22.5, 274, 137],
  ];
  for (const [a, b, deg, w, h] of rows) {
    const s0 = M.spread(a, b, 0);
    assert.equal(Math.round(s0.width), b, `${b}×${a} の 0° の幅`);
    assert.equal(Math.round(s0.depth), 105, `${b}×${a} の 0° の深さ`);
    const s = M.spread(a, b, deg * D);
    assert.equal(Math.round(s.width), w, `${b}×${a} の幅`);
    assert.equal(Math.round(s.depth), h, `${b}×${a} の深さ`);
  }
  // 幅は 90° − α で対角線の長さ、深さは α で対角線の半分が最大
  const [a, b] = [210, 100];
  const alpha = M.alphaOf(a, b);
  near(M.spread(a, b, 90 * D - alpha).width, Math.hypot(a, b), 1e-9, '幅の最大');
  near(M.spread(a, b, alpha).depth, Math.hypot(a, b) / 2, 1e-9, '深さの最大');
  // 図形から測った幅・深さとも一致する
  for (let deg = 0; deg <= 90; deg += 7.5) {
    const h = M.hanging(a, b, deg * D);
    const pts = h.front.concat(h.back);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    near(Math.max(...xs) - Math.min(...xs), M.spread(a, b, deg * D).width, 1e-9, `${deg}° の幅`);
    near(Math.max(...ys), M.spread(a, b, deg * D).depth, 1e-9, `${deg}° の深さ`);
  }
});

test('図形: 手前の布と奥の布はどちらも面積 ab/2 で、奥の布は手前の布の左右反転', () => {
  for (const deg of [0, 10, 25.5, 45, 64.5, 80, 90]) {
    const h = M.hanging(210, 100, deg * D);
    near(M.polygonArea(h.front), 10500, 1e-9, `${deg}° の手前の布`);
    near(M.polygonArea(h.back), 10500, 1e-9, `${deg}° の奥の布`);
    for (const [X, Y] of h.front) assert.ok(h.back.some(([x, y]) => Math.abs(x + X) < 1e-9 && Math.abs(y - Y) < 1e-9), `${deg}° の反転`);
    // 折り目(竿に乗る部分)は布団の中心を真ん中にした線分
    near(h.fold[0], -h.fold[1], 1e-12, `${deg}° の折り目`);
  }
});

test('厚みを考える: ずれ 0 ならまとめの式と同じで、ずれるほど日に当たる面積は減る(§5)', () => {
  for (const [a, b] of [[210, 100], [210, 170], [210, 210]]) {
    for (let deg = 0; deg <= 90; deg += 2.5) {
      const th = deg * D;
      const thin = M.sunArea(a, b, th);
      near(M.litArea(a, b, th, 0), thin, 1e-9, '厚みなし');
      let prev = thin;
      for (const shift of [1, 4, 10, 30, 100]) {
        const lit = M.litArea(a, b, th, shift);
        assert.ok(lit <= prev + 1e-6, `${b}×${a} の ${deg}° はずれ ${shift} で増えない`);
        assert.ok(lit >= (a * b) / 2 - 1e-6, '手前の布はいつも日に当たる');
        prev = lit;
      }
    }
    // 0° では奥の布は全部隠れたまま
    near(M.litArea(a, b, 0, 20), (a * b) / 2, 1e-9, '0°');
  }
  near(M.shadowShift(8, 45 * D), 8, 1e-12, '影のずれ = すき間 × tan(太陽高度)');
  assert.equal(M.shadowShift(0, 45 * D), 0);
});

test('竿に収まる角度だけから最大を選ぶ', () => {
  // クイーン(210×210)の最大(22.5°)は幅 274 cm なので、250 cm の竿には収まらない
  const space = { length: 250, height: 160 };
  assert.equal(M.fits(210, 210, 22.5 * D, space), false);
  const best = M.best(210, 210, { space });
  assert.ok(M.fits(210, 210, best.deg * D, space), '選んだ角度は収まる');
  assert.ok(best.ratio < M.best(210, 210).ratio, '制限があると最大は下がる');
  // 収まる範囲の端(幅がちょうど 250 cm)で最大になる
  near(M.spread(210, 210, best.deg * D).width, 250, 0.2, '端で止まる');
  // どの角度でも収まらないとき
  assert.equal(M.best(210, 100, { space: { length: 90, height: 160 } }), null);
});
