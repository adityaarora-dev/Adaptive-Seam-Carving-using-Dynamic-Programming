# ============================================================
# daa_core.py
# ============================================================
# PURPOSE : Contains ONLY the Dynamic Programming logic.
#           Supports:
#             - Backward Energy (Sobel L2 gradient magnitude)
#             - Forward Energy (Rubinstein et al. 2008)
#             - Protect / Remove user mask weights (+1 protect, -1 remove)
#             - Adaptive V vs H seam selection via 90° rotation
# ============================================================

import numpy as np
import cv2

PROTECT_WEIGHT = 1e6
REMOVE_WEIGHT = -1e5


# ────────────────────────────────────────────────────────────
# STEP 1 — ENERGY MAP & MASK BIAS
# ────────────────────────────────────────────────────────────

def compute_energy(image, mask=None):
    """
    Compute Sobel L2 gradient energy for every pixel, optionally biased
    by a user protect/remove mask (+1 = protect, -1 = remove, 0 = neutral).
    """
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY).astype(np.float64)
    sobel_x = cv2.Sobel(gray, cv2.CV_64F, dx=1, dy=0, ksize=3)
    sobel_y = cv2.Sobel(gray, cv2.CV_64F, dx=0, dy=1, ksize=3)
    energy = np.sqrt(sobel_x**2 + sobel_y**2)

    if mask is not None:
        energy = apply_mask_bias(energy, mask)

    return energy


def apply_mask_bias(energy, mask):
    """Apply strong positive/negative weights from mask (+1 protect, -1 remove)."""
    biased = energy.astype(np.float64, copy=True)
    biased[mask > 0] += PROTECT_WEIGHT
    biased[mask < 0] += REMOVE_WEIGHT
    return biased


# ────────────────────────────────────────────────────────────
# STEP 2 — DYNAMIC PROGRAMMING TABLE (BACKWARD & FORWARD)
# ────────────────────────────────────────────────────────────

def compute_dp_table(energy):
    """
    Vectorized Backward-Energy DP cumulative cost table M[i, j].
    """
    H, W = energy.shape
    dp_table = np.copy(energy).astype(np.float64)

    if W == 1:
        for i in range(1, H):
            dp_table[i, 0] = energy[i, 0] + dp_table[i - 1, 0]
        return dp_table

    left = np.empty(W, dtype=np.float64)
    right = np.empty(W, dtype=np.float64)

    for i in range(1, H):
        prev = dp_table[i - 1]
        left[0] = prev[0]
        left[1:] = prev[:-1]
        right[:-1] = prev[1:]
        right[-1] = prev[-1]

        dp_table[i] = energy[i] + np.minimum(prev, np.minimum(left, right))

    return dp_table


def compute_dp_table_forward(image, mask=None):
    """
    Vectorized Forward-Energy DP table (Rubinstein et al., 2008).
    Anticipates new edge costs created when removing pixel (i, j) joins
    its horizontal and upper neighbors, reducing artifacts on dense textures.
    """
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY).astype(np.float64)
    H, W = gray.shape
    dp_table = np.zeros((H, W), dtype=np.float64)

    bias = None
    if mask is not None:
        bias = np.zeros((H, W), dtype=np.float64)
        bias[mask > 0] = PROTECT_WEIGHT
        bias[mask < 0] = REMOVE_WEIGHT

    if W == 1:
        if bias is not None:
            dp_table = np.cumsum(bias, axis=0)
        return dp_table

    # Precompute padded grayscale rows to vectorize C_U, C_L, C_R transitions
    padded = np.pad(gray, ((0, 0), (1, 1)), mode="edge")
    # For each row i:
    #   gray_left  = padded[i, :-2]   -> I(i, j-1)
    #   gray_right = padded[i, 2:]    -> I(i, j+1)
    #   c_u = |I(i, j+1) - I(i, j-1)|
    c_u_all = np.abs(padded[:, 2:] - padded[:, :-2])

    if bias is not None:
        dp_table[0] = c_u_all[0] + bias[0]
    else:
        dp_table[0] = c_u_all[0]

    for i in range(1, H):
        prev = dp_table[i - 1]
        c_u = c_u_all[i]

        up_row = padded[i - 1, 1:-1]      # I(i-1, j)
        left_cur = padded[i, :-2]         # I(i, j-1)
        right_cur = padded[i, 2:]         # I(i, j+1)

        c_l = c_u + np.abs(up_row - left_cur)
        c_r = c_u + np.abs(up_row - right_cur)

        m_left = np.empty(W, dtype=np.float64)
        m_left[0] = np.inf
        m_left[1:] = prev[:-1]

        m_right = np.empty(W, dtype=np.float64)
        m_right[:-1] = prev[1:]
        m_right[-1] = np.inf

        cost_up = prev + c_u
        cost_left = m_left + c_l
        cost_right = m_right + c_r

        dp_table[i] = np.minimum(cost_up, np.minimum(cost_left, cost_right))
        if bias is not None:
            dp_table[i] += bias[i]

    return dp_table


