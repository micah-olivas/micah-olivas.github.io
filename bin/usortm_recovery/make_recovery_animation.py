"""Animated uSort-M recovery curve for the website, on a transparent background.

Makes the three files behind the uSort-M entry in the papers section:

    usortm_recovery.webp              352 px animation, the thumbnail
    usortm_recovery_large.webp        1280 px animation, the enlarged view
    usortm_recovery_large_still.webp  its first frame, shown while that one loads

They are animated WebPs: a GIF pixel is either solid or fully clear, so its
edges look jagged on a transparent background. In dark mode the site inverts the
picture (filter: invert(1) hue-rotate(180deg)), so one file serves both modes.

The blue curve and 99% interval come from usortm's own simulation
(usortm.simulate.sortm), run with the hAcyP2 parameters from the paper's
Figure 3B. The points are NOT measurements. They are sample data: one more
simulated sort, downsampled (make_sample_points), saved in sample_points.csv.
The picture labels them "(sample)".

To use measured data instead, save it as recovery_points.csv next to this script,
with the columns wells_sorted,percent_recovered. The "(sample)" label then goes
away; the site's own "Sample data" note is preview_note in _bibliography/papers.bib.

Setup and exact versions: see README.md
Run:  PYTHONPATH=usortm/src python make_recovery_animation.py --out some_folder
"""
import argparse
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import font_manager
from matplotlib.colors import to_rgb
from matplotlib.patches import Polygon, Rectangle
from PIL import Image
from scipy.interpolate import PchipInterpolator

from usortm.simulate import sample as steps
from usortm.simulate.sortm import sortm

HERE = Path(__file__).resolve().parent
REAL_CSV = HERE / "recovery_points.csv"
SAMPLE_CSV = HERE / "sample_points.csv"

# --- hAcyP2 experiment (paper, Figure 3B) ---------------------------------
LIB_SIZE = 328
MAX_WELLS = 3072                          # eight 384-well plates
PARAMS = dict(
    skew=2,
    p_incorrect=0.35,                     # off-target variation
    transformation_scale=5250 / LIB_SIZE,
    p_grow=0.67,                          # sorting efficiency
    p_fail=0.025,                         # PCR failure rate
)
N_SIMS = 2000                             # the paper used 100; more = steadier edges

# --- Look -----------------------------------------------------------------
SIZE = 352                                # px, square; the layout below is drawn for this size
LARGE = 1280                              # px, the same picture for the enlarged view
CURVE, POINT, INK = "#5fa4dc", "#e8141e", "#20323f"
BAND, BAND_ALPHA = "#5fa4dc", 0.38        # see-through, so it stays soft on light and dark pages
SIM_LABEL = "#1b6fb3"                     # darker than the curve, so the word stays readable
RING = "#ffffff"                          # edge around each point; turns black once inverted
PLATE = dict(skirt="#d5dfe6", top="#fcfdfd", empty="#dbe3e8")
WELL_COLORS = np.array(plt.get_cmap("tab10").colors)
EMPTY_SHARE = 0.10                        # wells left empty in the plate drawing only
PLATE_SEED = 3                            # shuffles the colors and the empty wells
POINT_AREA = 115
RING_WIDTH = 1.7
MAX_POINTS = 12                           # evenly spaced along the curve, so they stay apart
Y_MAX = 118                               # above 100% to leave room for the legend
WEBP = dict(quality=80, alpha_quality=40, method=6, kmin=999, kmax=1000)    # small file

# --- Timing ---------------------------------------------------------------
FRAME_MS = 40
HOLD_MS, FADE_MS, CURVE_MS, POINTS_MS = 2040, 640, 2000, 4800
BAND_LAG = 0.45                           # how far behind the line the band is fully open
POP_WELLS = 230                           # how far the sweep travels while a point grows in


