# ============================================================
# visualizer.py
# ============================================================
# PURPOSE : Contains ONLY visualization functions.
#           No DP logic here — that lives in daa_core.py
#
# FUNCTIONS (original):
#   draw_seam_on_image(image, seam)
#   show_energy_map(energy, path)
#   show_dp_table(dp_table, seam, path)
#   show_dp_annotated(energy, dp_table, seam, path)
#   show_seam_on_image(image, seam, path)
#   show_step_panel(...)           ← updated for adaptive mode
#   show_summary_strip(snapshots)  ← updated (no direction param)
#   show_comparison(orig, carved)
#   create_animation(frames)
#
# FUNCTIONS (new):
#   show_direction_log(direction_log, path)
#       → Color-coded timeline + pie chart of V vs H choices
#   show_time_complexity_graph(n, times, W, H, path)
#       → Brute Force O(W·3^H) vs Seam Carving O(n·W·H) + measured runtime
#
# ADAPTIVE UPDATES:
#   show_step_panel now accepts direction, cost_v, cost_h.
#   Panel 6 shows the direction decision bar chart.
#   Labels note when the working image is rotated (horizontal mode).
#   Dimensional mismatch between working and natural orientation
#   is handled safely — no crashes regardless of seam direction.
# ============================================================

import cv2
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.colors import LinearSegmentedColormap
from PIL import Image
import os


# ────────────────────────────────────────────────────────────
# COLOUR THEMES
# ────────────────────────────────────────────────────────────

BG      = "#0d0d1a"
TITLE_C = "#e8eeff"
LABEL_C = "#99aacc"
GRID_C  = "#1e2a3a"

# Energy heatmap: dark-blue → cyan → yellow → red → white
ENERGY_CMAP = LinearSegmentedColormap.from_list(
    "energy_map",
    ["#000022", "#002299", "#00aaff", "#ffcc00", "#ff3300", "#ffffff"]
)

# DP table heatmap: dark → blue → green → yellow → red
DP_CMAP = LinearSegmentedColormap.from_list(
    "dp_table",
    ["#050510", "#0000ff", "#00cc88", "#ffff00", "#ff0000"]
)

# Direction colours
V_COLOR = "#00ffaa"   # vertical seam → green-cyan
H_COLOR = "#ffaa00"   # horizontal seam → amber


# ────────────────────────────────────────────────────────────
# UTILITY HELPERS
# ────────────────────────────────────────────────────────────

def bgr_to_rgb(image):
    """Convert OpenCV BGR image to matplotlib RGB."""
    return cv2.cvtColor(image, cv2.COLOR_BGR2RGB)


def style_axes(ax, title):
    """Apply consistent dark theme to a matplotlib axis."""
    ax.set_title(title, color=LABEL_C, fontsize=10,
                 fontweight="bold", pad=6)
    ax.set_facecolor(BG)
    ax.tick_params(colors=GRID_C, labelsize=7)
    for spine in ax.spines.values():
        spine.set_edgecolor(GRID_C)


def draw_seam_on_image(image, seam):
    """
    Return a COPY of image with the seam pixels coloured RED.
    Safe to call regardless of image orientation.

    Args:
        image : BGR image, shape (H, W, 3)
        seam  : int array, shape (H,)
    Returns:
        highlighted : BGR image with red seam, shape (H, W, 3)
    """
    highlighted = image.copy()
    H = image.shape[0]
    for i in range(H):
        j = seam[i]
        highlighted[i, j] = [0, 0, 255]        # bright red
        if j > 0:
            highlighted[i, j - 1] = [0, 0, 160]  # dark red border
    return highlighted


# ────────────────────────────────────────────────────────────
# INDIVIDUAL VISUALIZATION FUNCTIONS
# ────────────────────────────────────────────────────────────

