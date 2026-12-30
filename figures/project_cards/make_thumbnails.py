"""Draw the uSort-M and seqviewer project card thumbnails as SVG.

Each has a light and a dark version. They are drawings, not data: the strands,
reads and mismatches are made up. Needs only Python's standard library.

Run:  python make_thumbnails.py --out some_folder
"""
import argparse
import math
from pathlib import Path

S = 152                      # drawn at twice the size of a 76 px card picture
TILE, INK = "#dfeffa", "#34506b"
CYAN, RED, BROWN, PINK, PURPLE = "#17becf", "#d62728", "#8c564b", "#e377c2", "#9467bd"
BLUE, ORANGE, GREEN, OLIVE = "#1f77b4", "#ff7f0e", "#2ca02c", "#bcbd22"      # tab10

# Dark mode: dark tile, and the same tab10 hues lightened so they stay readable
DARK = {TILE: "#1d2935", "#fff": "#33475a", INK: "#d3e1ee",
        ORANGE: "#ff9d4d", CYAN: "#3fd6e6", RED: "#ff6b6b", PURPLE: "#bd9ce6",
        GREEN: "#5fcf5f", BROWN: "#c98f80", PINK: "#f5a3dc", BLUE: "#62b0f0",
        OLIVE: "#dcdd55"}


def svg(title, parts):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}" '
            f'width="{S}" height="{S}" role="img"><title>{title}</title>\n'
            + "\n".join(parts) + "\n</svg>\n")


# --- uSort-M: one DNA strand per well ---------------------------------------
STRAND_LENGTH, STRAND_WIDTH = 27, 5
WELLS = [(ORANGE, -35), (CYAN, 15), (RED, -70), (PURPLE, 55), (GREEN, -15),
         (BROWN, -50), (PINK, 30), (BLUE, -80), (OLIVE, 5)]      # color, angle


def fragment(cx, cy, angle, bend, length, width, color, s_curve=False):
    """One strand centred on (cx, cy). `angle` and `bend` are in degrees;
    bend is the total turn along the strand (split both ways for an S).
    It is built from a centreline of fixed length, so all strands match."""
    n, knots = 240, 6
    step, x, y, pts, heads = length / n, 0.0, 0.0, [], []
    for i in range(n + 1):
        t = i / n
        turn = bend * (0.5 - math.sin(math.pi * t)) if s_curve else bend * (t - 0.5)
        a = math.radians(angle + turn)
        pts.append((x, y))
        heads.append(a)
        x, y = x + step * math.cos(a), y + step * math.sin(a)
    mx = (min(p[0] for p in pts) + max(p[0] for p in pts)) / 2
    my = (min(p[1] for p in pts) + max(p[1] for p in pts)) / 2
    pts = [(px - mx + cx, py - my + cy) for px, py in pts]
    # cubic segments that follow the strand's own direction at every knot
    k, h = n // knots, length / knots / 3
    d = f"M{pts[0][0]:.1f} {pts[0][1]:.1f}"
    for i in range(0, n, k):
        (x1, y1), (x2, y2), a1, a2 = pts[i], pts[i + k], heads[i], heads[i + k]
        c = (x1 + h * math.cos(a1), y1 + h * math.sin(a1),
             x2 - h * math.cos(a2), y2 - h * math.sin(a2), x2, y2)
        d += "C" + " ".join(f"{v:.1f}" for v in c)
    return (f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}" '
            'stroke-linecap="round"/>')


def usortm():
    parts = [f'<rect width="{S}" height="{S}" fill="{TILE}"/>']
    for i, (color, angle) in enumerate(WELLS):
        x, y = 31 + 45 * (i % 3), 31 + 45 * (i // 3)
        s_curve = i % 2 == 0
        parts.append(f'<circle cx="{x}" cy="{y}" r="20" fill="#fff"/>')
        parts.append(fragment(x, y, angle, 100 if s_curve else -110,
                              STRAND_LENGTH, STRAND_WIDTH, color, s_curve))
    return svg("uSort-M", parts)


def darken(drawing):
    """The same drawing with every color swapped for its dark mode one."""
    for light, dark in DARK.items():
        drawing = drawing.replace(f'"{light}"', f'"{dark}"')
    return drawing


# --- seqviewer: reads stacked under a reference -----------------------------
# Marks use matplotlib's tab20c, one shade lighter in dark mode.
LIGHT_READS = dict(tile=TILE, ref=INK, read="#bdbdbd", snp="#3182bd",
                   marks=["#e6550d", "#31a354", "#756bb1"])
DARK_READS = dict(tile=DARK[TILE], ref=DARK[INK], read="#5d6873", snp="#6baed6",
                  marks=["#fd8d3c", "#74c476", "#9e9ac8"])
SNP_X = 86                                 # the column that every read shares
READS = [                                  # start, width, (mismatch position, mark color)
    (14, 120, (110, 0)), (24, 114, (40, 1)), (14, 106, (58, 2)), (34, 100, None),
    (14, 94, (28, 0)), (42, 96, (66, 1)), (20, 108, (108, 2)), (14, 124, (48, 0)),
]


def seqviewer(tile, ref, read, snp, marks):
    def bar(x, y, w, h, color):
        return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{color}"/>'

    parts = [bar(0, 0, S, S, tile), bar(14, 14, 124, 9, ref)]
    for i, (x, w, mismatch) in enumerate(READS):
        y = 30 + 14 * i
        parts += [bar(x, y, w, 10, read), bar(SNP_X, y, 6, 10, snp)]
        if mismatch:
            parts.append(bar(mismatch[0], y, 5, 10, marks[mismatch[1]]))
    return svg("seqviewer", parts)


def main():
    parser = argparse.ArgumentParser(description="Draw the project card thumbnails.")
    parser.add_argument("--out", type=Path, default=Path("."), help="folder for the four files")
    out = parser.parse_args().out
    out.mkdir(parents=True, exist_ok=True)
    for name, drawing in {
        "usortm_thumbnail": usortm(),
        "usortm_thumbnail_dark": darken(usortm()),
        "seqviewer_thumbnail": seqviewer(**LIGHT_READS),
        "seqviewer_thumbnail_dark": seqviewer(**DARK_READS),
    }.items():
        (out / f"{name}.svg").write_text(drawing)


if __name__ == "__main__":
    main()
