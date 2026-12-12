import React, { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, Plus, Shield, Trash2, X } from "lucide-react";
import { cn } from "../../lib/utils";

export type BrushMode = "off" | "protect" | "remove" | "erase";

interface MaskCanvasProps {
  imageSrc: string;
  imageWidth: number;
  imageHeight: number;
  brushMode: BrushMode;
  brushSize: number;
  onBrushModeChange: (mode: BrushMode) => void;
  onBrushSizeChange: (size: number) => void;
  onMaskChange: (hasMask: boolean, exportMask: () => Promise<Blob | null>) => void;
}

export const MaskCanvas: React.FC<MaskCanvasProps> = ({
  imageSrc,
  imageWidth,
  imageHeight,
  brushMode,
  brushSize,
  onBrushModeChange,
  onBrushSizeChange,
  onMaskChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const brushCursorRef = useRef<HTMLDivElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [hasStrokes, setHasStrokes] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [cursorVisible, setCursorVisible] = useState(false);
  const [showBrushPreview, setShowBrushPreview] = useState(false);
  const previewTimerRef = useRef<number | null>(null);

  const triggerBrushPreview = () => {
    setShowBrushPreview(true);
    if (previewTimerRef.current !== null) window.clearTimeout(previewTimerRef.current);
    previewTimerRef.current = window.setTimeout(() => setShowBrushPreview(false), 900);
  };

  const exportMask = useCallback(async (): Promise<Blob | null> => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokes) return null;
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/png");
    });
  }, [hasStrokes]);

  const clearMask = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStrokes(false);
    onMaskChange(false, async () => null);
  }, [onMaskChange]);

  useEffect(() => {
    clearMask();
  }, [imageSrc, imageWidth, imageHeight, clearMask]);

  useEffect(() => {
    onMaskChange(hasStrokes, exportMask);
  }, [hasStrokes, exportMask, onMaskChange]);

  // Close expanded full-page zoom on Esc
  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [expanded]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    return { x, y };
  };

  const checkHasRemainingStrokes = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] > 10) {
        setHasStrokes(true);
        return;
      }
    }
    setHasStrokes(false);
  };

  const drawSegment = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const scaleRatio = Math.max(1, canvas.width / 420);
    const radius = brushSize * scaleRatio;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = radius;

    if (brushMode === "erase") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
    } else if (brushMode === "protect") {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = "rgba(22, 163, 74, 0.72)";
    } else if (brushMode === "remove") {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = "rgba(220, 38, 38, 0.72)";
    }

    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.restore();

    if (brushMode !== "erase") {
      setHasStrokes(true);
    }
  };

  const updateBrushCursor = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const cursorEl = brushCursorRef.current;
    if (!canvas || !cursorEl || brushMode === "off") return;

    const rect = canvas.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const scaleRatio = Math.max(1, canvas.width / 420);
    const canvasDiameter = brushSize * scaleRatio;
    const cssDiameter = Math.max(6, canvasDiameter * (rect.width / canvas.width));

    cursorEl.style.width = `${cssDiameter}px`;
    cursorEl.style.height = `${cssDiameter}px`;
    cursorEl.style.transform = `translate3d(${cx - cssDiameter / 2}px, ${cy - cssDiameter / 2}px, 0)`;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (brushMode === "off") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCoords(e);
    lastPointRef.current = pt;
    updateBrushCursor(e);
    drawSegment(pt, { x: pt.x + 0.01, y: pt.y + 0.01 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (brushMode === "off") return;
    if (!cursorVisible) setCursorVisible(true);
    updateBrushCursor(e);
    if (!drawingRef.current || !lastPointRef.current) return;
    const pt = getCoords(e);
    drawSegment(lastPointRef.current, pt);
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
    if (brushMode === "erase") {
      checkHasRemainingStrokes();
    }
  };

  return (
    <div
      onClick={(e) => {
        if (expanded && e.target === e.currentTarget) {
          setExpanded(false);
        }
      }}
      className={cn(
        expanded
          ? "fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/80 p-4 backdrop-blur-sm sm:p-8"
          : "flex h-full w-full flex-1 flex-col items-center justify-start gap-3"
      )}
    >
      {/* Mask Brush + Fullscreen Zoom Toolbar */}
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 border border-[var(--border-grid)] bg-[var(--bg-body)] px-3 py-2",
          expanded ? "w-full max-w-6xl" : "w-full"
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onBrushModeChange(brushMode === "protect" ? "off" : "protect")}
            className={cn(
              "inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors",
              brushMode === "protect"
                ? "border-[#16a34a] bg-[#16a34a] font-semibold text-white"
                : "border-[var(--border-grid)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[#16a34a]"
            )}
          >
            <Shield className="h-3 w-3" />
            Protect
          </button>

          <button
            type="button"
            onClick={() => onBrushModeChange(brushMode === "remove" ? "off" : "remove")}
            className={cn(
              "inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors",
              brushMode === "remove"
                ? "border-[#dc2626] bg-[#dc2626] font-semibold text-white"
                : "border-[var(--border-grid)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[#dc2626]"
            )}
          >
            <Eraser className="h-3 w-3" />
            Remove
          </button>

          {hasStrokes && (
            <>
              <button
                type="button"
                onClick={() => onBrushModeChange(brushMode === "erase" ? "off" : "erase")}
                className={cn(
                  "border px-2 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors",
                  brushMode === "erase"
                    ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--text-inverse)]"
                    : "border-[var(--border-grid)] bg-[var(--bg-body)] text-[var(--text-secondary)]"
                )}
              >
                Eraser
              </button>
              <button
                type="button"
                onClick={clearMask}
                className="inline-flex items-center gap-1 border border-[var(--border-grid)] bg-[var(--bg-body)] px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
              >
                <Trash2 className="h-3 w-3" />
                Clear
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
              Brush {brushSize}px
            </span>
            <input
              type="range"
              min={6}
              max={40}
              value={brushSize}
              onMouseEnter={() => setShowBrushPreview(true)}
              onMouseLeave={() => setShowBrushPreview(false)}
              onPointerDown={() => setShowBrushPreview(true)}
              onPointerUp={() => setShowBrushPreview(false)}
              onBlur={() => setShowBrushPreview(false)}
              onChange={(e) => {
                onBrushSizeChange(Number(e.target.value));
                triggerBrushPreview();
              }}
              className="h-1 w-20 cursor-pointer appearance-none bg-[var(--border-grid)] accent-[var(--text-primary)]"
            />
            {showBrushPreview && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-full right-0 z-50 mt-2 flex h-16 w-16 items-center justify-center border border-[var(--border-strong,var(--border-grid))] bg-[var(--bg-body)] shadow-xl"
              >
                <span
                  style={{
                    width: brushSize,
                    height: brushSize,
                  }}
                  className={cn(
                    "rounded-full border-2 transition-all duration-75",
                    brushMode === "protect"
                      ? "border-[#16a34a] bg-[#16a34a]/50"
                      : brushMode === "remove"
                      ? "border-[#dc2626] bg-[#dc2626]/50"
                      : "border-[var(--text-primary)] bg-[var(--text-primary)]/20"
                  )}
                />
              </div>
            )}
          </div>

          {!expanded ? (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              title="Expand full image (+)"
              aria-label="Expand image full screen"
              className="inline-flex items-center gap-1 border border-[var(--border-grid)] bg-[var(--bg-elevated)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-primary)] transition-colors hover:bg-[var(--text-primary)] hover:text-[var(--text-inverse)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Zoom
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setExpanded(false)}
              title="Close (Esc)"
              aria-label="Close expanded view"
              className="inline-flex items-center gap-1 border border-[var(--text-primary)] bg-[var(--text-primary)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-inverse)]"
            >
              <X className="h-3.5 w-3.5" />
              Esc
            </button>
          )}
        </div>
      </div>

      {/* Image + Same Pixel-Aligned Canvas (Scales small samples up while keeping 1:1 pixel ratio) */}
      <div className="relative flex w-full flex-1 items-center justify-center overflow-hidden">
        <div
          style={{
            aspectRatio: `${imageWidth || 4} / ${imageHeight || 3}`,
            width: expanded
              ? `min(92vw, calc(80vh * ${(imageWidth || 4) / (imageHeight || 3)}))`
              : `min(100%, ${Math.round((480 * (imageWidth || 4)) / (imageHeight || 3))}px)`,
          }}
          className="relative overflow-hidden border border-[var(--border-grid)] bg-[var(--bg-body)]"
        >
          <img
            src={imageSrc}
            alt="Selected preview"
            decoding="async"
            className="block h-full w-full select-none object-fill"
            draggable={false}
          />
          <canvas
            ref={canvasRef}
            width={imageWidth || 400}
            height={imageHeight || 300}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              handlePointerUp();
              setCursorVisible(false);
            }}
            onPointerCancel={handlePointerUp}
            className={cn(
              "absolute inset-0 h-full w-full touch-none",
              brushMode === "off" ? "pointer-events-none" : "cursor-none"
            )}
          />
          {brushMode !== "off" && (
            <div
              ref={brushCursorRef}
              aria-hidden="true"
              style={{
                left: 0,
                top: 0,
                opacity: cursorVisible ? 1 : 0,
              }}
              className={cn(
                "pointer-events-none absolute z-20 rounded-full border-2 transition-opacity duration-100 will-change-transform",
                brushMode === "protect"
                  ? "border-[#16a34a] bg-[#16a34a]/30"
                  : brushMode === "remove"
                  ? "border-[#dc2626] bg-[#dc2626]/30"
                  : "border-dashed border-white bg-black/25"
              )}
            />
          )}
        </div>
      </div>
    </div>
  );
};
