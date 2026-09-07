# ============================================================
# run.py
# ============================================================
# PURPOSE : The ONLY file you need to run.
#
# USAGE (two ways):
#
#   1. Command line arguments  ← RECOMMENDED (no editing needed)
#      python run.py <image_filename> [n_seams]
#
#      Examples:
#        python run.py input.jpg          → uses default 50 seams
#        python run.py photo.jpg 80       → 80 seams
#        python run.py vacation.png 120   → 120 seams
#
#   2. Edit the defaults below, then run:
#      python run.py
#
# WHAT CHANGED FROM ORIGINAL:
#   • Image filename can be passed directly from terminal —
#     no more editing the file each time
#   • n_seams can also be passed from terminal
#   • DIRECTION is REMOVED — the algorithm now chooses
#     vertical or horizontal ADAPTIVELY at every step
#     based on which seam has lower cumulative energy
#
# OUTPUT FILES (in ./output/ folder):
#   1_energy_map.png      — energy heatmap (Sobel gradients)
#   2_dp_table.png        — DP cost table with seam overlaid
#   3_dp_annotated.png    — DP table with numeric cell values
#   4_seam_highlighted.png— first seam shown on original image
#   step_XXXX.png         — 6-panel step visual every N steps
#   5_summary_strip.png   — all checkpoints side by side
#   6_comparison.png      — seam carved vs naive resize
#   7_animation.gif       — animated seam removal
#   8_direction_log.png   — NEW: V vs H direction per step
#   9_time_complexity.png — NEW: theory + measured runtime graph
#  10_final_result.png    — final carved image
# ============================================================

import os
import sys
from seam_carving import run_seam_carving


# ============================================================
# DEFAULT SETTINGS
# (only used if no command-line arguments are given)
# ============================================================

DEFAULT_IMAGE  = "input.jpg"    # image file in the same folder as run.py
DEFAULT_SEAMS  = 50             # number of seams to remove


# ============================================================
# DO NOT EDIT BELOW THIS LINE
# ============================================================

def print_usage():
    print()
    print("  USAGE:")
    print("    python run.py                        <- uses defaults above")
    print("    python run.py <image>                <- custom image")
    print("    python run.py <image> <n_seams>      <- custom image + seam count")
    print()
    print("  EXAMPLES:")
    print("    python run.py input.jpg")
    print("    python run.py photo.jpg 80")
    print("    python run.py landscape.png 200")
    print()


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))

    # ── PARSE COMMAND LINE ARGUMENTS ─────────────────────────
    # Argument 1 (optional): image filename
    if len(sys.argv) >= 2:
        image_name = sys.argv[1]
    else:
        image_name = DEFAULT_IMAGE

    # Argument 2 (optional): number of seams
    if len(sys.argv) >= 3:
        try:
            n_seams = int(sys.argv[2])
            if n_seams < 1:
                raise ValueError("n_seams must be at least 1")
        except ValueError as e:
            print(f"\n  WARNING: Invalid n_seams value '{sys.argv[2]}': {e}")
            print(f"  Using default: {DEFAULT_SEAMS}")
            n_seams = DEFAULT_SEAMS
    else:
        n_seams = DEFAULT_SEAMS

    # Any extra arguments are ignored gracefully
    if len(sys.argv) > 3:
        print(f"  Note: Extra arguments ignored: {sys.argv[3:]}")

    # ── RESOLVE IMAGE PATH ───────────────────────────────────
    image_path = os.path.join(script_dir, image_name)

    # Fallback: check inside samples/ if not found directly
    if not os.path.isfile(image_path):
        samples_path = os.path.join(script_dir, "samples", image_name)
        if os.path.isfile(samples_path):
            image_path = samples_path

    if not os.path.isfile(image_path):
        print(f"\n  ERROR: Image not found!")
        print(f"  Looking for: {image_path}")
        print(f"\n  Make sure your image is in the repository root or samples/ folder")
        print_usage()
        sys.exit(1)

    # ── RUN PIPELINE ─────────────────────────────────────────
    # Direction is now chosen ADAPTIVELY per iteration inside
    # the pipeline — no need to specify it here.
    run_seam_carving(
        image_path = image_path,
        n_seams    = n_seams,
        vis_every  = max(1, n_seams // 5),  # show ~5 step panels
    )


if __name__ == "__main__":
    main()