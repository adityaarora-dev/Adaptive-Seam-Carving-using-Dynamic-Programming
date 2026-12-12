"""
dp_visualizer.py — Exact visualization helpers ported from
Adaptive-Seam-Carving-using-Dynamic-Programming/visualizer.py
Rendered in-memory via matplotlib (Agg) + OpenCV to base64 PNGs.
"""

import base64
import io

import cv2
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
import numpy as np

# Exact colour theme from visualizer.py
BG = "#0d0d1a"
TITLE_C = "#e8eeff"
LABEL_C = "#99aacc"
GRID_C = "#1e2a3a"

# Energy heatmap: dark-blue -> cyan -> yellow -> red -> white
ENERGY_CMAP = LinearSegmentedColormap.from_list(
    "energy_map",
    ["#000022", "#002299", "#00aaff", "#ffcc00", "#ff3300", "#ffffff"],
)

# DP table heatmap: dark -> blue -> green -> yellow -> red
DP_CMAP = LinearSegmentedColormap.from_list(
    "dp_table",
    ["#050510", "#0000ff", "#00cc88", "#ffff00", "#ff0000"],
)


def encode_image_base64(image: np.ndarray) -> str:
    success, buffer = cv2.imencode(".png", image)
    if not success:
        raise ValueError("Failed to encode image to PNG")
    return base64.b64encode(buffer.tobytes()).decode("utf-8")


def _fig_to_base64(fig: plt.Figure, dpi: int = 120) -> str:
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=dpi, bbox_inches="tight", facecolor=BG)
    plt.close(fig)
    buf.seek(0)
    return base64.b64encode(buf.read()).decode("utf-8")


def _style_axes(ax: plt.Axes, title: str) -> None:
    ax.set_title(title, color=LABEL_C, fontsize=10, fontweight="bold", pad=6)
    ax.set_facecolor(BG)
    ax.tick_params(colors=GRID_C, labelsize=7)
    for spine in ax.spines.values():
        spine.set_edgecolor(GRID_C)


def draw_seam_on_image(image: np.ndarray, seam: np.ndarray) -> np.ndarray:
    """Return a copy of image with the seam pixels coloured RED (from visualizer.py)."""
    highlighted = image.copy()
    h = image.shape[0]
    for i in range(h):
        j = int(seam[i])
        highlighted[i, j] = [0, 0, 255]
        if j > 0:
            highlighted[i, j - 1] = [0, 0, 160]
    return highlighted


def render_seam_overlay_b64(working_image: np.ndarray, seam: np.ndarray, direction: str) -> str:
    """Highlight optimal seam in red and restore natural orientation if horizontal."""
    highlighted = draw_seam_on_image(working_image, seam)
    if direction == "horizontal":
        highlighted = cv2.rotate(highlighted, cv2.ROTATE_90_COUNTERCLOCKWISE)
    return encode_image_base64(highlighted)


def render_energy_map_b64(energy: np.ndarray, direction: str = "vertical") -> str:
    """Exact Figure 1 Energy Map visualization from visualizer.py."""
    fig, ax = plt.subplots(figsize=(8, 5))
    fig.patch.set_facecolor(BG)

    im = ax.imshow(energy, cmap=ENERGY_CMAP, aspect="auto")
    cbar = plt.colorbar(im, ax=ax, fraction=0.035, pad=0.02)
    cbar.ax.yaxis.set_tick_params(color=LABEL_C, labelcolor=LABEL_C)

    rot_note = "  [rotated 90°]" if direction == "horizontal" else ""
    ax.text(
        0.02,
        0.97,
        f"Bright = high energy (edges to KEEP)\n"
        f"Dark   = low energy  (safe to REMOVE){rot_note}",
        transform=ax.transAxes,
        va="top",
        fontsize=8,
        color="#ffdd88",
        bbox=dict(facecolor="#00000080", pad=3, edgecolor="none"),
    )

    _style_axes(ax, "Energy Map  —  Sobel Gradient Magnitude")
    fig.suptitle(
        "STEP 1 of Seam Carving: Compute Energy Map",
        color=TITLE_C,
        fontsize=12,
        fontweight="bold",
    )

    plt.tight_layout()
    return _fig_to_base64(fig)


