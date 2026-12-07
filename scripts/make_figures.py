"""Generate the two SVG figures used by futon_angle.md (standard library only).

    images/futon_angle_shapes.svg  hanging silhouettes of a 100x210 cm futon at several angles
    images/futon_angle_ratio.svg   sun-exposed area ratio s(theta) for four futon sizes

Usage (from the repository root):

    python scripts/make_figures.py [output_dir]

output_dir defaults to the repository's images/ directory.
"""

import math
import sys
from pathlib import Path

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "images"

FONT = (
    "system-ui, -apple-system, 'Segoe UI', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', "
    "'Yu Gothic UI', Meiryo, 'Noto Sans JP', sans-serif"
)
INK, INK2, GRID, AXIS, SURFACE = "#191919", "#666666", "#e7e7e7", "#c2c2c2", "#ffffff"
SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600"]  # reference categorical slots 1-4
SUN = "#fbe4b2"  # slot-4 yellow at 30 % over white, pre-mixed so overlapping flaps stay flat
POLE = "#8c8c8c"

# ---------------------------------------------------------------- geometry


def clip_half(poly, n, c):
    out = []
    m = len(poly)
    for i in range(m):
        p, q = poly[i], poly[(i + 1) % m]
        dp = p[0] * n[0] + p[1] * n[1] - c
        dq = q[0] * n[0] + q[1] * n[1] - c
        if dp <= 0:
            out.append(p)
        if (dp < 0 < dq) or (dq < 0 < dp):
            s = dp / (dp - dq)
            out.append((p[0] + s * (q[0] - p[0]), p[1] + s * (q[1] - p[1])))
    return out


def clip_convex(poly, clip):
    out = poly
    m = len(clip)
    for i in range(m):
        p, q = clip[i], clip[(i + 1) % m]
        nrm = (q[1] - p[1], -(q[0] - p[0]))
        out = clip_half(out, nrm, p[0] * nrm[0] + p[1] * nrm[1])
        if not out:
            return []
    return out


def hanging(a, b, th):
    """Front flap, back flap (as seen from the sun) and their overlap.

    Coordinates: X along the pole, Y downward from the pole, centre of the futon at (0, 0).
    """
    n = (math.cos(th), math.sin(th))
    d = (-math.sin(th), math.cos(th))
    q = [(-a / 2, -b / 2), (a / 2, -b / 2), (a / 2, b / 2), (-a / 2, b / 2)]
    fa = clip_half(q, n, 0.0)
    front = [(x * d[0] + y * d[1], -(x * n[0] + y * n[1])) for x, y in fa]
    back = [(-x, y) for x, y in front][::-1]  # left-right mirror, kept counter-clockwise
    return front, back, clip_convex(front, back)


def ratio(r, th):
    """s(theta) = S / (ab/2) with a = 1, b = r."""
    if th > math.pi / 4:
        th = math.pi / 2 - th
    alpha = math.atan(r)
    if th < alpha:
        h = (2 * r - (1 + r * r) * math.tan(th)) / (4 * math.cos(2 * th))
    else:
        h = r * r / (2 * math.sin(2 * th))
    return 2 - 2 * h / r


# ---------------------------------------------------------------- svg helpers


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def text(x, y, s, size=13, fill=INK, anchor="start", weight=None):
    w = f' font-weight="{weight}"' if weight else ""
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}" text-anchor="{anchor}"{w}>{esc(s)}</text>'


def text_w(s, size):
    return sum(size * (1.0 if ord(ch) > 0x2000 else 0.6) for ch in s)


def points(poly, ox, oy, sc):
    return " ".join(f"{ox + x * sc:.2f},{oy + y * sc:.2f}" for x, y in poly)


def svg_open(w, h, label):
    return [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" '
        f'role="img" aria-label="{esc(label)}" font-family="{FONT}">',
        f'<rect x="0.5" y="0.5" width="{w - 1}" height="{h - 1}" rx="8" fill="{SURFACE}" stroke="rgba(11,11,11,0.10)"/>',
    ]


# ---------------------------------------------------------------- figure 1: shapes


