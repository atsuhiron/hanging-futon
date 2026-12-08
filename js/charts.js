/*
 * 布団干しシミュレータ — 角度(0〜90°)を横軸にしたグラフ
 *  ・日に当たる面積(θ = 0° を 100% とした比)
 *  ・干すのに必要なスペース(幅と深さ。竿の長さ・高さの線つき)
 * どちらも、今の角度の縦線、竿に収まらない角度の帯、ポインタの位置の値(ツールチップ)を出す。
 * グラフを押す(ドラッグする)と、その角度にする。
 */
(function () {
  'use strict';

  const THEME_VARS = ['grid', 'axis', 'text-primary', 'text-secondary', 'text-muted', 'surface-1', 'accent', 'critical', 'series-1', 'series-2', 'series-3'];

  class AngleChart {
    constructor(canvas, tip, opts) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.tip = tip;
      this.opts = opts; // { yFormat(v), tipRows(i) → [{ key, value, label }] , onPick(deg) }
      this.data = null;
      this.theta = 0;
      this.hover = null; // 横軸の値(°)
      this.pad = { l: 46, r: 16, t: 16, b: 28 };
      this.readTheme();
      this.bind();
    }

    readTheme() {
      const cs = getComputedStyle(document.documentElement);
      this.theme = {};
      for (const n of THEME_VARS) this.theme[n] = cs.getPropertyValue('--' + n).trim();
      this.font = getComputedStyle(document.body).fontFamily;
    }

    resize() {
      const r = this.canvas.getBoundingClientRect();
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.w = Math.max(1, r.width);
      this.h = Math.max(1, r.height);
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);
    }

    // data: { xs[], series: [{ color, width, dash, ys[] }], y: { min, max, step },
    //         bands: [[x0, x1]], refs: [{ x, label }], hlines: [{ y, color, label }], peaks: [{ x, y, label }] }
    setData(data) {
      this.data = data;
    }

    px(x) {
      return this.pad.l + (x / 90) * (this.w - this.pad.l - this.pad.r);
    }
    py(y) {
      const { min, max } = this.data.y;
      return this.pad.t + ((max - y) / (max - min)) * (this.h - this.pad.t - this.pad.b);
    }
    xAt(px) {
      return Math.max(0, Math.min(90, ((px - this.pad.l) / (this.w - this.pad.l - this.pad.r)) * 90));
    }
    // 横軸の値にいちばん近い標本の番号
    indexAt(x) {
      const xs = this.data.xs;
      const i = Math.round((x / 90) * (xs.length - 1));
      return Math.max(0, Math.min(xs.length - 1, i));
    }

    bind() {
      const cv = this.canvas;
      let pressed = null;
      const pick = (e) => {
        const r = cv.getBoundingClientRect();
        this.opts.onPick(this.xAt(e.clientX - r.left));
      };
      cv.classList.add('pick');
      cv.addEventListener('pointerdown', (e) => {
        if (!this.data) return;
        pressed = e.pointerId;
        cv.setPointerCapture(e.pointerId);
        pick(e);
      });
      cv.addEventListener('pointermove', (e) => {
        if (!this.data) return;
        const r = cv.getBoundingClientRect();
        if (pressed === e.pointerId) pick(e);
        this.hover = this.xAt(e.clientX - r.left);
        this.draw();
        this.showTip(e.clientX - r.left, e.clientY - r.top);
      });
      const end = (e) => {
        if (pressed === e.pointerId) pressed = null;
      };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);
      cv.addEventListener('pointerleave', () => {
        this.hover = null;
        this.tip.hidden = true;
        this.draw();
      });
    }

    showTip(mx, my) {
      if (this.hover == null) return;
      const i = this.indexAt(this.hover);
      const tip = this.tip;
      tip.textContent = '';
      const head = document.createElement('div');
      head.className = 'tip-t';
      head.textContent = 'θ = ' + this.data.xs[i].toFixed(1) + '°';
      tip.appendChild(head);
      for (const row of this.opts.tipRows(i)) {
        const div = document.createElement('div');
        div.className = 'tip-row';
        if (row.key) {
          const k = document.createElement('i');
          k.className = 'line-key ' + row.key;
          div.appendChild(k);
        }
        const b = document.createElement('b');
        b.textContent = row.value;
        div.appendChild(b);
        const sp = document.createElement('span');
        sp.textContent = row.label;
        div.appendChild(sp);
        tip.appendChild(div);
      }
      tip.hidden = false;
      // グラフの枠(.charts)の中での位置。右にはみ出すなら左に出す
      const host = tip.offsetParent || tip.parentElement;
      const hr = host.getBoundingClientRect();
      const cr = this.canvas.getBoundingClientRect();
      let x = cr.left - hr.left + mx + 14;
      const y = cr.top - hr.top + my - 10;
      if (x + tip.offsetWidth > hr.width) x = cr.left - hr.left + mx - 14 - tip.offsetWidth;
      tip.style.left = Math.max(0, x) + 'px';
      tip.style.top = Math.max(0, y - tip.offsetHeight / 2) + 'px';
    }

    draw() {
      if (!this.data || !this.w) return;
      const c = this.ctx;
      const t = this.theme;
      const d = this.data;
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      c.clearRect(0, 0, this.w, this.h);
      const left = this.pad.l;
      const right = this.w - this.pad.r;
      const top = this.pad.t;
      const bottom = this.h - this.pad.b;
      c.font = '11px ' + this.font;

      // 竿に収まらない角度の帯
      for (const [x0, x1] of d.bands) {
        c.fillStyle = t.critical;
        c.globalAlpha = 0.1;
        c.fillRect(this.px(x0), top, this.px(x1) - this.px(x0), bottom - top);
        c.globalAlpha = 1;
      }

      // 横の目盛り線と値
      c.lineWidth = 1;
      c.textAlign = 'right';
      c.textBaseline = 'middle';
      for (let v = d.y.min; v <= d.y.max + 1e-9; v += d.y.step) {
        const y = Math.round(this.py(v)) + 0.5;
        c.strokeStyle = v === d.y.min ? t.axis : t.grid;
        c.beginPath();
        c.moveTo(left, y);
        c.lineTo(right, y);
        c.stroke();
        c.fillStyle = t['text-secondary'];
        c.fillText(this.opts.yFormat(v), left - 6, y);
      }
      // 縦軸の目盛り(15° ごと)
      c.textAlign = 'center';
      c.textBaseline = 'top';
      for (let x = 0; x <= 90; x += 15) {
        const X = Math.round(this.px(x)) + 0.5;
        c.strokeStyle = t.axis;
        c.beginPath();
        c.moveTo(X, bottom);
        c.lineTo(X, bottom + 4);
        c.stroke();
        c.fillStyle = t['text-secondary'];
        c.fillText(x + '°', X, bottom + 7);
      }

      // 参照の縦線(α など)と、しきい値の横線(竿の長さ・高さ)
      c.setLineDash([3, 3]);
      for (const ref of d.refs) {
        const X = Math.round(this.px(ref.x)) + 0.5;
        c.strokeStyle = t['text-muted'];
        c.beginPath();
        c.moveTo(X, top + 12);
        c.lineTo(X, bottom);
        c.stroke();
      }
      const hlines = d.hlines.filter((hl) => hl.y >= d.y.min && hl.y <= d.y.max);
      for (const hl of hlines) {
        const Y = Math.round(this.py(hl.y)) + 0.5;
        c.strokeStyle = hl.color;
        c.beginPath();
        c.moveTo(left, Y);
        c.lineTo(right, Y);
        c.stroke();
      }
      c.setLineDash([]);

      // 系列
      for (const s of d.series) {
        c.strokeStyle = s.color;
        c.lineWidth = s.width || 2;
        c.lineJoin = 'round';
        c.lineCap = 'round';
        c.setLineDash(s.dash || []);
        c.beginPath();
        for (let i = 0; i < d.xs.length; i++) {
          const X = this.px(d.xs[i]);
          const Y = this.py(s.ys[i]);
          if (i) c.lineTo(X, Y);
          else c.moveTo(X, Y);
        }
        c.stroke();
        c.setLineDash([]);
      }

      // ポインタの位置
      if (this.hover != null) {
        const X = Math.round(this.px(d.xs[this.indexAt(this.hover)])) + 0.5;
        c.strokeStyle = t['text-muted'];
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(X, top);
        c.lineTo(X, bottom);
        c.stroke();
      }

      // 今の角度
      const Xn = this.px(this.theta);
      c.strokeStyle = t.accent;
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(Xn, top);
      c.lineTo(Xn, bottom);
      c.stroke();

      // 印: 山(最大)と、今の角度での値
      const peakColor = d.series[d.series.length - 1].color;
      for (const p of d.peaks) this.dot(this.px(p.x), this.py(p.y), p.color || peakColor);
      if (d.now) for (const n of d.now) this.dot(Xn, this.py(n.y), n.color);

      // 文字は最後に、重ならない場所を選んで置く(置けなければ省く。値はツールチップと表で読める)
      const placed = [];
      for (const p of d.peaks) placed.push({ x: this.px(p.x) - 6, y: this.py(p.y) - 6, w: 12, h: 12 });
      if (d.now) for (const n of d.now) placed.push({ x: Xn - 6, y: this.py(n.y) - 6, w: 12, h: 12 });
      const place = (text, cands, opts = {}) => {
        c.font = (opts.bold ? '600 ' : '') + '11px ' + this.font;
        const w = c.measureText(text).width + 6;
        const h = 15;
        for (const cd of cands) {
          let x = cd.align === 'center' ? cd.x - w / 2 : cd.align === 'right' ? cd.x - w : cd.x;
          const y = cd.v === 'above' ? cd.y - h : cd.v === 'middle' ? cd.y - h / 2 : cd.y;
          x = Math.max(cd.free ? 0 : left, Math.min((cd.free ? this.w : right) - w, x));
          const b = { x, y, w, h };
          if (placed.some((q) => b.x < q.x + q.w && q.x < b.x + b.w && b.y < q.y + q.h && q.y < b.y + b.h)) continue;
          placed.push(b);
          c.fillStyle = t['surface-1'];
          c.globalAlpha = 0.85;
          c.fillRect(b.x, b.y, b.w, b.h);
          c.globalAlpha = 1;
          c.fillStyle = opts.color || t['text-secondary'];
          c.textAlign = 'left';
          c.textBaseline = 'middle';
          c.fillText(text, b.x + 3, b.y + h / 2 + 0.5);
          return true;
        }
        return false;
      };
      for (const ref of d.refs) {
        place(ref.label, [{ x: this.px(ref.x), y: top - 3, align: 'center', v: 'top', free: true }]);
      }
      for (const p of d.peaks) {
        if (!p.label) continue;
        const X = this.px(p.x);
        const Y = this.py(p.y);
        place(
          p.label,
          [
            { x: X, y: Y - 7, align: 'center', v: 'above' },
            { x: X, y: Y + 7, align: 'center', v: 'top' },
            { x: X + 8, y: Y, align: 'left', v: 'middle' },
            { x: X - 8, y: Y, align: 'right', v: 'middle' },
          ],
          { bold: true, color: t['text-primary'] },
        );
      }
      if (d.bands.length) {
        const [b0, b1] = d.bands.reduce((p, q) => (q[1] - q[0] > p[1] - p[0] ? q : p));
        const mid = (this.px(b0) + this.px(b1)) / 2;
        if (this.px(b1) - this.px(b0) > 70) {
          place('⚠ 収まらない', [
            { x: mid, y: top + 2, align: 'center', v: 'top' },
            { x: mid, y: bottom - 2, align: 'center', v: 'above' },
          ]);
        }
      }
      for (const hl of hlines) {
        const Y = this.py(hl.y);
        const above = { x: right - 2, y: Y - 2, align: 'right', v: 'above' };
        const below = { x: right - 2, y: Y + 2, align: 'right', v: 'top' };
        place(hl.label, hl.below ? [below, above] : [above, below]);
      }
      for (const s of d.series) {
        if (!s.label) continue;
        // 直接ラベル: 右端の少し手前、線の上(だめなら下)
        const i = d.xs.length - 1 - Math.round(d.xs.length * 0.06);
        const X = this.px(d.xs[i]);
        const Y = this.py(s.ys[i]);
        place(s.label, [
          { x: X, y: Y - 4, align: 'right', v: 'above' },
          { x: X, y: Y + 4, align: 'right', v: 'top' },
        ]);
      }
    }

    dot(x, y, color) {
      const c = this.ctx;
      c.beginPath();
      c.arc(x, y, 4.5, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = this.theme['surface-1'];
      c.stroke();
    }
  }

  window.FutonCharts = { AngleChart };
})();
