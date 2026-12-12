import json
import os
import time
from typing import Optional

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from daa_core import find_optimal_seam, remove_seam
from dp_visualizer import (
    encode_image_base64,
    render_dp_annotated_b64,
    render_dp_table_b64,
    render_energy_map_b64,
    render_seam_overlay_b64,
)

MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_WORKING_EDGE = 1280

raw_origins = os.getenv("ALLOWED_ORIGINS", "*").strip()
allowed_origins = (
    ["*"]
    if raw_origins == "*"
    else [origin.strip() for origin in raw_origins.split(",") if origin.strip()]
)

app = FastAPI(title="Adaptive Seam Carving Microservice", version="1.3.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False if allowed_origins == ["*"] else True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.api_route("/", methods=["GET", "HEAD"])
@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "adaptive-seam-carving"}


def _decode_and_prepare(
    raw_bytes: bytes,
    mask_bytes: Optional[bytes],
    n_seams: int,
):
    if n_seams < 1:
        raise HTTPException(status_code=400, detail="n_seams must be >= 1")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Uploaded image exceeds 15 MB limit")

    np_arr = np.frombuffer(raw_bytes, np.uint8)
    image = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    if image is None:
        raise HTTPException(status_code=400, detail="Invalid image file")

    orig_h, orig_w = image.shape[:2]
    longest_edge = max(orig_h, orig_w)
    if longest_edge > MAX_WORKING_EDGE:
        scale = MAX_WORKING_EDGE / float(longest_edge)
        new_w = max(2, int(round(orig_w * scale)))
        new_h = max(2, int(round(orig_h * scale)))
        image = cv2.resize(image, (new_w, new_h), interpolation=cv2.INTER_AREA)
        orig_h, orig_w = image.shape[:2]

    max_possible_seams = min(orig_h, orig_w) - 1
    if n_seams > max_possible_seams:
        raise HTTPException(
            status_code=400,
            detail=f"n_seams ({n_seams}) exceeds safe limit ({max_possible_seams}) for {orig_w}x{orig_h} image",
        )

    parsed_mask: Optional[np.ndarray] = None
    if mask_bytes:
        mask_arr = np.frombuffer(mask_bytes, np.uint8)
        mask_img = cv2.imdecode(mask_arr, cv2.IMREAD_COLOR)
        if mask_img is not None:
            if mask_img.shape[:2] != (orig_h, orig_w):
                mask_img = cv2.resize(
                    mask_img, (orig_w, orig_h), interpolation=cv2.INTER_NEAREST
                )
            # BGR channels: Green (index 1) = Protect (+1), Red (index 2) = Remove (-1)
            parsed_mask = np.zeros((orig_h, orig_w), dtype=np.int8)
            protect = mask_img[:, :, 1].astype(np.int16) > (mask_img[:, :, 2].astype(np.int16) + 40)
            remove = mask_img[:, :, 2].astype(np.int16) > (mask_img[:, :, 1].astype(np.int16) + 40)
            parsed_mask[protect] = 1
            parsed_mask[remove] = -1

    return image, parsed_mask


def _build_first_pass_payload(
    image: np.ndarray,
    parsed_mask: Optional[np.ndarray],
    include_energy_map: bool,
    energy_mode: str,
):
    first_result = find_optimal_seam(image, mask=parsed_mask, energy_mode=energy_mode)

    energy_map_b64: Optional[str] = None
    if include_energy_map:
        energy_map_b64 = render_energy_map_b64(
            first_result["energy"],
            first_result["direction"],
        )

    dp_table_b64 = render_dp_table_b64(
        first_result["dp_table"],
        first_result["seam"],
        first_result["direction"],
    )

    dp_annotated_b64 = render_dp_annotated_b64(
        first_result["energy"],
        first_result["dp_table"],
        first_result["seam"],
    )

    seam_overlay_b64 = render_seam_overlay_b64(
        first_result["working_image"],
        first_result["seam"],
        first_result["direction"],
    )

    return (
        first_result,
        energy_map_b64,
        dp_table_b64,
        dp_annotated_b64,
        seam_overlay_b64,
    )


def _finalize_response(
    filename: Optional[str],
    orig_w: int,
    orig_h: int,
    current: np.ndarray,
    n_seams: int,
    vertical_seams: int,
    horizontal_seams: int,
    elapsed_ms: float,
    energy_mode: str,
    first_result: dict,
    energy_map_b64: Optional[str],
    dp_table_b64: str,
    dp_annotated_b64: str,
    seam_overlay_b64: str,
):
    carved_h, carved_w = current.shape[:2]
    response = {
        "filename": filename or "image.png",
        "original_dimensions": {"width": orig_w, "height": orig_h},
        "carved_dimensions": {"width": carved_w, "height": carved_h},
        "seams_removed": {
            "total": n_seams,
            "vertical": vertical_seams,
            "horizontal": horizontal_seams,
        },
        "energy_mode": energy_mode,
        "processing_time_ms": elapsed_ms,
        "carved_image_base64": encode_image_base64(current),
        "dp_table_image_base64": dp_table_b64,
        "dp_annotated_image_base64": dp_annotated_b64,
        "seam_overlay_base64": seam_overlay_b64,
        "first_step_costs": {
            "vertical": round(first_result["cost_vertical"], 2),
            "horizontal": round(first_result["cost_horizontal"], 2),
            "chosen": first_result["direction"],
        },
    }
    if energy_map_b64 is not None:
        response["energy_map_base64"] = energy_map_b64
    return response


