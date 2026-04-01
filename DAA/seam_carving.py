# ============================================================
# seam_carving.py
# ============================================================
# PURPOSE : Main pipeline — orchestrates daa_core.py and
#           visualizer.py.  No DP logic, no plot code here.
#
# KEY CHANGES FROM ORIGINAL:
#   • Removed fixed `direction` parameter — now ADAPTIVE
#   • Each iteration calls find_optimal_seam() which evaluates
#     both vertical and horizontal costs and picks the cheaper one
#   • Handles both vertical (shrinks width) and horizontal
#     (shrinks height) seam removal in a unified loop
#   • Dimensional mismatch between natural and working image
#     orientations is handled safely throughout
#   • Records per-step timing for the complexity graph
#   • Records direction choices for the direction log
#   • Generates 2 new output visuals: direction log + time graph
#
# FLOW:
#   Load image
#     → first-pass teaching visuals  [daa_core + visualizer]
#     → for each seam (1 … n_seams):
#         1. find_optimal_seam()  ← compares V vs H, picks best
#         2. draw seam on working image
#         3. remove seam from working image
#         4. rotate back if horizontal → natural orientation
#         5. visualize step panel
#         6. collect animation frame + snapshot
#     → save all summary visuals
# ============================================================

import cv2
import numpy as np
import os
import sys
import time

# ── DAA CORE: DP logic only ──────────────────────────────────
from daa_core import (
    compute_energy,
    compute_dp_table,
    backtrack_seam,
    remove_seam,
    find_optimal_seam,       # NEW — adaptive direction selector
)

# ── VISUALIZER: display logic only ───────────────────────────
from visualizer import (
    draw_seam_on_image,
    show_energy_map,
    show_dp_table,
    show_dp_annotated,
    show_seam_on_image,
    show_step_panel,
    show_summary_strip,
    show_comparison,
    create_animation,
    show_time_complexity_graph,   # NEW
    show_direction_log,           # NEW
)


