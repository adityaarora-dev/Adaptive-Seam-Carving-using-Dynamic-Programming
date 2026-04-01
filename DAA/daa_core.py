# ============================================================
# daa_core.py
# ============================================================
# PURPOSE : Contains ONLY the Dynamic Programming logic.
#           No visualization, no OpenCV display, no matplotlib.
#
# FUNCTIONS:
#   compute_energy(image)         → energy map (Sobel gradients)
#   compute_dp_table(energy)      → DP cumulative cost table
#   backtrack_seam(dp_table)      → find minimum-cost seam path
#   remove_seam(image, seam)      → delete seam from image
#   find_optimal_seam(image)      → ADAPTIVE: compare V vs H cost,
#                                   return the cheaper direction
#
# DAA CONCEPT:
#   Seam Carving uses DP to find the path of least-energy
#   pixels from top to bottom of the image.
#
#   Recurrence relation:
#     M[i][j] = energy[i][j]
#               + min( M[i-1][j-1], M[i-1][j], M[i-1][j+1] )
#
#   Boundary conditions:
#     - Left  edge : ignore j-1
#     - Right edge : ignore j+1
#
# ADAPTIVE EXTENSION:
#   find_optimal_seam() computes BOTH vertical and horizontal
#   seam costs, then selects the cheaper direction automatically.
#   Horizontal seams reuse the same DP via 90° image rotation.
# ============================================================

import numpy as np
import cv2


# ────────────────────────────────────────────────────────────
# STEP 1 — ENERGY MAP
# ────────────────────────────────────────────────────────────

def compute_energy(image):
    """
    Compute the energy of every pixel in the image.

    Energy tells us HOW IMPORTANT a pixel is:
      - HIGH energy → pixel is on an edge/object boundary → KEEP IT
      - LOW  energy → pixel is in a flat/smooth region   → safe to remove

    Method: Sobel gradient magnitude
      energy(x,y) = sqrt( (dI/dx)² + (dI/dy)² )

    Args:
        image  : numpy array, shape (H, W, 3), BGR format, uint8

    Returns:
        energy : numpy array, shape (H, W), float64
    """
    # Convert to grayscale — gradients work on intensity, not colour
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY).astype(np.float64)

    # Sobel in X direction → detects vertical edges
    # Kernel: [[-1,0,1],[-2,0,2],[-1,0,1]]
    sobel_x = cv2.Sobel(gray, cv2.CV_64F, dx=1, dy=0, ksize=3)

    # Sobel in Y direction → detects horizontal edges
    # Kernel: [[-1,-2,-1],[0,0,0],[1,2,1]]
    sobel_y = cv2.Sobel(gray, cv2.CV_64F, dx=0, dy=1, ksize=3)

    # Combine → gradient magnitude
    energy = np.sqrt(sobel_x**2 + sobel_y**2)

    return energy


# ────────────────────────────────────────────────────────────
# STEP 2 — DYNAMIC PROGRAMMING TABLE
# ────────────────────────────────────────────────────────────

def compute_dp_table(energy):
    """
    Build the DP cumulative cost table (matrix M).

    RECURRENCE RELATION:
        Base case   (row 0) : M[0, j] = energy[0, j]
        General case (row i): M[i, j] = energy[i, j]
                                        + min(
                                            M[i-1, j-1],   ← upper-left
                                            M[i-1, j  ],   ← directly above
                                            M[i-1, j+1]    ← upper-right
                                          )

    BOUNDARY CONDITIONS:
        j == 0   → no upper-left  → only above and upper-right
        j == W-1 → no upper-right → only upper-left and above

    WHAT M[i][j] MEANS:
        Minimum total energy of any connected vertical path
        starting from row 0 and ending at pixel (i, j).

    Args:
        energy   : float64 array, shape (H, W)

    Returns:
        dp_table : float64 array, shape (H, W)
    """
    H, W = energy.shape

    dp_table = np.copy(energy).astype(np.float64)  # row 0 = base case

    for i in range(1, H):
        for j in range(W):
            j_left  = max(j - 1, 0)       # clamp left boundary
            j_right = min(j + 1, W - 1)   # clamp right boundary

            # DP choice: cheapest parent from row above
            min_above = np.min(dp_table[i - 1, j_left : j_right + 1])

            dp_table[i, j] = energy[i, j] + min_above

    return dp_table


# ────────────────────────────────────────────────────────────
# STEP 3 — BACKTRACKING
# ────────────────────────────────────────────────────────────

def backtrack_seam(dp_table):
    """
    Trace the minimum-energy seam from bottom to top.

    ALGORITHM:
        1. argmin of last row  → seam endpoint (globally optimal)
        2. Walk upward row by row, always moving to the neighbour
           with the lowest DP value among the 3 upper candidates.

    Args:
        dp_table : float64 array, shape (H, W)

    Returns:
        seam     : int array, shape (H,)
                   seam[i] = column index of the seam at row i
    """
    H, W = dp_table.shape
    seam = np.zeros(H, dtype=int)

    # Seam endpoint: minimum value in last row
    seam[H - 1] = np.argmin(dp_table[H - 1])

    # Walk upward
    for i in range(H - 2, -1, -1):
        j       = seam[i + 1]
        j_left  = max(j - 1, 0)
        j_right = min(j + 1, W - 1)
        local_min = np.argmin(dp_table[i, j_left : j_right + 1])
        seam[i] = j_left + local_min

    return seam