def ease(t):
    """0 to 1 with a gentle start and stop."""
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def simulate_recovery():
    """Median and 99% interval of percent recovered, from usortm."""
    wells = np.r_[np.geomspace(24, 768, 9), np.linspace(1024, MAX_WELLS, 9)].astype(int)
    rows = [(0, 0, 0)]
    for w in wells:
        found = sortm(n_sims=N_SIMS, lib_size=LIB_SIZE, fold_sampling=w / LIB_SIZE,
                      seed=0, **PARAMS)
        rows.append(np.percentile(100 * found / LIB_SIZE, [0.5, 50, 99.5]))
    x = np.linspace(0, MAX_WELLS, 400)
    # Smooth line through the simulated depths; it never overshoots them.
    return x, *PchipInterpolator(np.r_[0, wells], np.array(rows))(x).T


def make_sample_points(n_points=36, seed=7):
    """MADE-UP DATA: simulate one full sort, then downsample its wells."""
    pool = steps.generate_pool(LIB_SIZE, PARAMS["skew"], seed)
    pool = steps.assemble(pool, PARAMS["p_incorrect"])
    clones = steps.transform(pool, PARAMS["transformation_scale"], seed)
    grown = steps.sort(clones, MAX_WELLS / LIB_SIZE, PARAMS["p_grow"], seed)
    counts = steps.run_PCR(grown, PARAMS["p_fail"], seed)[:-1]    # drop off-target

    # One entry per well: a library member's index, or -1 for nothing usable.
    plate = np.full(MAX_WELLS, -1)
    plate[:counts.sum()] = np.repeat(np.arange(LIB_SIZE), counts)

    rng = np.random.default_rng(seed)
    wells = np.linspace(MAX_WELLS / n_points, MAX_WELLS, n_points).astype(int)
    percent = []
    for w in wells:
        picked = rng.choice(plate, size=w, replace=False)
        percent.append(100 * len(np.unique(picked[picked >= 0])) / LIB_SIZE)
    np.savetxt(SAMPLE_CSV, np.c_[wells, percent], delimiter=",", fmt=["%d", "%.2f"],
               header="wells_sorted,percent_recovered", comments="")


def load_points():
    """Return (wells, percent, is_sample), sorted by wells."""
    is_sample = not REAL_CSV.exists()
    if is_sample and not SAMPLE_CSV.exists():
        make_sample_points()
    data = np.genfromtxt(SAMPLE_CSV if is_sample else REAL_CSV, delimiter=",", names=True)
    data = data[np.argsort(data["wells_sorted"])]
    return data["wells_sorted"], data["percent_recovered"], is_sample


def along(x, mid):
    """Distance along the drawn curve, from 0 to 1."""
    d = np.hypot(np.gradient(x / MAX_WELLS), np.gradient(mid / Y_MAX)).cumsum()
    return (d - d[0]) / (d[-1] - d[0])


def spread_out(x, mid, px):
    """Pick up to MAX_POINTS by position only (never by how well they fit)."""
    if len(px) <= MAX_POINTS:
        return np.arange(len(px))
    where = np.interp(px, x, along(x, mid))
    targets = np.linspace(where[0], where[-1], MAX_POINTS)
    return np.unique([np.abs(where - t).argmin() for t in targets])