def show_energy_map(energy, save_path):
    """
    Save the energy map as a colour heatmap.
    Bright = high energy (keep). Dark = low energy (remove).
    """
    fig, ax = plt.subplots(figsize=(8, 5))
    fig.patch.set_facecolor(BG)

    im = ax.imshow(energy, cmap=ENERGY_CMAP, aspect="auto")
    cbar = plt.colorbar(im, ax=ax, fraction=0.035, pad=0.02)
    cbar.ax.yaxis.set_tick_params(color=LABEL_C, labelcolor=LABEL_C)

    ax.text(0.02, 0.97,
            "Bright = high energy (edges to KEEP)\n"
            "Dark   = low energy  (safe to REMOVE)",
            transform=ax.transAxes, va="top", fontsize=8,
            color="#ffdd88",
            bbox=dict(facecolor="#00000080", pad=3, edgecolor="none"))

    style_axes(ax, "Energy Map  —  Sobel Gradient Magnitude")
    fig.suptitle("STEP 1 of Seam Carving: Compute Energy Map",
                 color=TITLE_C, fontsize=12, fontweight="bold")

    plt.tight_layout()
    plt.savefig(save_path, dpi=120, bbox_inches="tight", facecolor=BG)
    plt.close(fig)
    print(f"  [Saved] {save_path}")


def show_dp_table(dp_table, seam, save_path):
    """
    Save the DP cumulative cost table with the optimal seam overlaid.
    """
    fig, ax = plt.subplots(figsize=(8, 5))
    fig.patch.set_facecolor(BG)

    im = ax.imshow(dp_table, cmap=DP_CMAP, aspect="auto")
    cbar = plt.colorbar(im, ax=ax, fraction=0.035, pad=0.02)
    cbar.ax.yaxis.set_tick_params(color=LABEL_C, labelcolor=LABEL_C)

    H = dp_table.shape[0]
    ax.plot(seam, np.arange(H),
            color="white", linewidth=1.5, alpha=0.9, label="Optimal Seam Path")
    ax.legend(fontsize=8, facecolor="#222244", labelcolor="white", framealpha=0.8)

    ax.text(0.02, 0.97,
            "M[i,j] = energy[i,j]\n"
            "       + min(M[i-1,j-1], M[i-1,j], M[i-1,j+1])",
            transform=ax.transAxes, va="top", fontsize=8,
            color="#aaffcc",
            bbox=dict(facecolor="#00000080", pad=3, edgecolor="none"))

    style_axes(ax, "DP Cumulative Cost Table  M[i,j]")
    fig.suptitle("STEP 2 of Seam Carving: Build DP Table + Find Seam",
                 color=TITLE_C, fontsize=12, fontweight="bold")

    plt.tight_layout()
    plt.savefig(save_path, dpi=120, bbox_inches="tight", facecolor=BG)
    plt.close(fig)
    print(f"  [Saved] {save_path}")


def show_dp_annotated(energy, dp_table, seam, save_path):
    """
    Show numeric values inside cells for both energy and DP table.
    Perfect for viva explanation of the recurrence relation.
    Shows top-left corner (up to 8×10) so numbers are readable.
    """
    rows = min(8,  energy.shape[0])
    cols = min(10, energy.shape[1])

    fig, axes = plt.subplots(1, 2, figsize=(15, 5))
    fig.patch.set_facecolor(BG)

    panels = [
        (energy[:rows, :cols],   "Energy Map — Cell Values",  ENERGY_CMAP),
        (dp_table[:rows, :cols], "DP Table   — Cell Values",  DP_CMAP),
    ]

    for ax, (data, title, cmap) in zip(axes, panels):
        ax.imshow(data, cmap=cmap, aspect="auto")
        style_axes(ax, title)

        vmax = data.max() if data.max() > 0 else 1.0
        for i in range(rows):
            for j in range(cols):
                value      = data[i, j]
                brightness = value / vmax
                text_colour = "white" if brightness < 0.6 else "black"
                on_seam     = (j == seam[i]) if i < len(seam) else False

                ax.text(j, i, f"{value:.0f}",
                        ha="center", va="center", fontsize=7,
                        color="#ff4444" if on_seam else text_colour,
                        fontweight="bold" if on_seam else "normal")

    fig.suptitle(
        "DP Table — Annotated Numbers  |  Red = Optimal Seam Cells\n"
        "Showing top-left corner only (full table follows same pattern)",
        color=TITLE_C, fontsize=12, fontweight="bold"
    )
    plt.tight_layout()
    plt.savefig(save_path, dpi=120, bbox_inches="tight", facecolor=BG)
    plt.close(fig)
    print(f"  [Saved] {save_path}")