def fig_shapes(a=210, b=100):
    r = b / a
    alpha = math.degrees(math.atan(r))
    panels = [
        (0.0, "θ = 0°", "長辺を二つ折り（いつもの干し方）"),
        (10.0, "θ = 10°", ""),
        (alpha, f"θ = α ≈ {alpha:.1f}°", "対角の2つの角が真下で重なる"),
        (45.0, "θ = 45°", "この布団では最大"),
        (90 - alpha, f"θ = 90° − α ≈ {90 - alpha:.1f}°", "対角線に沿って折る"),
        (90.0, "θ = 90°", "短辺を二つ折り"),
    ]
    cols, pw, ph, mx, top = 3, 290, 214, 20, 78
    w = mx * 2 + pw * cols
    h = top + ph * 2 + 6
    out = svg_open(w, h, f"{b}×{a} cm の布団を角度 θ で竿にかけたときの見かけの形")
    out.append(
        "<defs>"
        '<pattern id="hatch" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">'
        f'<rect width="6" height="6" fill="{SUN}"/>'
        f'<line x1="3" y1="0" x2="3" y2="6" stroke="{INK2}" stroke-width="1.1"/>'
        "</pattern></defs>"
    )
    out.append(text(mx, 30, f"{b}×{a} cm の布団を太陽の側から見た形（折り目の角度 θ ごと）", 15, INK, weight="600"))

    # legend
    lx, ly = mx, 56
    items = [
        ("sun", "日に当たる範囲 S"),
        ("hatch", "2枚が重なる部分 H（奥の布は日陰）"),
        ("solid", "手前の布"),
        ("dash", "奥の布（竿の向こう側）"),
        ("dot", "布団の中心"),
    ]
    for kind, label in items:
        if kind in ("sun", "hatch"):
            fill = SUN if kind == "sun" else "url(#hatch)"
            out.append(f'<rect x="{lx}" y="{ly - 11}" width="16" height="14" rx="2" fill="{fill}" stroke="{INK2}" stroke-width="0.8"/>')
            lx += 22
        elif kind in ("solid", "dash"):
            dash = ' stroke-dasharray="5 4"' if kind == "dash" else ""
            color = INK if kind == "solid" else INK2
            out.append(f'<line x1="{lx}" y1="{ly - 4}" x2="{lx + 22}" y2="{ly - 4}" stroke="{color}" stroke-width="1.6"{dash}/>')
            lx += 28
        else:
            out.append(f'<circle cx="{lx + 5}" cy="{ly - 4}" r="4" fill="{INK}" stroke="{SURFACE}" stroke-width="1.5"/>')
            lx += 14
        out.append(text(lx, ly, label, 13, INK2))
        lx += text_w(label, 13) + 22

    sc = 1.0
    for i, (deg, title, note) in enumerate(panels):
        col, row = i % cols, i // cols
        x0 = mx + col * pw
        y0 = top + row * ph
        cx = x0 + pw / 2
        pole_y = y0 + 52
        s = ratio(r, math.radians(deg)) * 100
        out.append(text(cx, y0 + 18, title, 14, INK, "middle", "600"))
        out.append(text(cx, y0 + 37, f"日に当たる面積 {s:.0f}%", 13, INK2, "middle"))

        front, back, ov = hanging(a, b, math.radians(deg))
        for poly in (back, front):
            out.append(f'<polygon points="{points(poly, cx, pole_y, sc)}" fill="{SUN}"/>')
        if len(ov) >= 3:
            out.append(f'<polygon points="{points(ov, cx, pole_y, sc)}" fill="url(#hatch)"/>')
        out.append(
            f'<polygon points="{points(back, cx, pole_y, sc)}" fill="none" stroke="{INK2}" '
            'stroke-width="1.4" stroke-dasharray="5 4" stroke-linejoin="round"/>'
        )
        out.append(
            f'<polygon points="{points(front, cx, pole_y, sc)}" fill="none" stroke="{INK}" '
            'stroke-width="1.6" stroke-linejoin="round"/>'
        )
        out.append(
            f'<line x1="{x0 + 14}" y1="{pole_y}" x2="{x0 + pw - 14}" y2="{pole_y}" stroke="{POLE}" '
            'stroke-width="6" stroke-linecap="round"/>'
        )
        out.append(f'<circle cx="{cx}" cy="{pole_y}" r="4" fill="{INK}" stroke="{SURFACE}" stroke-width="1.5"/>')
        if note:
            out.append(text(cx, y0 + ph - 16, note, 12, INK2, "middle"))
    out.append("</svg>")
    return "\n".join(out)