class Picture:
    """The figure, drawn once; frame() updates only what moves."""

    def __init__(self, sim, points, pixels, oversample=1):
        x, low, mid, high = sim
        self.pixels = pixels
        self.px, self.py, is_sample = points
        keep = spread_out(x, mid, self.px)
        self.px, self.py = self.px[keep], self.py[keep]
        # oversample=2 draws at twice the size, then shrinks, so motion isn't tied to whole pixels.
        self.fig = plt.figure(figsize=(SIZE / 100, SIZE / 100),
                              dpi=100 * pixels * oversample / SIZE, facecolor="none")

        ax = self.fig.add_axes([0.115, 0.118, 0.875, 0.872], facecolor="none")
        ax.set(xlim=(0, MAX_WELLS * 1.02), ylim=(0, Y_MAX), xticks=[], yticks=[])
        ax.spines[["top", "right"]].set_visible(False)
        ax.spines[["left", "bottom"]].set(color=INK, linewidth=2)
        ax.set_xlabel("clones sorted", color=INK, fontsize=22, labelpad=4)
        ax.set_ylabel("% recovered", color=INK, fontsize=22, labelpad=4)

        # Simulated curve: frame() draws the line on and opens the band behind it
        self.sim = sim
        self.path = along(x, mid)
        self.band = ax.fill_between(x, low, high, color=BAND, alpha=BAND_ALPHA, lw=0)
        self.line, = ax.plot(x, mid, color=CURVE, lw=3, solid_capstyle="round")
        self.dots = ax.scatter(self.px, self.py, color=POINT, edgecolor=RING,
                               lw=RING_WIDTH, zorder=3, clip_on=False)

        # Labels, each in the color it explains
        text = dict(transform=ax.transAxes, fontsize=20, va="center", ha="left")
        self.sim_label = [
            ax.text(0.145, 0.945, "simulated", color=SIM_LABEL, **text),
            ax.add_patch(Rectangle((0.04, 0.915), 0.075, 0.055, transform=ax.transAxes,
                                   color=BAND, lw=0)),
            ax.plot([0.04, 0.115], [0.9425, 0.9425], transform=ax.transAxes,
                    color=CURVE, lw=3, solid_capstyle="butt")[0],
        ]
        self.actual_label = [
            ax.text(0.145, 0.845, "actual", color=POINT, **text),
            ax.scatter([0.0775], [0.8425], transform=ax.transAxes, s=POINT_AREA, color=POINT, lw=0),
        ]
        if is_sample:
            self.actual_label.append(
                ax.text(0.415, 0.838, "(sample)", color=INK, **{**text, "fontsize": 12}))

        self.draw_plate()

    def draw_plate(self):
        """A simple 96-well plate, with the proportions of a real one (in mm)."""
        width, height = 127.76, 85.48                   # standard plate footprint
        box_width = 0.575
        plate = self.fig.add_axes([0.418, 0.139, box_width, box_width * height / width])
        plate.set(xlim=(0, width), ylim=(height, 0))
        plate.axis("off")

        def slab(inset, notch, **style):
            """Rectangle with the two left corners cut off, like a real plate."""
            l, t, r, b = inset, inset, width - inset, height - inset
            plate.add_patch(Polygon(
                [(l + notch, t), (r, t), (r, b), (l + notch, b), (l, b - notch), (l, t + notch)],
                joinstyle="round", clip_on=False, **style))

        slab(1.5, 8, fc=PLATE["skirt"], ec=INK, lw=1.7)
        slab(5.5, 6, fc=PLATE["top"], ec="none")

        row, col = np.divmod(np.arange(96), 12)         # left to right, row by row, from A1
        x, y = 14.38 + 9 * col, 11.24 + 9 * row         # standard well positions
        points_per_mm = box_width * SIZE / 100 * 72 / width
        area = (7.4 * points_per_mm) ** 2

        # Random colors, with a few wells left empty (doesn't affect the curve)
        rng = np.random.default_rng(PLATE_SEED)
        colors = WELL_COLORS[rng.integers(len(WELL_COLORS), size=96)]
        self.grew = rng.permutation(96) < round(96 * (1 - EMPTY_SHARE))
        plate.scatter(x, y, s=area, color=PLATE["empty"], lw=0)
        self.liquid = plate.scatter(x, y, s=area, color=colors, lw=0)

    def frame(self, curve, data):
        """One frame; curve and data each run from 0 (nothing yet) to 1 (all shown)."""
        # The pen moves at an even pace along the line, and the band opens in its wake
        x, low, mid, high = self.sim
        pen = ease(curve) * (1 + BAND_LAG)
        tip = np.interp(min(pen, 1), self.path, x)
        drawn = np.append(x[x < tip], tip)
        self.line.set_data(drawn, np.interp(drawn, x, mid))
        self.line.set_visible(curve > 0)
        opened = ease((pen - self.path) / BAND_LAG)
        self.band.set_data(x, mid + opened * (low - mid), mid + opened * (high - mid))
        word, swatch, stroke = self.sim_label
        for artist, solid in ((word, 1), (swatch, BAND_ALPHA), (stroke, 1)):
            artist.set_alpha(solid * ease(4 * curve))
        for artist in self.actual_label:
            artist.set_alpha(ease(8 * data))

        # Each point grows in as the sweep passes it
        sweep = ease(data) * (MAX_WELLS + POP_WELLS)
        grown = ease((sweep - self.px) / POP_WELLS)
        self.dots.set_sizes(POINT_AREA * grown ** 2)
        self.dots.set_linewidths(RING_WIDTH * grown)

        # The plate fills in step with the clones sorted; wells fade in as it passes
        reached = (96 + 3) * np.clip(sweep / (MAX_WELLS + POP_WELLS), 0, 1)
        self.liquid.set_alpha(self.grew * ease((reached - np.arange(96)) / 3))

        self.fig.canvas.draw()
        big = Image.fromarray(np.asarray(self.fig.canvas.buffer_rgba()).copy())
        size = (self.pixels, self.pixels)
        return big if big.size == size else big.resize(size, Image.Resampling.LANCZOS)