def show_seam_on_image(image, seam, save_path):
    """
    Show original image beside version with minimum-energy seam in RED.
    """
    highlighted = draw_seam_on_image(image, seam)

    fig, axes = plt.subplots(1, 2, figsize=(12, 5))
    fig.patch.set_facecolor(BG)

    axes[0].imshow(bgr_to_rgb(image))
    style_axes(axes[0], "Original Image")

    axes[1].imshow(bgr_to_rgb(highlighted))
    style_axes(axes[1], "Minimum-Energy Seam  (RED line)")

    fig.suptitle("STEP 3: Backtrack and Highlight the Optimal Seam",
                 color=TITLE_C, fontsize=12, fontweight="bold")

    plt.tight_layout()
    plt.savefig(save_path, dpi=120, bbox_inches="tight", facecolor=BG)
    plt.close(fig)
    print(f"  [Saved] {save_path}")


# ────────────────────────────────────────────────────────────
# 6-PANEL STEP VISUALIZATION  (updated for adaptive mode)
# ────────────────────────────────────────────────────────────

def show_step_panel(step, current, energy, dp_table, seam,
                    hl_work, carved_work, carved,
                    direction, cost_v, cost_h, save_path):
    """
    Save a 2×3 panel showing ALL stages of one adaptive seam removal.

    Layout:
      [① Original (natural)]   [② Energy (working)]   [③ DP Table (working)]
      [④ Seam    (working)]    [⑤ After  (natural)]   [⑥ Direction Decision]

    NOTES ON ORIENTATIONS:
      "natural"  = original image orientation (always displayed as-is)
      "working"  = may be rotated 90° CW when direction == 'horizontal'
                   Labels clearly state when this rotation is active.
      No crashes: energy / dp_table / seam are all from the same
      working image, so dimensions always match internally.

    Args:
        step       : iteration number
        current    : BGR image before removal  (natural orientation)
        energy     : energy map               (working orientation)
        dp_table   : DP cost table            (working orientation)
        seam       : seam path int array      (working orientation)
        hl_work    : seam-highlighted image   (working orientation)
        carved_work: image after removal      (working orientation)
        carved     : image after removal      (natural orientation)
        direction  : 'vertical' or 'horizontal'
        cost_v     : float — min cost for vertical seam
        cost_h     : float — min cost for horizontal seam
        save_path  : output file path
    """
    fig, axes = plt.subplots(2, 3, figsize=(17, 10))
    fig.patch.set_facecolor(BG)

    H_work  = energy.shape[0]
    is_h    = (direction == 'horizontal')
    rot_note = "  [rotated 90°]" if is_h else ""
    dir_col  = H_COLOR if is_h else V_COLOR

    # ── Panel ①: Original image (natural orientation) ────────
    axes[0, 0].imshow(bgr_to_rgb(current))
    axes[0, 0].set_xlabel(
        f"Size: {current.shape[1]} × {current.shape[0]}",
        color=LABEL_C, fontsize=8)
    style_axes(axes[0, 0], "① Original Image")

    # ── Panel ②: Energy Map (working orientation) ─────────────
    im2 = axes[0, 1].imshow(energy, cmap=ENERGY_CMAP, aspect="auto")
    plt.colorbar(im2, ax=axes[0, 1], fraction=0.03, pad=0.02)
    axes[0, 1].text(
        0.02, 0.97,
        f"Bright = important pixel{rot_note}",
        transform=axes[0, 1].transAxes, va="top", fontsize=7,
        color="#ffdd88",
        bbox=dict(facecolor="#00000080", pad=2, edgecolor="none"))
    style_axes(axes[0, 1], f"② Energy Map{rot_note}")

    # ── Panel ③: DP Table (working orientation) + seam ────────
    im3 = axes[0, 2].imshow(dp_table, cmap=DP_CMAP, aspect="auto")
    plt.colorbar(im3, ax=axes[0, 2], fraction=0.03, pad=0.02)
    axes[0, 2].plot(seam, np.arange(H_work),
                    color="white", lw=1.3, label="Seam path")
    axes[0, 2].legend(fontsize=7, facecolor="#222244",
                      labelcolor="white", framealpha=0.8)
    axes[0, 2].text(
        0.02, 0.97,
        "M[i,j] = E[i,j]\n+ min(M[i-1,j±1])",
        transform=axes[0, 2].transAxes, va="top", fontsize=7,
        color="#aaffcc",
        bbox=dict(facecolor="#00000080", pad=2, edgecolor="none"))
    style_axes(axes[0, 2], f"③ DP Cost Table + Seam{rot_note}")

    # ── Panel ④: Seam highlighted (working orientation) ────────
    axes[1, 0].imshow(bgr_to_rgb(hl_work))
    style_axes(axes[1, 0], f"④ Minimum-Energy Seam (RED){rot_note}")

    # ── Panel ⑤: After removal (natural orientation) ───────────
    axes[1, 1].imshow(bgr_to_rgb(carved))
    dim_removed = "col" if not is_h else "row"
    axes[1, 1].set_xlabel(
        f"Size: {carved.shape[1]} × {carved.shape[0]}  (–1 {dim_removed})",
        color=LABEL_C, fontsize=8)
    style_axes(axes[1, 1], "⑤ Image After Seam Removed")

    # ── Panel ⑥: Direction Decision ────────────────────────────
    ax6 = axes[1, 2]
    ax6.set_facecolor("#08080f")

    bar_colors = [
        V_COLOR if not is_h else "#1a3322",   # vertical bar
        H_COLOR if is_h     else "#332200",   # horizontal bar
    ]
    bars = ax6.bar(
        ["Vertical\nseam", "Horizontal\nseam"],
        [cost_v, cost_h],
        color=bar_colors,
        edgecolor="white", linewidth=0.8,
        width=0.5
    )

    # Star / arrow marker on the chosen bar
    chosen_idx = 0 if not is_h else 1
    chosen_val = cost_v if not is_h else cost_h
    ax6.annotate(
        f"  ← CHOSEN\n  {direction.upper()}",
        xy=(chosen_idx, chosen_val),
        xytext=(chosen_idx + (0.35 if chosen_idx == 0 else -0.35),
                chosen_val * 0.85),
        color=dir_col, fontsize=8, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=dir_col, lw=1.5),
    )

    ax6.set_ylabel("Min Cumulative Cost", color=LABEL_C, fontsize=8)
    ax6.tick_params(colors=LABEL_C, labelsize=8)
    ax6.grid(axis='y', color=GRID_C, lw=0.5, ls="--")
    for sp in ax6.spines.values():
        sp.set_edgecolor(GRID_C)

    # Cost ratio annotation
    ratio = (cost_h / cost_v) if cost_v > 0 else 1.0
    ax6.text(
        0.98, 0.98,
        f"V / H ratio: {1/ratio:.2f}" if is_h else f"V / H ratio: {ratio:.2f}",
        transform=ax6.transAxes, va="top", ha="right", fontsize=7,
        color="#cccccc",
        bbox=dict(facecolor="#00000080", pad=2, edgecolor="none"))

    style_axes(ax6, "⑥ Adaptive Direction Decision")

    # ── Overall title ──────────────────────────────────────────
    fig.suptitle(
        f"Seam Carving — Step {step}  │  "
        f"Direction: {direction.upper()}  │  "
        f"{current.shape[1]}×{current.shape[0]}  →  "
        f"{carved.shape[1]}×{carved.shape[0]}",
        color=dir_col, fontsize=13, fontweight="bold", y=0.99
    )

    plt.tight_layout(rect=[0, 0, 1, 0.97])
    plt.savefig(save_path, dpi=110, bbox_inches="tight", facecolor=BG)
    plt.close(fig)
    print(f"  [Saved] {save_path}")