# ---------------------------------------------------------------- figure 2: ratio curves


def fig_ratio():
    sizes = [(210, 100), (210, 150), (210, 190), (210, 210)]
    w, h = 800, 470
    left, right, top, bottom = 64, 28, 104, 74
    pw, ph = w - left - right, h - top - bottom
    ymin, ymax = 90, 160

    def px(deg):
        return left + deg / 90 * pw

    def py(pct):
        return top + (ymax - pct) / (ymax - ymin) * ph

    out = svg_open(w, h, "折り目の角度 θ と日に当たる面積の比（布団サイズ別）")
    out.append(text(left - 40, 32, "折り目の角度 θ と日に当たる面積", 16, INK, weight="600"))
    out.append(
        text(left - 40, 54, "θ = 0°（長辺を二つ折り）のときの面積を 100% とした比。布団のサイズ（cm）ごと。", 13, INK2)
    )

    # legend
    lx, ly = left - 40, 84
    for (a, b), color in zip(sizes, SERIES):
        label = f"{b}×{a}"
        out.append(
            f'<line x1="{lx}" y1="{ly - 4}" x2="{lx + 22}" y2="{ly - 4}" stroke="{color}" '
            'stroke-width="2" stroke-linecap="round"/>'
        )
        out.append(text(lx + 28, ly, label, 13, INK2))
        lx += 28 + text_w(label, 13) + 26

    # grid + y ticks
    for pct in range(ymin, ymax + 1, 10):
        y = py(pct)
        stroke = AXIS if pct in (ymin, 100) else GRID
        out.append(f'<line x1="{left}" y1="{y:.1f}" x2="{left + pw}" y2="{y:.1f}" stroke="{stroke}" stroke-width="1"/>')
        out.append(text(left - 8, y + 4, f"{pct}%", 12, INK2, "end"))

    # x ticks
    for deg in range(0, 91, 15):
        x = px(deg)
        out.append(f'<line x1="{x:.1f}" y1="{py(ymin):.1f}" x2="{x:.1f}" y2="{py(ymin) + 5:.1f}" stroke="{AXIS}" stroke-width="1"/>')
        out.append(text(x, py(ymin) + 20, f"{deg}°", 12, INK2, "middle"))
    out.append(text(px(0), py(ymin) + 38, "長辺を二つ折り", 12, INK2, "start"))
    out.append(text(px(90), py(ymin) + 38, "短辺を二つ折り", 12, INK2, "end"))
    out.append(text(px(45), py(ymin) + 52, "折り目の角度 θ", 13, INK2, "middle"))

    # curves
    for (a, b), color in zip(sizes, SERIES):
        r = b / a
        pts = " ".join(f"{px(i / 8):.2f},{py(ratio(r, math.radians(i / 8)) * 100):.2f}" for i in range(0, 721))
        out.append(
            f'<polyline points="{pts}" fill="none" stroke="{color}" stroke-width="2" '
            'stroke-linejoin="round" stroke-linecap="round"/>'
        )

    # direct labels at theta = 45 deg (the curves are well separated there)
    for (a, b) in sizes:
        r = b / a
        v = ratio(r, math.pi / 4) * 100
        label = f"{b}×{a}"
        if b == a:
            out.append(text(px(45), py(v) + 20, label, 12, INK, "middle"))
        else:
            out.append(text(px(45), py(v) - 9, label, 12, INK, "middle"))

    out.append("</svg>")
    return "\n".join(out)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "futon_angle_shapes.svg").write_text(fig_shapes(), encoding="utf-8")
    (OUT / "futon_angle_ratio.svg").write_text(fig_ratio(), encoding="utf-8")
    print("written to", OUT)


if __name__ == "__main__":
    main()
