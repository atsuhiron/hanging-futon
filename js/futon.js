/*
 * 布団干しシミュレータ — 日に当たる面積のモデル(DOM 非依存)
 *
 * futon_angle.md のモデルをそのまま計算する。
 *  ・布団は厚みのない a × b (a ≥ b) の長方形。竿にかかる折り目は布団の中心 O を通る(重心が竿に乗る)。
 *  ・折り目の角度 θ: 0° で折り目が短辺に平行(長辺を二つ折り)、90° で長辺に平行(短辺を二つ折り)。
 *  ・太陽の側から見ると、奥の布は手前の布を中心の鉛直線で左右反転した形に見える(§2.1)。
 *    日に当たる面積 S(θ) = ab − H(θ)。H は 2 枚の重なりで、奥の布のうち日陰になる部分(§2.2)。
 *  ・厚みを考えるとき(§5)は、手前の布の影が奥の布の上で「すき間 × tan(太陽高度)」だけ下にずれる。
 *    竿にかかった折り目の部分も、奥の布の上の方に影を落とす。
 *
 * 座標: 竿に沿って右向きに X、竿から下向きに Y。原点は布団の中心(竿の上)。長さの単位は呼び出し側に
 * 任せる(画面では cm)。角度はラジアン。
 * ブラウザでは window.FutonModel、Node では require('./futon.js')。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FutonModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEG = Math.PI / 180;
  const HALF_PI = Math.PI / 2;

  // futon_angle.md §3.4 の布団の例(cm)。a が長辺、b が短辺
  const FUTONS = [
    { id: 'single-shiki', name: 'シングル敷布団', a: 210, b: 100 },
    { id: 'double-shiki', name: 'ダブル敷布団', a: 210, b: 140 },
    { id: 'single-kake', name: 'シングル掛布団', a: 210, b: 150 },
    { id: 'semidouble-kake', name: 'セミダブル掛布団', a: 210, b: 170 },
    { id: 'double-kake', name: 'ダブル掛布団', a: 210, b: 190 },
    { id: 'queen-kake', name: 'クイーン掛布団', a: 210, b: 210 },
  ];

  const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

  // ===== 多角形 =====

  // 符号つき面積(反時計回りで正。Y 下向きの画面では見た目の向きが逆になるが、計算上の約束として扱う)
  function signedArea(poly) {
    let s = 0;
    for (let i = 0, m = poly.length; i < m; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % m];
      s += p[0] * q[1] - q[0] * p[1];
    }
    return s / 2;
  }
  const polygonArea = (poly) => (poly.length < 3 ? 0 : Math.abs(signedArea(poly)));

  // n·p ≤ c の側を残す(Sutherland–Hodgman の 1 辺ぶん)
  function clipHalf(poly, nx, ny, c) {
    const out = [];
    for (let i = 0, m = poly.length; i < m; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % m];
      const dp = p[0] * nx + p[1] * ny - c;
      const dq = q[0] * nx + q[1] * ny - c;
      if (dp <= 0) out.push(p);
      if ((dp < 0 && dq > 0) || (dq < 0 && dp > 0)) {
        const s = dp / (dp - dq);
        out.push([p[0] + s * (q[0] - p[0]), p[1] + s * (q[1] - p[1])]);
      }
    }
    return out;
  }

  // 凸多角形 clip で poly を切り取る(共通部分)。clip の向きはどちらでもよい
  function clipConvex(poly, clip) {
    if (poly.length < 3 || clip.length < 3) return [];
    const ccw = signedArea(clip) > 0 ? clip : clip.slice().reverse();
    let out = poly;
    for (let i = 0, m = ccw.length; i < m && out.length; i++) {
      const p = ccw[i];
      const q = ccw[(i + 1) % m];
      const nx = q[1] - p[1];
      const ny = -(q[0] - p[0]);
      out = clipHalf(out, nx, ny, p[0] * nx + p[1] * ny);
    }
    return out.length < 3 ? [] : out;
  }

  // ===== 布団のかけ方(図形) =====

  // 竿に沿った方向 d = (−sinθ, cosθ)、折り目の法線 n = (cosθ, sinθ)(布団の座標: x が長辺、y が短辺)。
  // 手前の布 A = {p : p·n ≤ 0} は (X, Y) = (p·d, −p·n) に、奥の布 B = {p : p·n ≥ 0} は折り返されて
  // (X, Y) = (p·d, p·n) に見える。どちらも布団の座標からの線形写像なので、模様を描くのにも使う。
  function flapTransforms(th) {
    const c = Math.cos(th);
    const s = Math.sin(th);
    return {
      // [X, Y] = [m11 x + m12 y, m21 x + m22 y]
      front: [-s, c, -c, -s],
      back: [-s, c, c, s],
    };
  }

  // 折り目のうち布団に乗っている部分の半分の長さ(折り目は X ∈ [−t, t]、Y = 0)
  function foldHalfLength(a, b, th) {
    const s = Math.abs(Math.sin(th));
    const c = Math.abs(Math.cos(th));
    const ts = s > 1e-12 ? a / 2 / s : Infinity;
    const tc = c > 1e-12 ? b / 2 / c : Infinity;
    return Math.min(ts, tc);
  }

  // 太陽の側から見た手前の布・奥の布と、その重なり(§2.1)
  function hanging(a, b, th) {
    const c = Math.cos(th);
    const s = Math.sin(th);
    const rect = [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]];
    const half = clipHalf(rect, c, s, 0);
    const front = half.map(([x, y]) => [-s * x + c * y, -(c * x + s * y)]);
    // 左右反転すると向きが逆になるので、並びも逆にして手前の布と同じ向きにそろえる
    const back = front.map(([X, Y]) => [-X, Y]).reverse();
    const overlap = clipConvex(front, back);
    const t = foldHalfLength(a, b, th);
    return { front, back, overlap, fold: [-t, t] };
  }

  // ===== 面積(futon_angle.md のまとめの式) =====

  // 面積の計算は 0 ≤ θ ≤ 45° に戻してよい: H(−θ) = H(θ)、H(θ + 180°) = H(θ)、H(90° − θ) = H(θ)(§2.3)
  function foldToQuarter(th) {
    let t = Math.abs(th) % Math.PI;
    if (t > HALF_PI) t = Math.PI - t;
    if (t > Math.PI / 4) t = HALF_PI - t;
    return t;
  }

  // 重なりの面積 H(θ)。H は a と b を入れ替えても変わらない(布団を 90° 回しても共通部分の面積は同じ)
  function overlapArea(a, b, th) {
    if (a < b) [a, b] = [b, a];
    const t0 = foldToQuarter(th);
    const alpha = Math.atan(b / a);
    if (t0 < alpha) {
      const t = Math.tan(t0);
      if (a === b) return (a * b * (1 + t * t)) / (2 * (1 + t)); // 正方形(§2.4)。45° で 0/0 にならない形
      // (2ab − (a² + b²) tanθ) / (4 cos 2θ)、cos 2θ = (1 − t²) / (1 + t²)
      return ((2 * a * b - (a * a + b * b) * t) * (1 + t * t)) / (4 * (1 - t * t));
    }
    return (b * b) / (2 * Math.sin(2 * t0));
  }

  const sunArea = (a, b, th) => a * b - overlapArea(a, b, th);
  // いつもの干し方(θ = 0°、面積 ab/2)に対する比 s(θ)
  const ratio = (a, b, th) => 2 - (2 * overlapArea(a, b, th)) / (a * b);
  // 対角線と長辺のなす角 α。θ = α で対角の 2 つの角が中心の真下で重なる
  const alphaOf = (a, b) => Math.atan(Math.min(a, b) / Math.max(a, b));

  // 干すのに必要なスペース(§4): 竿に沿った幅と、竿から最も低い点までの深さ
  function spread(a, b, th) {
    const c = Math.abs(Math.cos(th));
    const s = Math.abs(Math.sin(th));
    return { width: a * s + b * c, depth: (a * c + b * s) / 2 };
  }

  // 少しずらしたときの増え方(§3.1): 1° あたり (a² + b²)π/720
  const gainPerDegree = (a, b) => ((a * a + b * b) * Math.PI) / 720;

  // 厚みによる影のずれ(§5)。gap はすき間(竿の太さ + 布団の厚み)、alt は太陽の高度
  const shadowShift = (gap, alt) => (gap > 0 && alt > 0 ? gap * Math.tan(Math.min(alt, 89 * DEG)) : 0);

  // 奥の布のうち日陰になる部分。shift = 0 なら手前の布との重なり H そのもの。
  // shift > 0 では、手前の布の影(下に shift ずれる)と、竿にかかった折り目の影(竿から shift の帯)。
  function shadeShapes(a, b, th, shift, shapes) {
    const h = shapes || hanging(a, b, th);
    if (!(shift > 0)) return [h.overlap];
    const [x0, x1] = h.fold;
    const shifted = h.front.map(([X, Y]) => [X, Y + shift]);
    const roof = [[x0, 0], [x1, 0], [x1, shift], [x0, shift]];
    return [clipConvex(h.back, shifted), clipConvex(h.back, roof)].filter((p) => p.length >= 3);
  }

  // 日に当たる面積(厚みを考えるときは多角形で計算する)
  function litArea(a, b, th, shift) {
    if (!(shift > 0)) return sunArea(a, b, th);
    const shade = shadeShapes(a, b, th, shift).reduce((acc, p) => acc + polygonArea(p), 0);
    return a * b - shade;
  }

  // ある角度でのすべての値(画面の 1 フレームぶん)
  function evaluate(a, b, th, shift = 0) {
    const shapes = hanging(a, b, th);
    const area = a * b;
    const shade = shift > 0 ? shadeShapes(a, b, th, shift, shapes) : [shapes.overlap];
    const shadeArea = shift > 0 ? shade.reduce((acc, p) => acc + polygonArea(p), 0) : overlapArea(a, b, th);
    const sun = area - shadeArea;
    return {
      area,
      sun,
      shade: shadeArea,
      ratio: sun / (area / 2),
      shapes,
      shadePolys: shade,
      ...spread(a, b, th),
    };
  }

  // 0°〜90° を step° ごとに計算する(グラフ用)
  function sample(a, b, shift = 0, step = 0.25) {
    const out = [];
    const n = Math.round(90 / step);
    for (let i = 0; i <= n; i++) {
      const deg = (90 * i) / n;
      const th = deg * DEG;
      const sun = litArea(a, b, th, shift);
      out.push({ deg, sun, ratio: sun / ((a * b) / 2), ...spread(a, b, th) });
    }
    return out;
  }

  // 竿に収まるか: 幅が竿の長さ以下、深さが竿の高さ以下
  function fits(a, b, th, space) {
    if (!space) return true;
    const { width, depth } = spread(a, b, th);
    return width <= space.length + 1e-9 && depth <= space.height + 1e-9;
  }

  // 日に当たる面積が最大になる角度。space を渡すと竿に収まる角度だけから選ぶ。
  // 最大が 2 つ(θ と 90° − θ)あるときは near(度)に近い方。見つからなければ null
  function best(a, b, opts = {}) {
    const shift = opts.shift || 0;
    const space = opts.space || null;
    const step = 0.01;
    const n = Math.round(90 / step);
    const val = new Float64Array(n + 1);
    const ok = new Uint8Array(n + 1);
    let top = -Infinity;
    for (let i = 0; i <= n; i++) {
      const th = i * step * DEG;
      ok[i] = fits(a, b, th, space) ? 1 : 0;
      val[i] = litArea(a, b, th, shift);
      if (ok[i] && val[i] > top) top = val[i];
    }
    if (top === -Infinity) return null;
    // 同じ高さの山(左右対称な 2 つの最大)を拾う
    const tol = Math.max(1e-9 * top, 1e-12);
    const peaks = [];
    for (let i = 0; i <= n; i++) {
      if (!ok[i] || val[i] < top - tol) continue;
      if (peaks.length && i - peaks[peaks.length - 1].last <= 1) {
        peaks[peaks.length - 1].last = i;
        continue;
      }
      peaks.push({ first: i, last: i });
    }
    const cands = peaks.map(({ first, last }) => {
      const i = Math.round((first + last) / 2);
      let deg = i * step;
      // 内側の山は黄金分割で詰める(竿の制限の端で止まっている山はそのまま)
      const lo = i - 1;
      const hi = i + 1;
      if (lo >= 0 && hi <= n && ok[lo] && ok[hi]) deg = refine(a, b, shift, lo * step, hi * step);
      const sun = litArea(a, b, deg * DEG, shift);
      return { deg, sun, ratio: sun / ((a * b) / 2) };
    });
    const near = opts.near == null ? 0 : opts.near;
    cands.sort((p, q) => Math.abs(p.deg - near) - Math.abs(q.deg - near) || p.deg - q.deg);
    return { ...cands[0], all: cands.slice().sort((p, q) => p.deg - q.deg) };
  }

  function refine(a, b, shift, lo, hi) {
    const g = (Math.sqrt(5) - 1) / 2;
    const f = (deg) => litArea(a, b, deg * DEG, shift);
    let x1 = hi - g * (hi - lo);
    let x2 = lo + g * (hi - lo);
    let f1 = f(x1);
    let f2 = f(x2);
    for (let k = 0; k < 60 && hi - lo > 1e-9; k++) {
      if (f1 < f2) {
        lo = x1;
        x1 = x2;
        f1 = f2;
        x2 = lo + g * (hi - lo);
        f2 = f(x2);
      } else {
        hi = x2;
        x2 = x1;
        f2 = f1;
        x1 = hi - g * (hi - lo);
        f1 = f(x1);
      }
    }
    return (lo + hi) / 2;
  }

  return {
    DEG,
    FUTONS,
    clamp,
    signedArea,
    polygonArea,
    clipHalf,
    clipConvex,
    flapTransforms,
    foldHalfLength,
    hanging,
    overlapArea,
    sunArea,
    ratio,
    alphaOf,
    spread,
    gainPerDegree,
    shadowShift,
    shadeShapes,
    litArea,
    evaluate,
    sample,
    fits,
    best,
  };
});