# ────────────────────────────────────────────────────────────
# SUMMARY VISUALS
# ────────────────────────────────────────────────────────────

def show_summary_strip(snapshots, save_path):
    """
    Show the image at several checkpoints in one horizontal strip.
    Works correctly even when adaptive mode shrinks both dimensions.

    Args:
        snapshots : list of (step_number, BGR_image) tuples
        save_path : output file path
    """
    n = len(snapshots)
    fig, axes = plt.subplots(1, n, figsize=(4 * n, 4))
    if n == 1:
        axes = [axes]
    fig.patch.set_facecolor(BG)

    for ax, (step_i, snap) in zip(axes, snapshots):
        ax.imshow(bgr_to_rgb(snap))
        label = "Start" if step_i == 0 else f"–{step_i} seams"
        ax.set_title(
            f"{label}\n{snap.shape[1]}×{snap.shape[0]}",
            color=LABEL_C, fontsize=9, fontweight="bold")
        ax.set_facecolor(BG)
        for sp in ax.spines.values():
            sp.set_edgecolor(GRID_C)

    fig.suptitle(
        "Progressive Reduction via Adaptive Seam Carving",
        color=TITLE_C, fontsize=13, fontweight="bold"
    )
    plt.tight_layout()
    plt.savefig(save_path, dpi=110, bbox_inches="tight", facecolor=BG)
    plt.close(fig)
    print(f"  [Saved] {save_path}")