def render_dp_table_b64(dp_table: np.ndarray, seam: np.ndarray, direction: str = "vertical") -> str:
    """Exact DP Cumulative Cost Table M[i,j] + optimal seam line from visualizer.py."""
    fig, ax = plt.subplots(figsize=(8, 5))
    fig.patch.set_facecolor(BG)

    im = ax.imshow(dp_table, cmap=DP_CMAP, aspect="auto")
    cbar = plt.colorbar(im, ax=ax, fraction=0.035, pad=0.02)
    cbar.ax.yaxis.set_tick_params(color=LABEL_C, labelcolor=LABEL_C)

    h = dp_table.shape[0]
    ax.plot(
        seam,
        np.arange(h),
        color="white",
        linewidth=1.5,
        alpha=0.9,
        label="Optimal Seam Path",
    )
    ax.legend(fontsize=8, facecolor="#222244", labelcolor="white", framealpha=0.8)

    rot_note = "\n[Horizontal mode: rotated 90°]" if direction == "horizontal" else ""
    ax.text(
        0.02,
        0.97,
        "M[i,j] = energy[i,j]\n"
        "       + min(M[i-1,j-1], M[i-1,j], M[i-1,j+1])" + rot_note,
        transform=ax.transAxes,
        va="top",
        fontsize=8,
        color="#aaffcc",
        bbox=dict(facecolor="#00000080", pad=3, edgecolor="none"),
    )

    _style_axes(ax, "DP Cumulative Cost Table  M[i,j]")
    fig.suptitle(
        "STEP 2 of Seam Carving: Build DP Table + Find Seam",
        color=TITLE_C,
        fontsize=12,
        fontweight="bold",
    )

    plt.tight_layout()
    return _fig_to_base64(fig)


def render_dp_annotated_b64(
    energy: np.ndarray,
    dp_table: np.ndarray,
    seam: np.ndarray,
) -> str:
    """
    Exact Figure 2 ('DP Table — Cell Values') from show_dp_annotated() in visualizer.py.
    Renders top-left corner (up to 8x10) with numeric values inside cells and RED seam cells.
    """
    rows = min(8, energy.shape[0])
    cols = min(10, energy.shape[1])

    fig, axes = plt.subplots(1, 2, figsize=(14, 4.8))
    fig.patch.set_facecolor(BG)

    panels = [
        (energy[:rows, :cols], "Energy Map — Cell Values", ENERGY_CMAP),
        (dp_table[:rows, :cols], "DP Table   — Cell Values", DP_CMAP),
    ]

    for ax, (data, title, cmap) in zip(axes, panels):
        ax.imshow(data, cmap=cmap, aspect="auto")
        _style_axes(ax, title)

        vmax = float(data.max()) if float(data.max()) > 0 else 1.0
        for i in range(rows):
            for j in range(cols):
                value = float(data[i, j])
                brightness = value / vmax
                text_colour = "white" if brightness < 0.6 else "black"
                on_seam = (j == int(seam[i])) if i < len(seam) else False

                ax.text(
                    j,
                    i,
                    f"{value:.0f}",
                    ha="center",
                    va="center",
                    fontsize=7,
                    color="#ff4444" if on_seam else text_colour,
                    fontweight="bold" if on_seam else "normal",
                )

    fig.suptitle(
        "DP Table — Annotated Numbers  |  Red = Optimal Seam Cells\n"
        "Showing top-left corner only (full table follows same pattern)",
        color=TITLE_C,
        fontsize=11,
        fontweight="bold",
    )
    plt.tight_layout()
    return _fig_to_base64(fig)