# ────────────────────────────────────────────────────────────
# STEP 4 — SEAM REMOVAL
# ────────────────────────────────────────────────────────────

def remove_seam(image, seam):
    """
    Remove the seam from the image, returning an image 1 px narrower.

    For each row i, the pixel at column seam[i] is deleted.

    Works for both colour (H, W, 3) and grayscale/energy (H, W).

    Args:
        image : numpy array, shape (H, W) or (H, W, 3)
        seam  : int array, shape (H,)

    Returns:
        output : numpy array, shape (H, W-1) or (H, W-1, 3)
    """
    H, W = image.shape[:2]

    mask = np.ones((H, W), dtype=bool)
    mask[np.arange(H), seam] = False   # mark seam pixels for removal

    if image.ndim == 3:
        mask_3ch = np.stack([mask, mask, mask], axis=2)
        return image[mask_3ch].reshape(H, W - 1, 3)
    else:
        return image[mask].reshape(H, W - 1)


# ────────────────────────────────────────────────────────────
# STEP 5 — ADAPTIVE DIRECTION SELECTION  (NEW)
# ────────────────────────────────────────────────────────────

def find_optimal_seam(image):
    """
    Adaptive mechanism: evaluate BOTH vertical and horizontal seam
    costs, then automatically select the cheaper direction.

    KEY INSIGHT:
      - Vertical seam removal   → shrinks image WIDTH  by 1
      - Horizontal seam removal → shrinks image HEIGHT by 1
      - At each step we choose whichever causes the LEAST energy loss

    HORIZONTAL SEAM via ROTATION TRICK:
      Instead of writing separate horizontal DP logic, we:
        1. Rotate the image 90° clockwise
        2. Apply the identical vertical seam DP
        3. The resulting "vertical seam on rotated image"
           corresponds to a "horizontal seam on the original"
      This means we can reuse compute_energy / compute_dp_table /
      backtrack_seam / remove_seam without any changes.

    DECISION:
      min_cost_vertical   = min value in last row of dp_v
      min_cost_horizontal = min value in last row of dp_h (rotated)
      Choose direction with lower cost.

    Args:
        image : BGR image, numpy array, shape (H, W, 3), uint8

    Returns:
        dict with keys:
          'direction'        : 'vertical' or 'horizontal'
          'seam'             : int array (H_work,) — seam path
          'energy'           : float64 (H_work, W_work) — energy map
          'dp_table'         : float64 (H_work, W_work) — DP table
          'working_image'    : BGR image in working orientation
                               (same as input if vertical;
                                rotated 90° CW if horizontal)
          'cost_vertical'    : float — min cumulative cost, vertical
          'cost_horizontal'  : float — min cumulative cost, horizontal

        Caller responsibility:
          If direction == 'horizontal':
            1. remove_seam(result['working_image'], result['seam'])
               → carved_work (shape H_rot, W_rot-1, 3)
            2. cv2.rotate(carved_work, ROTATE_90_COUNTERCLOCKWISE)
               → final carved image in original orientation
    """

    # ── VERTICAL SEAM ────────────────────────────────────────
    energy_v  = compute_energy(image)
    dp_v      = compute_dp_table(energy_v)
    seam_v    = backtrack_seam(dp_v)
    cost_v    = float(np.min(dp_v[-1]))    # min of last row = optimal seam cost

    # ── HORIZONTAL SEAM  (rotation reuse trick) ──────────────
    # Rotate 90° CW: original rows become columns
    # → a vertical seam on the rotated image = horizontal seam on original
    img_rot   = cv2.rotate(image, cv2.ROTATE_90_CLOCKWISE)
    energy_h  = compute_energy(img_rot)
    dp_h      = compute_dp_table(energy_h)
    seam_h    = backtrack_seam(dp_h)
    cost_h    = float(np.min(dp_h[-1]))

    # ── DECISION ─────────────────────────────────────────────
    if cost_v <= cost_h:
        # Vertical is cheaper (or equal) → remove a column
        return {
            'direction'       : 'vertical',
            'seam'            : seam_v,
            'energy'          : energy_v,
            'dp_table'        : dp_v,
            'working_image'   : image,          # natural orientation
            'cost_vertical'   : cost_v,
            'cost_horizontal' : cost_h,
        }
    else:
        # Horizontal is cheaper → remove a row
        return {
            'direction'       : 'horizontal',
            'seam'            : seam_h,
            'energy'          : energy_h,
            'dp_table'        : dp_h,
            'working_image'   : img_rot,        # 90° CW rotated
            'cost_vertical'   : cost_v,
            'cost_horizontal' : cost_h,
        }