def show_comparison(original, carved, n_seams, save_path):
    """
    Side-by-side comparison:
      Original  |  Seam Carved  |  Naive (linear) Resize

    Naive resize is forced to the SAME final dimensions as the
    seam-carved result — valid even when both width and height changed.

    Args:
        original  : BGR original image
        carved    : BGR seam-carved result  (possibly smaller in both dims)
        n_seams   : total seams removed
        save_path : output file path
    """
    # Naive resize: squish to same final size — the "bad" way
    naive = cv2.resize(
        original,
        (carved.shape[1], carved.shape[0]),   # (W, H) — handles both dims
        interpolation=cv2.INTER_LINEAR
    )

    fig, axes = plt.subplots(1, 3, figsize=(15, 5))
    fig.patch.set_facecolor(BG)

    panels = [
        (original,
         f"Original\n{original.shape[1]}×{original.shape[0]}"),
        (carved,
         f"Seam Carved  (–{n_seams} seams)\n"
         f"{carved.shape[1]}×{carved.shape[0]}\n"
         f"Content preserved ✓"),
        (naive,
         f"Naive Resize  (same target)\n"
         f"{naive.shape[1]}×{naive.shape[0]}\n"
         f"Everything squished ✗"),
    ]

    for ax, (img, title) in zip(axes, panels):
        ax.imshow(bgr_to_rgb(img))
        ax.set_title(title, color=LABEL_C, fontsize=10, fontweight="bold")
        ax.set_facecolor(BG)
        for sp in ax.spines.values():
            sp.set_edgecolor(GRID_C)

    fig.suptitle(
        "Seam Carving vs Naive Resizing — Content Preservation Comparison",
        color=TITLE_C, fontsize=13, fontweight="bold"
    )
    plt.tight_layout()
    plt.savefig(save_path, dpi=120, bbox_inches="tight", facecolor=BG)
    plt.close(fig)
    print(f"  [Saved] {save_path}")


def create_animation(frames, save_path):
    """
    Create an animated GIF from BGR image frames.
    All frames must be in natural (display) orientation.

    Args:
        frames    : list of BGR numpy arrays
        save_path : output .gif path
    """
    pil_frames = [Image.fromarray(bgr_to_rgb(f)) for f in frames]
    pil_frames[0].save(
        save_path,
        save_all=True,
        append_images=pil_frames[1:],
        duration=120,
        loop=0
    )
    print(f"  [Saved] {save_path}")


# ────────────────────────────────────────────────────────────
# NEW: DIRECTION LOG VISUALIZATION
# ────────────────────────────────────────────────────────────