@app.post("/api/carve")
async def carve_image(
    file: UploadFile = File(...),
    mask: Optional[UploadFile] = File(None),
    n_seams: int = Form(30),
    include_energy_map: bool = Form(False),
    energy_mode: str = Form("backward"),
):
    mode = "forward" if energy_mode == "forward" else "backward"
    raw_bytes = await file.read()
    mask_bytes = await mask.read() if mask is not None else None
    image, parsed_mask = _decode_and_prepare(raw_bytes, mask_bytes, n_seams)
    orig_h, orig_w = image.shape[:2]

    start_time = time.perf_counter()
    (
        first_result,
        energy_map_b64,
        dp_table_b64,
        dp_annotated_b64,
        seam_overlay_b64,
    ) = _build_first_pass_payload(image, parsed_mask, include_energy_map, mode)

    current = image.copy()
    current_mask = parsed_mask.copy() if parsed_mask is not None else None
    vertical_seams = 0
    horizontal_seams = 0

    for step in range(n_seams):
        res = (
            first_result
            if step == 0
            else find_optimal_seam(current, mask=current_mask, energy_mode=mode)
        )
        carved_work = remove_seam(res["working_image"], res["seam"])
        carved_mask = (
            remove_seam(res["working_mask"], res["seam"])
            if res["working_mask"] is not None
            else None
        )

        if res["direction"] == "horizontal":
            current = cv2.rotate(carved_work, cv2.ROTATE_90_COUNTERCLOCKWISE)
            current_mask = (
                cv2.rotate(carved_mask, cv2.ROTATE_90_COUNTERCLOCKWISE)
                if carved_mask is not None
                else None
            )
            horizontal_seams += 1
        else:
            current = carved_work
            current_mask = carved_mask
            vertical_seams += 1

    elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)
    return _finalize_response(
        file.filename,
        orig_w,
        orig_h,
        current,
        n_seams,
        vertical_seams,
        horizontal_seams,
        elapsed_ms,
        mode,
        first_result,
        energy_map_b64,
        dp_table_b64,
        dp_annotated_b64,
        seam_overlay_b64,
    )


@app.post("/api/carve-stream")
async def carve_image_stream(
    file: UploadFile = File(...),
    mask: Optional[UploadFile] = File(None),
    n_seams: int = Form(30),
    include_energy_map: bool = Form(False),
    energy_mode: str = Form("backward"),
):
    mode = "forward" if energy_mode == "forward" else "backward"
    raw_bytes = await file.read()
    mask_bytes = await mask.read() if mask is not None else None
    image, parsed_mask = _decode_and_prepare(raw_bytes, mask_bytes, n_seams)
    orig_h, orig_w = image.shape[:2]
    filename = file.filename

    def event_stream():
        try:
            start_time = time.perf_counter()
            (
                first_result,
                energy_map_b64,
                dp_table_b64,
                dp_annotated_b64,
                seam_overlay_b64,
            ) = _build_first_pass_payload(image, parsed_mask, include_energy_map, mode)

            current = image.copy()
            current_mask = parsed_mask.copy() if parsed_mask is not None else None
            vertical_seams = 0
            horizontal_seams = 0

            for step in range(n_seams):
                res = (
                    first_result
                    if step == 0
                    else find_optimal_seam(current, mask=current_mask, energy_mode=mode)
                )
                carved_work = remove_seam(res["working_image"], res["seam"])
                carved_mask = (
                    remove_seam(res["working_mask"], res["seam"])
                    if res["working_mask"] is not None
                    else None
                )

                if res["direction"] == "horizontal":
                    current = cv2.rotate(carved_work, cv2.ROTATE_90_COUNTERCLOCKWISE)
                    current_mask = (
                        cv2.rotate(carved_mask, cv2.ROTATE_90_COUNTERCLOCKWISE)
                        if carved_mask is not None
                        else None
                    )
                    horizontal_seams += 1
                else:
                    current = carved_work
                    current_mask = carved_mask
                    vertical_seams += 1

                progress_evt = {
                    "type": "progress",
                    "step": step + 1,
                    "total": n_seams,
                    "direction": res["direction"],
                    "vertical": vertical_seams,
                    "horizontal": horizontal_seams,
                }
                yield f"data: {json.dumps(progress_evt)}\n\n"

            elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)
            payload = _finalize_response(
                filename,
                orig_w,
                orig_h,
                current,
                n_seams,
                vertical_seams,
                horizontal_seams,
                elapsed_ms,
                mode,
                first_result,
                energy_map_b64,
                dp_table_b64,
                dp_annotated_b64,
                seam_overlay_b64,
            )
            yield f"data: {json.dumps({'type': 'done', 'result': payload})}\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'type': 'error', 'detail': str(exc)})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