# ────────────────────────────────────────────────────────────
# STEP 3 — BACKTRACKING
# ────────────────────────────────────────────────────────────

def backtrack_seam(dp_table):
    """Trace the minimum-energy seam from bottom to top."""
    H, W = dp_table.shape
    seam = np.zeros(H, dtype=int)
    seam[H - 1] = np.argmin(dp_table[H - 1])

    for i in range(H - 2, -1, -1):
        j = seam[i + 1]
        j_left = max(j - 1, 0)
        j_right = min(j + 1, W - 1)
        local_min = np.argmin(dp_table[i, j_left : j_right + 1])
        seam[i] = j_left + local_min

    return seam


# ────────────────────────────────────────────────────────────
# STEP 4 — SEAM REMOVAL
# ────────────────────────────────────────────────────────────

def remove_seam(image, seam):
    """
    Remove the seam from an image (H, W, 3) or 2D array/mask (H, W).
    """
    H, W = image.shape[:2]
    mask = np.ones((H, W), dtype=bool)
    mask[np.arange(H), seam] = False

    if image.ndim == 3:
        mask_3ch = np.stack([mask, mask, mask], axis=2)
        return image[mask_3ch].reshape(H, W - 1, 3)
    return image[mask].reshape(H, W - 1)


# ────────────────────────────────────────────────────────────
# STEP 5 — ADAPTIVE DIRECTION SELECTION
# ────────────────────────────────────────────────────────────

def find_optimal_seam(image, mask=None, energy_mode="backward"):
    """
    Evaluate both vertical and horizontal seams using either 'backward' (Sobel)
    or 'forward' (Rubinstein et al.) energy, respecting optional protect/remove mask.
    """
    use_forward = energy_mode == "forward"

    # ── VERTICAL SEAM ────────────────────────────────────────
    energy_v = compute_energy(image, mask=mask)
    dp_v = compute_dp_table_forward(image, mask=mask) if use_forward else compute_dp_table(energy_v)
    seam_v = backtrack_seam(dp_v)
    cost_v = float(np.min(dp_v[-1]))

    # ── HORIZONTAL SEAM (90° rotation reuse trick) ───────────
    img_rot = cv2.rotate(image, cv2.ROTATE_90_CLOCKWISE)
    mask_rot = cv2.rotate(mask, cv2.ROTATE_90_CLOCKWISE) if mask is not None else None
    energy_h = compute_energy(img_rot, mask=mask_rot)
    dp_h = compute_dp_table_forward(img_rot, mask=mask_rot) if use_forward else compute_dp_table(energy_h)
    seam_h = backtrack_seam(dp_h)
    cost_h = float(np.min(dp_h[-1]))

    if cost_v <= cost_h:
        return {
            "direction": "vertical",
            "seam": seam_v,
            "energy": energy_v,
            "dp_table": dp_v,
            "working_image": image,
            "working_mask": mask,
            "cost_vertical": cost_v,
            "cost_horizontal": cost_h,
        }
    return {
        "direction": "horizontal",
        "seam": seam_h,
        "energy": energy_h,
        "dp_table": dp_h,
        "working_image": img_rot,
        "working_mask": mask_rot,
        "cost_vertical": cost_v,
        "cost_horizontal": cost_h,
    }