def show_direction_log(direction_log, save_path):
    """
    Visualize the adaptive direction choice at every step.

    Two panels:
      Left  — Color-coded step-by-step timeline
               Green = Vertical, Amber = Horizontal
      Right — Pie chart showing overall V vs H distribution

    Args:
        direction_log : list of 'vertical'/'horizontal' strings
        save_path     : output file path
    """
    n       = len(direction_log)
    v_count = direction_log.count('vertical')
    h_count = direction_log.count('horizontal')

    fig, axes = plt.subplots(1, 2, figsize=(14, 4))
    fig.patch.set_facecolor(BG)

    # ── Panel 1: Step timeline ────────────────────────────────
    ax1 = axes[0]
    ax1.set_facecolor("#08080f")

    colors = [V_COLOR if d == 'vertical' else H_COLOR
              for d in direction_log]

    ax1.bar(np.arange(1, n + 1), np.ones(n),
            color=colors, edgecolor="none", width=1.0)
    ax1.set_yticks([])
    ax1.set_xlabel("Iteration Step", color=LABEL_C, fontsize=9)
    ax1.set_xlim(0.5, n + 0.5)
    ax1.set_ylim(0, 1.2)

    # Run-length segments (group consecutive same-direction steps)
    prev, start = direction_log[0], 0
    for k in range(1, n + 1):
        cur = direction_log[k] if k < n else None
        if cur != prev:
            mid = (start + k - 1) / 2 + 1
            ax1.text(mid, 1.05, prev[0].upper(),
                     ha='center', va='bottom', fontsize=6,
                     color=V_COLOR if prev == 'vertical' else H_COLOR)
            start = k
            prev  = cur

    legend_elements = [
        mpatches.Patch(facecolor=V_COLOR, label=f"Vertical   ({v_count} steps)"),
        mpatches.Patch(facecolor=H_COLOR, label=f"Horizontal ({h_count} steps)"),
    ]
    ax1.legend(handles=legend_elements, fontsize=9,
               facecolor="#222244", labelcolor="white", framealpha=0.9,
               loc="upper right")
    ax1.grid(axis='x', color=GRID_C, lw=0.5, ls="--")
    for sp in ax1.spines.values():
        sp.set_edgecolor(GRID_C)
    style_axes(ax1, "Adaptive Direction Choice — Per Step Timeline")

    # ── Panel 2: Pie chart ────────────────────────────────────
    ax2 = axes[1]
    ax2.set_facecolor(BG)

    pie_data   = []
    pie_labels = []
    pie_colors = []
    if v_count > 0:
        pie_data.append(v_count);   pie_labels.append("Vertical");   pie_colors.append(V_COLOR)
    if h_count > 0:
        pie_data.append(h_count);   pie_labels.append("Horizontal"); pie_colors.append(H_COLOR)

    if pie_data:
        wedges, texts, autotexts = ax2.pie(
            pie_data, labels=pie_labels, colors=pie_colors,
            autopct="%1.0f%%", startangle=90,
            textprops=dict(color=LABEL_C, fontsize=11),
            wedgeprops=dict(edgecolor="#0d0d1a", linewidth=2)
        )
        for at in autotexts:
            at.set_color("black")
            at.set_fontweight("bold")
            at.set_fontsize(12)

    style_axes(ax2, "Direction Distribution")

    fig.suptitle(
        f"Adaptive Seam Direction Log  —  {n} Total Seams  "
        f"(V={v_count},  H={h_count})",
        color=TITLE_C, fontsize=13, fontweight="bold"
    )
    plt.tight_layout()
    plt.savefig(save_path, dpi=120, bbox_inches="tight", facecolor=BG)
    plt.close(fig)
    print(f"  [Saved] {save_path}")


# ────────────────────────────────────────────────────────────
# UPDATED: TIME COMPLEXITY GRAPH
# Compares Brute Force O(W·3^H)  vs  Seam Carving O(n·W·H)
# ────────────────────────────────────────────────────────────

