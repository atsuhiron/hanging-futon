/*
 * 布団干しシミュレータ — ステージ(竿にかけた布団を太陽の側から見た図)を Canvas に描く
 *
 * 世界の座標は cm で、竿に沿って右向きに X、竿から下向きに Y、原点は布団の中心(竿の上)。
 * 布団の模様(キルティングの縫い目と綴じ)は布団の座標で描き、手前の布・奥の布それぞれの
 * 線形写像(FutonModel.flapTransforms)で画面に移す。回すと模様もいっしょに回る。
 */
(function () {
  'use strict';
  const M = window.FutonModel;

  const THEME_VARS = [
    'sky-top', 'sky-bottom', 'cloud', 'ground-top', 'ground', 'post', 'post-hi', 'pole', 'pole-hi',
    'futon-front', 'futon-back', 'futon-stitch', 'futon-piping', 'futon-line', 'futon-line-back',
    'shade', 'shade-ink', 'guide', 'dim', 'critical', 'text-primary', 'text-secondary', 'surface-1', 'hud-bg',
  ];

  function roundRect(c, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  class Stage {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = 1;
      this.w = 1;
      this.h = 1;
      this.view = { k: 1, cx: 0, cy: 0 };
      this.reserveTop = 0; // 上の表示(HUD)の下端。竿はこれより下に置く
      this.hatch = null;
      this.readTheme();
    }

    readTheme() {
      const cs = getComputedStyle(document.documentElement);
      this.theme = {};
      for (const n of THEME_VARS) this.theme[n] = cs.getPropertyValue('--' + n).trim();
      this.hatch = null;
    }

    resize() {
      const r = this.canvas.getBoundingClientRect();
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.w = Math.max(1, r.width);
      this.h = Math.max(1, r.height);
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);
      this.hatch = null;
    }

    // cm → px の倍率と竿の位置。角度を変えても縮尺が変わらないよう、どの角度でも収まる大きさ
    // (幅は対角線の長さまで)と、竿の長さ・高さから決める
    layout(s) {
      const diag = Math.hypot(s.a, s.b);
      const halfX = Math.max(s.poleLength / 2 + 16, diag / 2 + 10);
      const top = Math.max(this.reserveTop + 40, this.h * 0.22);
      const kx = (this.w - 24) / (2 * halfX);
      const ky = (this.h - top - 14) / (s.poleHeight + 2);
      const k = Math.max(0.15, Math.min(kx, ky));
      this.view = { k, cx: this.w / 2, cy: top };
    }

    X(x) {
      return this.view.cx + x * this.view.k;
    }
    Y(y) {
      return this.view.cy + y * this.view.k;
    }
    toWorld(px, py) {
      return [(px - this.view.cx) / this.view.k, (py - this.view.cy) / this.view.k];
    }
    // 回すときにつかむ点(手前の布の長辺方向の端 = 短辺の中点)の画面位置
    handlePos(s) {
      const th = s.theta * M.DEG;
      return [this.X((Math.sin(th) * s.a) / 2), this.Y((Math.cos(th) * s.a) / 2)];
    }

    path(poly) {
      const c = this.ctx;
      c.beginPath();
      for (let i = 0; i < poly.length; i++) {
        const x = this.X(poly[i][0]);
        const y = this.Y(poly[i][1]);
        if (i) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      c.closePath();
    }
    addPath(poly) {
      const c = this.ctx;
      for (let i = 0; i < poly.length; i++) {
        const x = this.X(poly[i][0]);
        const y = this.Y(poly[i][1]);
        if (i) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      c.closePath();
    }

    // 日陰の斜線。デバイスの画素で作り、パターンの変換で CSS px に戻す(高解像度でもにじまない)
    hatchPattern() {
      if (this.hatch) return this.hatch;
      const d = this.dpr;
      const size = Math.max(4, Math.round(7 * d));
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const g = off.getContext('2d');
      g.strokeStyle = this.theme['shade-ink'];
      g.lineWidth = 1.25 * d;
      g.beginPath();
      for (const o of [-size, 0, size]) {
        g.moveTo(o, size);
        g.lineTo(o + size, 0);
      }
      g.stroke();
      const pat = this.ctx.createPattern(off, 'repeat');
      if (pat.setTransform && typeof DOMMatrix === 'function') pat.setTransform(new DOMMatrix().scale(1 / d));
      this.hatch = pat;
      return pat;
    }

    draw(s, r) {
      const c = this.ctx;
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      c.clearRect(0, 0, this.w, this.h);
      this.drawSky();
      this.drawGround(s);
      this.drawStand(s, r);
      this.drawFuton(s, r);
      this.drawOverflow(s, r);
      this.drawGuides(s, r);
      this.drawDims(s, r);
    }

    drawSky() {
      const c = this.ctx;
      const t = this.theme;
      const g = c.createLinearGradient(0, 0, 0, this.h);
      g.addColorStop(0, t['sky-top']);
      g.addColorStop(1, t['sky-bottom']);
      c.fillStyle = g;
      c.fillRect(0, 0, this.w, this.h);
      c.fillStyle = t.cloud;
      for (const [fx, fy, r] of [[0.42, 0.07, 15], [0.62, 0.13, 11]]) {
        const x = fx * this.w;
        const y = fy * this.h;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.arc(x + r * 1.15, y + r * 0.25, r * 0.8, 0, Math.PI * 2);
        c.arc(x - r * 1.1, y + r * 0.35, r * 0.7, 0, Math.PI * 2);
        c.fill();
      }
    }

    drawGround(s) {
      const c = this.ctx;
      const t = this.theme;
      const gy = this.Y(s.poleHeight);
      if (gy >= this.h) return;
      const g = c.createLinearGradient(0, gy, 0, this.h);
      g.addColorStop(0, t['ground-top']);
      g.addColorStop(1, t.ground);
      c.fillStyle = g;
      c.fillRect(0, gy, this.w, this.h - gy);
    }

    // 物干しの支柱と竿
    drawStand(s, r) {
      const c = this.ctx;
      const t = this.theme;
      const k = this.view.k;
      const pw = Math.max(4, 3.4 * k);
      const yTop = this.Y(-9);
      const yBot = this.Y(s.poleHeight);
      const tooWide = r.width > s.poleLength + 1e-9;
      for (const sx of [-1, 1]) {
        const x = this.X((sx * s.poleLength) / 2);
        c.fillStyle = tooWide ? t.critical : t.post;
        c.fillRect(x - pw / 2, yTop, pw, yBot - yTop);
        c.fillStyle = t['post-hi'];
        c.globalAlpha = tooWide ? 0.35 : 1;
        c.fillRect(x - pw / 2, yTop, pw * 0.35, yBot - yTop);
        c.globalAlpha = 1;
        const fw = Math.max(16, 34 * k);
        c.fillStyle = t.post;
        roundRect(c, x - fw / 2, yBot - Math.max(3, pw * 0.7), fw, Math.max(3, pw * 0.7), 2);
        c.fill();
      }
      const ph = Math.max(5, 3.2 * k);
      const x0 = this.X(-s.poleLength / 2 - 8);
      const x1 = this.X(s.poleLength / 2 + 8);
      const y = this.Y(0);
      const g = c.createLinearGradient(0, y - ph / 2, 0, y + ph / 2);
      g.addColorStop(0, t['pole-hi']);
      g.addColorStop(1, t.pole);
      c.fillStyle = g;
      roundRect(c, x0, y - ph / 2, x1 - x0, ph, ph / 2);
      c.fill();
      this.poleThickness = ph;
    }

    // 布 1 枚: 多角形で切り抜き、布団の座標で模様を描く
    drawFlap(poly, m, s, color) {
      const c = this.ctx;
      const t = this.theme;
      const k = this.view.k;
      const d = this.dpr;
      c.save();
      this.path(poly);
      c.clip();
      // [X, Y] = [m0 x + m1 y, m2 x + m3 y] → 画面 (cx + k X, cy + k Y)
      c.setTransform(d * k * m[0], d * k * m[2], d * k * m[1], d * k * m[3], d * this.view.cx, d * this.view.cy);
      const a = s.a;
      const b = s.b;
      c.fillStyle = color;
      c.fillRect(-a / 2, -b / 2, a, b);
      // キルティングの縫い目(約 35 cm 角)
      const nx = Math.max(2, Math.round(a / 35));
      const ny = Math.max(2, Math.round(b / 35));
      const inset = 3;
      c.strokeStyle = t['futon-stitch'];
      c.lineWidth = 1.1 / k;
      c.setLineDash([2.4, 1.8]);
      c.beginPath();
      for (let i = 1; i < nx; i++) {
        const x = -a / 2 + (i * a) / nx;
        c.moveTo(x, -b / 2 + inset);
        c.lineTo(x, b / 2 - inset);
      }
      for (let j = 1; j < ny; j++) {
        const y = -b / 2 + (j * b) / ny;
        c.moveTo(-a / 2 + inset, y);
        c.lineTo(a / 2 - inset, y);
      }
      c.stroke();
      c.setLineDash([]);
      // 縁取り
      c.strokeStyle = t['futon-piping'];
      c.lineWidth = 2 / k;
      c.strokeRect(-a / 2 + inset, -b / 2 + inset, a - 2 * inset, b - 2 * inset);
      // 綴じ(縫い目の交点)
      c.fillStyle = t['futon-piping'];
      const rad = Math.max(1.2, 0.9 * k * 1.4) / k;
      for (let i = 1; i < nx; i++) {
        for (let j = 1; j < ny; j++) {
          c.beginPath();
          c.arc(-a / 2 + (i * a) / nx, -b / 2 + (j * b) / ny, rad, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.restore();
    }

    drawFuton(s, r) {
      const c = this.ctx;
      const t = this.theme;
      const { front, back, fold } = r.shapes;
      const tf = M.flapTransforms(s.theta * M.DEG);

      this.drawFlap(back, tf.back, s, t['futon-back']);
      // 厚みを考えると、奥の布の日陰が手前の布の外にもはみ出す。そこは見えている日陰として塗る
      if (r.shift > 0) {
        c.save();
        c.globalAlpha = 0.5;
        c.fillStyle = t.shade;
        for (const p of r.shadePolys) {
          this.path(p);
          c.fill();
        }
        c.restore();
      }
      this.drawFlap(front, tf.front, s, t['futon-front']);

      // 奥の布の日陰(手前の布に隠れている部分も含めて斜線で示す)。手前の布は日なたなので薄めに
      c.save();
      c.globalAlpha = 0.42;
      c.fillStyle = this.hatchPattern();
      for (const p of r.shadePolys) {
        this.path(p);
        c.fill();
      }
      c.restore();

      c.lineJoin = 'round';
      c.setLineDash([6, 4]);
      c.strokeStyle = t['futon-line-back'];
      c.lineWidth = 1.4;
      this.path(back);
      c.stroke();
      c.setLineDash([]);
      c.strokeStyle = t['futon-line'];
      c.lineWidth = 1.7;
      this.path(front);
      c.stroke();

      // 竿にかかった折り目(布団が竿を包む)
      const ph = this.poleThickness || 5;
      const x0 = this.X(fold[0]);
      const x1 = this.X(fold[1]);
      const y = this.Y(0);
      c.fillStyle = t['futon-front'];
      roundRect(c, x0, y - ph / 2 - 2, x1 - x0, ph / 2 + 2.5, Math.min(4, ph / 2 + 2));
      c.fill();
      c.strokeStyle = t['futon-line'];
      c.lineWidth = 1.7;
      c.beginPath();
      c.moveTo(x0, y);
      c.lineTo(x0, y - ph / 2 - 2 + 3);
      c.arcTo(x0, y - ph / 2 - 2, x0 + 3, y - ph / 2 - 2, 3);
      c.lineTo(x1 - 3, y - ph / 2 - 2);
      c.arcTo(x1, y - ph / 2 - 2, x1, y - ph / 2 + 1, 3);
      c.lineTo(x1, y);
      c.stroke();
    }

    // 竿に収まらない部分(支柱の外・地面の下)を赤く示す
    drawOverflow(s, r) {
      const wide = r.width > s.poleLength + 1e-9;
      const deep = r.depth > s.poleHeight + 1e-9;
      if (!wide && !deep) return;
      const c = this.ctx;
      c.save();
      c.beginPath();
      this.addPath(r.shapes.front);
      this.addPath(r.shapes.back);
      c.clip('nonzero');
      c.fillStyle = this.theme.critical;
      c.globalAlpha = 0.38;
      if (wide) {
        c.fillRect(0, 0, this.X(-s.poleLength / 2), this.h);
        c.fillRect(this.X(s.poleLength / 2), 0, this.w, this.h);
      }
      if (deep) c.fillRect(0, this.Y(s.poleHeight), this.w, this.h);
      c.restore();
    }

    // 布団の中心、長辺の向き(つかむところ)と角度 θ
    drawGuides(s) {
      const c = this.ctx;
      const t = this.theme;
      const th = s.theta * M.DEG;
      const ox = this.X(0);
      const oy = this.Y(0);
      const [hx, hy] = this.handlePos(s);
      const len = Math.hypot(hx - ox, hy - oy);
      const R = Math.max(22, Math.min(54, len * 0.42));

      c.save();
      c.strokeStyle = t.guide;
      c.fillStyle = t.guide;
      // 鉛直線(θ の基準)
      c.globalAlpha = 0.7;
      c.lineWidth = 1;
      c.setLineDash([2, 3]);
      c.beginPath();
      c.moveTo(ox, oy);
      c.lineTo(ox, oy + R + 12);
      c.stroke();
      // 長辺の向き
      c.setLineDash([5, 4]);
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(ox, oy);
      c.lineTo(hx, hy);
      c.stroke();
      c.setLineDash([]);
      c.globalAlpha = 1;
      // 角度の弧と θ の表示
      if (s.theta > 0.05) {
        c.lineWidth = 2;
        c.beginPath();
        c.arc(ox, oy, R, Math.PI / 2 - th, Math.PI / 2);
        c.stroke();
      }
      const mid = Math.PI / 2 - th / 2;
      const lx = ox + Math.cos(mid) * (R + 14);
      const ly = oy + Math.sin(mid) * (R + 14);
      c.font = '600 13px ' + getComputedStyle(document.body).fontFamily;
      c.textAlign = s.theta > 30 ? 'left' : 'center';
      c.textBaseline = 'middle';
      const label = 'θ = ' + s.theta.toFixed(1) + '°';
      const tw = c.measureText(label).width;
      const bx = c.textAlign === 'left' ? lx - 4 : lx - tw / 2 - 4;
      c.fillStyle = t['hud-bg'];
      roundRect(c, bx, ly - 10, tw + 8, 20, 6);
      c.fill();
      c.fillStyle = t['text-primary'];
      c.fillText(label, lx, ly);

      // つかむところ
      c.beginPath();
      c.arc(hx, hy, 10, 0, Math.PI * 2);
      c.fillStyle = t['surface-1'];
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = t.guide;
      c.stroke();
      // 回す向きの矢印
      c.beginPath();
      c.arc(hx, hy, 5, Math.PI * 0.15, Math.PI * 0.85);
      c.stroke();
      c.beginPath();
      c.arc(hx, hy, 5, Math.PI * 1.15, Math.PI * 1.85);
      c.stroke();

      // 布団の中心(竿の上)
      c.beginPath();
      c.arc(ox, oy, 4.5, 0, Math.PI * 2);
      c.fillStyle = t['text-primary'];
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = t['surface-1'];
      c.stroke();
      c.restore();
    }

    // 幅(竿に沿って)と深さ(竿から下へ)の寸法線
    drawDims(s, r) {
      const c = this.ctx;
      const t = this.theme;
      const font = getComputedStyle(document.body).fontFamily;
      const wide = r.width > s.poleLength + 1e-9;
      const deep = r.depth > s.poleHeight + 1e-9;
      c.save();
      c.font = '12px ' + font;
      c.lineWidth = 1;

      // 幅: 竿の少し上
      const yW = this.Y(0) - Math.max(24, (this.poleThickness || 5) + 18);
      const xa = this.X(-r.width / 2);
      const xb = this.X(r.width / 2);
      c.strokeStyle = wide ? t.critical : t.dim;
      c.fillStyle = wide ? t.critical : t.dim;
      c.beginPath();
      c.moveTo(xa, yW);
      c.lineTo(xb, yW);
      c.moveTo(xa, yW - 5);
      c.lineTo(xa, yW + 5);
      c.moveTo(xb, yW - 5);
      c.lineTo(xb, yW + 5);
      c.stroke();
      const wLabel = (wide ? '⚠ ' : '') + '幅 ' + Math.round(r.width) + ' cm';
      c.textAlign = 'center';
      c.textBaseline = 'bottom';
      this.labelBox(wLabel, (xa + xb) / 2, yW - 3, 'center', 'bottom');

      // 深さ: 布団の右端の外側
      const xD = Math.min(this.w - 8, xb + 14);
      const y0 = this.Y(0);
      const y1 = this.Y(r.depth);
      c.strokeStyle = deep ? t.critical : t.dim;
      c.beginPath();
      c.moveTo(xD, y0);
      c.lineTo(xD, y1);
      c.moveTo(xD - 5, y0);
      c.lineTo(xD + 5, y0);
      c.moveTo(xD - 5, y1);
      c.lineTo(xD + 5, y1);
      c.stroke();
      const dLabel = (deep ? '⚠ ' : '') + '深さ ' + Math.round(r.depth) + ' cm';
      const dw = c.measureText(dLabel).width;
      c.fillStyle = deep ? t.critical : t.dim;
      if (xD + 8 + dw + 10 < this.w) {
        this.labelBox(dLabel, xD + 8, (y0 + y1) / 2, 'left', 'middle');
      } else {
        // 右に余白がない(狭い画面)ときは、寸法線の下端の下に置く。布団のいちばん低い点より下なので重ならない
        this.labelBox(dLabel, Math.min(this.w - 8, xD + 5), y1 + 22, 'right', 'bottom');
      }
      c.restore();
    }

    labelBox(text, x, y, align, baseline) {
      const c = this.ctx;
      const t = this.theme;
      const w = c.measureText(text).width;
      const h = 18;
      let bx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
      let by = baseline === 'bottom' ? y - h + 2 : y - h / 2;
      const color = c.fillStyle;
      c.fillStyle = t['hud-bg'];
      roundRect(c, bx - 5, by, w + 10, h, 5);
      c.fill();
      c.fillStyle = color;
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillText(text, bx, by + h / 2 + 0.5);
    }
  }

  window.FutonStage = Stage;
})();