def timeline(ms):
    """Evenly spaced steps from just above 0 to 1, one per frame."""
    n = round(ms / FRAME_MS)
    return np.arange(1, n + 1) / n


def fade(start, end, t):
    """Blend two see-through pictures, weighting each color by how solid it is."""
    a, b = (np.asarray(im.convert("RGBa"), dtype=float) for im in (start, end))
    mixed = (a + t * (b - a)).round().astype(np.uint8)
    return Image.frombytes("RGBa", start.size, mixed.tobytes()).convert("RGBA")


def animate(picture):
    """All frames, and how long each one shows (ms)."""
    # Open on the finished picture, fade to the empty axes, then redraw it.
    done, empty = picture.frame(1, 1), picture.frame(0, 0)
    frames = [done]
    frames += [fade(done, empty, ease(t)) for t in timeline(FADE_MS)]
    frames += [picture.frame(t, 0) for t in timeline(CURVE_MS)]
    frames += [picture.frame(1, t) for t in timeline(POINTS_MS)]
    return frames, [HOLD_MS] + [FRAME_MS] * (len(frames) - 1)


def main():
    parser = argparse.ArgumentParser(description="Make the uSort-M recovery animation.")
    parser.add_argument("--out", type=Path, default=Path("."), help="folder for the three files")
    out = parser.parse_args().out
    out.mkdir(parents=True, exist_ok=True)

    installed = font_manager.get_font_names()
    plt.rcParams["font.family"] = next(
        f for f in ("Arial", "Liberation Sans", "DejaVu Sans") if f in installed)
    points = load_points()
    sim = simulate_recovery()
    print("points:", "SAMPLE DATA" if points[2] else REAL_CSV.name)

    for name, pixels, oversample in (("usortm_recovery", SIZE, 2),
                                     ("usortm_recovery_large", LARGE, 1)):
        frames, durations = animate(Picture(sim, points, pixels, oversample))
        path = out / f"{name}.webp"
        frames[0].save(path, save_all=True, append_images=frames[1:], duration=durations,
                       loop=0, background=(0, 0, 0, 0), **WEBP)
        print(f"{path}: {path.stat().st_size / 1024:.0f} KB, {sum(durations) / 1000:.1f} s")

    still = out / "usortm_recovery_large_still.webp"
    frames[0].save(still, lossless=True, quality=100, method=6)
    print(f"{still}: {still.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