def run_seam_carving(
    image_path,          # path to input image
    n_seams   = 30,      # number of seams to remove
    output_dir = None,   # where to save results
    vis_every  = 10,     # save a detailed panel every N seams
):
    """
    Adaptive seam carving pipeline.

    At EVERY iteration, the algorithm:
      1. Computes the minimum-cost vertical seam
      2. Computes the minimum-cost horizontal seam
      3. Compares their costs
      4. Removes whichever costs LESS (preserves more content)

    This means the image can shrink in width, height, or both —
    the algorithm decides automatically based on image content.

    Args:
        image_path : str  — full path to input image
        n_seams    : int  — total seams to remove
        output_dir : str  — folder for all output files
        vis_every  : int  — detailed step panel every N seams
    """

    # ── SET UP OUTPUT FOLDER ─────────────────────────────────
    if output_dir is None:
        script_dir = os.path.dirname(os.path.abspath(__file__))
        output_dir = os.path.join(script_dir, "output")
    os.makedirs(output_dir, exist_ok=True)

    # ── LOAD IMAGE ───────────────────────────────────────────
    image = cv2.imread(image_path)
    if image is None:
        print(f"\n  ERROR: Could not open image at: {image_path}")
        print(f"  Make sure the file exists and is a valid .jpg/.png")
        return

    print(f"\n{'='*65}")
    print(f"  ADAPTIVE SEAM CARVING")
    print(f"{'='*65}")
    print(f"  Image  : {os.path.basename(image_path)}")
    print(f"  Size   : {image.shape[1]} × {image.shape[0]}  (W × H)")
    print(f"  Seams  : {n_seams}")
    print(f"  Mode   : ADAPTIVE  (direction chosen per-iteration)")
    print(f"  Output : {output_dir}")
    print(f"{'='*65}\n")

    # ── FIRST-PASS TEACHING VISUALS ──────────────────────────
    # Show energy map, DP table, and initial seam BEFORE the loop.
    # Uses find_optimal_seam so the visuals match the actual first step.
    print("  [Computing first-pass teaching visuals...]\n")

    result_0 = find_optimal_seam(image)

    show_energy_map(
        result_0['energy'],
        os.path.join(output_dir, "1_energy_map.png")
    )
    show_dp_table(
        result_0['dp_table'], result_0['seam'],
        os.path.join(output_dir, "2_dp_table.png")
    )
    show_dp_annotated(
        result_0['energy'], result_0['dp_table'], result_0['seam'],
        os.path.join(output_dir, "3_dp_annotated.png")
    )
    show_seam_on_image(
        result_0['working_image'], result_0['seam'],
        os.path.join(output_dir, "4_seam_highlighted.png")
    )

    # ── MAIN ADAPTIVE SEAM REMOVAL LOOP ─────────────────────
    print(f"  [Starting adaptive seam removal loop: {n_seams} seams]\n")
    print(f"  {'Step':>5}  {'Direction':>12}  "
          f"{'Cost V':>12}  {'Cost H':>12}  {'Size Before':>15}  {'Size After':>12}")
    print(f"  {'-'*73}")

    current       = image.copy()   # working image — shrinks each iteration
    original      = image.copy()   # kept untouched for final comparison
    snapshots     = [(0, image.copy())]   # (step, image) checkpoints
    gif_frames    = []             # frames for animated GIF
    step_times    = []             # measured time per iteration
    direction_log = []             # 'vertical' or 'horizontal' per step

    for step in range(1, n_seams + 1):

        # Safety guard: stop if image is too small to continue
        if current.shape[0] < 3 or current.shape[1] < 3:
            print(f"\n  WARNING: Image too small ({current.shape[1]}×"
                  f"{current.shape[0]}), stopping at step {step - 1}.")
            break

        t_start = time.perf_counter()

        # ── ADAPTIVE SELECTION ───────────────────────────────
        # find_optimal_seam does:
        #   1. compute energy  (vertical)
        #   2. compute DP      (vertical)  → cost_v
        #   3. rotate image 90° CW
        #   4. compute energy  (horizontal via rotation)
        #   5. compute DP      (horizontal) → cost_h
        #   6. return whichever is cheaper
        result    = find_optimal_seam(current)
        direction = result['direction']
        seam      = result['seam']
        energy    = result['energy']
        dp_table  = result['dp_table']
        working   = result['working_image']   # may be rotated
        cost_v    = result['cost_vertical']
        cost_h    = result['cost_horizontal']

        # ── DRAW SEAM on working image ─────────────────────
        # working image: natural orientation if vertical,
        #                rotated 90° CW  if horizontal
        highlighted_work = draw_seam_on_image(working, seam)

        # ── REMOVE SEAM from working image ─────────────────
        carved_work = remove_seam(working, seam)
        # carved_work shape:
        #   vertical   → (H,   W-1, 3)   — 1 column removed
        #   horizontal → (W,   H-1, 3)   — 1 row    removed (rotated)

        # ── ROTATE BACK to natural orientation ─────────────
        if direction == 'horizontal':
            # Undo the 90° CW rotation applied in find_optimal_seam
            carved  = cv2.rotate(carved_work,      cv2.ROTATE_90_COUNTERCLOCKWISE)
            hl_disp = cv2.rotate(highlighted_work, cv2.ROTATE_90_COUNTERCLOCKWISE)
        else:
            carved  = carved_work
            hl_disp = highlighted_work

        t_end = time.perf_counter()
        elapsed = t_end - t_start

        step_times.append(elapsed)
        direction_log.append(direction)

        dir_symbol = "↕ V" if direction == 'vertical' else "↔ H"
        print(f"  {step:5d}  {dir_symbol:>12}  "
              f"{cost_v:>12.0f}  {cost_h:>12.0f}  "
              f"{current.shape[1]:>6}×{current.shape[0]:<6}  "
              f"{carved.shape[1]:>5}×{carved.shape[0]:<5}")

        # ── STEP PANEL (detailed 6-panel visual) ────────────
        if step == 1 or step % vis_every == 0 or step == n_seams:
            show_step_panel(
                step       = step,
                current    = current,           # natural orientation (before)
                energy     = energy,            # working orientation
                dp_table   = dp_table,          # working orientation
                seam       = seam,              # working orientation
                hl_work    = highlighted_work,  # working orientation
                carved_work= carved_work,       # working orientation
                carved     = carved,            # natural orientation (after)
                direction  = direction,
                cost_v     = cost_v,
                cost_h     = cost_h,
                save_path  = os.path.join(output_dir, f"step_{step:04d}.png")
            )

        # ── ANIMATION FRAMES (natural orientation) ──────────
        gif_frames.append(hl_disp)    # frame: seam highlighted
        gif_frames.append(carved)     # frame: after removal

        # ── SNAPSHOTS for summary strip ─────────────────────
        checkpoint = max(1, n_seams // 5)
        if step % checkpoint == 0 or step == n_seams:
            snapshots.append((step, carved.copy()))

        # ── ADVANCE ─────────────────────────────────────────
        current = carved

    # ── SUMMARY VISUALS ──────────────────────────────────────
    actual_seams = len(step_times)
    v_count = direction_log.count('vertical')
    h_count = direction_log.count('horizontal')

    print(f"\n  [Saving summary visuals...]\n")

    # 5 — Summary strip (all checkpoints side by side)
    show_summary_strip(
        snapshots,
        os.path.join(output_dir, "5_summary_strip.png")
    )

    # 6 — Before / After / Naive-resize comparison
    show_comparison(
        original, current, actual_seams,
        os.path.join(output_dir, "6_comparison.png")
    )

    # 7 — Animated GIF
    create_animation(
        gif_frames,
        os.path.join(output_dir, "7_animation.gif")
    )

    # 8 — Direction log (NEW): which direction was chosen each step
    show_direction_log(
        direction_log,
        os.path.join(output_dir, "8_direction_log.png")
    )

    # 9 — Time complexity graph (NEW): theory + measured times
    show_time_complexity_graph(
        actual_seams, step_times,
        original.shape[1], original.shape[0],
        os.path.join(output_dir, "9_time_complexity.png")
    )

    # 10 — Final carved image
    final_path = os.path.join(output_dir, "10_final_result.png")
    cv2.imwrite(final_path, current)
    print(f"  [Saved] {final_path}")

    # ── DONE ─────────────────────────────────────────────────
    total_time = sum(step_times)
    print(f"\n{'='*65}")
    print(f"  DONE!")
    print(f"  Original  : {original.shape[1]} × {original.shape[0]}")
    print(f"  Final     : {current.shape[1]} × {current.shape[0]}")
    print(f"  Seams     : {actual_seams}  "
          f"(Vertical={v_count}, Horizontal={h_count})")
    print(f"  Time      : {total_time:.2f}s total  "
          f"({total_time/actual_seams*1000:.1f}ms/step avg)")
    print(f"\n  Results saved to:")
    print(f"  {output_dir}")
    print(f"{'='*65}\n")