def show_time_complexity_graph(n_seams, step_times, orig_w, orig_h, save_path):
    """
    Two-panel time complexity visualization.

    Panel ①  — Theoretical O-notation curves (log-scale y-axis)
        • Brute Force   : O(W · 3^H)    — exponential in H
          Tries ALL possible seam paths through the image.
          For each row, every pixel has up to 3 continuations →
          total paths ≈ 3^H, multiplied by W starting columns.
        • Seam Carving  : O(n · W · H)  — linear in n, W, and H
          DP fills an H×W table once per seam (O(W·H)),
          repeated n times → O(n·W·H) total.

        X-axis = image height H (1 … orig_h)
        The exponential curve rockets away while DP stays flat →
        visually shows WHY DP is the right approach.

    Panel ②  — Measured runtime from this actual run
        • Bar chart: per-step time
        • Orange line: cumulative time (secondary axis)
        • Dashed pink line: moving average (smoothed trend)

    Args:
        n_seams    : int   — number of seams removed
        step_times : list  — per-step wall-clock time in seconds
        orig_w     : int   — original image width  (W)
        orig_h     : int   — original image height (H)
        save_path  : str   — output file path
    """
    fig, axes = plt.subplots(1, 2, figsize=(15, 5))
    fig.patch.set_facecolor(BG)

    # ── Panel ①: Theoretical Complexity — Brute Force vs Seam Carving ──
    ax1 = axes[0]
    ax1.set_facecolor("#08080f")

    # X-axis: image height from 1 up to orig_h
    # Cap at 50 so the exponential curve is still renderable
    H_plot_max = min(orig_h, 50)
    H_range    = np.arange(1, H_plot_max + 1, dtype=np.float64)
    W          = float(orig_w)

    # ── Brute Force: O(W · 3^H) ──────────────────────────────
    # Enumerate ALL possible seam paths (exponential blow-up)
    # 3^H paths × W starting columns
    bf_cost = W * np.power(3.0, H_range)         # can be astronomically large

    # ── Seam Carving DP (single seam): O(W · H) ──────────────
    # Fill the DP table once — linear in image size
    sc_one_cost = W * H_range

    # ── Seam Carving DP (n seams): O(n · W · H) ──────────────
    # Repeat DP for each seam removed
    sc_n_cost   = n_seams * W * H_range

    # ── Plot on log-scale y-axis ──────────────────────────────
    ax1.semilogy(H_range, bf_cost,
                 color="#ff4444", lw=2.5,
                 label=r"Brute Force:  $O(W \cdot 3^{H})$  [Exponential ↑↑↑]")
    ax1.semilogy(H_range, sc_one_cost,
                 color=V_COLOR, lw=2.0, ls="--",
                 label=r"Seam Carving (1 seam):  $O(W \cdot H)$  [Linear]")
    ax1.semilogy(H_range, sc_n_cost,
                 color="#ffaa00", lw=2.0,
                 label=rf"Seam Carving ({n_seams} seams):  $O(n \cdot W \cdot H)$  [Linear]")

    # Shade region between BF and DP-n to highlight the savings
    # Only shade where BF > DP-n (always true for H ≥ 2 in practice)
    ax1.fill_between(H_range,
                     sc_n_cost, bf_cost,
                     where=(bf_cost >= sc_n_cost),
                     alpha=0.08, color="#ff4444",
                     label="Region saved by DP vs Brute Force")

    # Vertical marker at this image's actual height
    marker_h = min(orig_h, H_plot_max)
    ax1.axvline(x=marker_h, color="white", lw=1.2, ls=":", alpha=0.7)
    ax1.text(
        marker_h + 0.5,
        ax1.get_ylim()[0] if ax1.get_ylim()[0] > 0 else 1,
        f" H={orig_h}\n (this image)",
        color="white", fontsize=7.5, va="bottom",
        bbox=dict(facecolor="#00000080", pad=2, edgecolor="none")
    )

    ax1.set_xlabel("Image Height  H  (rows)", color=LABEL_C, fontsize=9)
    ax1.set_ylabel("Computational Cost  (log scale)", color=LABEL_C, fontsize=9)
    ax1.legend(fontsize=8, facecolor="#222244", labelcolor="white",
               framealpha=0.9, loc="upper left")
    ax1.grid(color=GRID_C, lw=0.5, ls="--", which="both")
    ax1.tick_params(colors=LABEL_C, labelsize=8)
    for sp in ax1.spines.values():
        sp.set_edgecolor(GRID_C)

    ax1.text(
        0.97, 0.97,
        f"Image : {orig_w} × {orig_h}  (W × H)\n"
        f"Seams : n = {n_seams}\n\n"
        f"Brute Force tries every possible path:\n"
        f"  3^H paths × W start cols → explodes!\n\n"
        f"DP solves it in O(W·H) per seam.\n"
        f"For {n_seams} seams: O({n_seams}·W·H)  ← still linear.\n\n"
        f"DP is exponentially faster than\n"
        f"Brute Force — that's why we use it.",
        transform=ax1.transAxes, va="top", ha="right",
        fontsize=7.5, color="#ffdd88",
        bbox=dict(facecolor="#00000099", pad=5,
                  edgecolor="#ffdd8844", linewidth=1)
    )
    style_axes(ax1,
               r"① Brute Force $O(W \cdot 3^{H})$  vs  "
               r"Seam Carving $O(n \cdot W \cdot H)$")

    # ── Panel ②: Measured Runtime ────────────────────────────
    ax2 = axes[1]
    ax2.set_facecolor("#08080f")

    steps      = np.arange(1, len(step_times) + 1)
    cumulative = np.cumsum(step_times)
    mean_t     = np.mean(step_times)

    # Per-step bars
    bar_colors = [
        V_COLOR if t <= mean_t * 1.3 else "#ff6644"
        for t in step_times
    ]
    ax2.bar(steps, step_times, color=bar_colors, alpha=0.75,
            label="Per-step time", zorder=2)

    # Mean line
    ax2.axhline(y=mean_t, color="#ffffff", lw=1.2, ls="--", alpha=0.5,
                label=f"Mean: {mean_t*1000:.1f} ms/step")

    # Moving average overlay
    window = max(3, len(step_times) // 8)
    if len(step_times) >= window:
        ma   = np.convolve(step_times, np.ones(window) / window, mode='valid')
        ma_x = steps[window // 2: window // 2 + len(ma)]
        ax2.plot(ma_x, ma, color="#ff4488", lw=1.8, ls="--", zorder=3,
                 label=f"Moving avg ({window}-step)")

    # Cumulative time on secondary y-axis
    ax2b = ax2.twinx()
    ax2b.plot(steps, cumulative, color="#ffaa00", lw=2.2, zorder=4,
              label="Cumulative time (s)")
    ax2b.set_ylabel("Cumulative Time (s)", color="#ffaa00", fontsize=8)
    ax2b.tick_params(colors="#ffaa00", labelsize=7)
    ax2b.spines['right'].set_edgecolor("#ffaa00")

    ax2.set_xlabel("Step  (each step = 1 seam removed)", color=LABEL_C, fontsize=9)
    ax2.set_ylabel("Time per Step  (seconds)", color=LABEL_C, fontsize=9)
    ax2.tick_params(colors=LABEL_C, labelsize=8)
    ax2.grid(color=GRID_C, lw=0.5, ls="--", zorder=1)
    for sp in ax2.spines.values():
        sp.set_edgecolor(GRID_C)

    # Combined legend
    lines1, labels1 = ax2.get_legend_handles_labels()
    lines2, labels2 = ax2b.get_legend_handles_labels()
    ax2.legend(lines1 + lines2, labels1 + labels2,
               fontsize=7.5, facecolor="#222244",
               labelcolor="white", framealpha=0.9,
               loc="upper left")

    ax2.text(
        0.98, 0.97,
        f"Total:   {sum(step_times):.2f} s\n"
        f"Mean:    {mean_t*1000:.1f} ms/step\n"
        f"Fastest: {min(step_times)*1000:.1f} ms\n"
        f"Slowest: {max(step_times)*1000:.1f} ms\n\n"
        f"Confirms O(n·W·H):\n"
        f"  runtime grows linearly with n",
        transform=ax2.transAxes, va="top", ha="right",
        fontsize=7.5, color="#ffdd88",
        bbox=dict(facecolor="#00000099", pad=4,
                  edgecolor="#ffdd4444", linewidth=1)
    )
    style_axes(ax2, "② Measured Runtime — This Run")

    fig.suptitle(
        r"Time Complexity:  Brute Force  $O(W \cdot 3^{H})$  vs  "
        r"Seam Carving DP  $O(n \cdot W \cdot H)$",
        color=TITLE_C, fontsize=13, fontweight="bold"
    )
    plt.tight_layout()
    plt.savefig(save_path, dpi=120, bbox_inches="tight", facecolor=BG)
    plt.close(fig)
    print(f"  [Saved] {save_path}")