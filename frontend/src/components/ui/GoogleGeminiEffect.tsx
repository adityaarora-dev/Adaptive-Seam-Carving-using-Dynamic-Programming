import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "../../lib/utils";

interface GoogleGeminiEffectProps {
  active?: boolean;
  completed?: boolean;
  liveProgress?: number | null;
  liveStatusDetail?: string;
  originalSrc?: string;
  carvedSrc?: string | null;
  energySrc?: string | null;
  dpTableSrc?: string | null;
  dpAnnotatedSrc?: string | null;
  seamOverlaySrc?: string | null;
  className?: string;
}

const PIPELINE_STEPS = [
  { step: "01", title: "Sobel Energy", desc: "∇I gradient magnitude", role: "energy" as const },
  { step: "02", title: "DP Cost Table", desc: "M[i][j] cumulative min", role: "matrix" as const },
  { step: "03", title: "Adaptive Choice", desc: "min(Vertical, 90° Horiz)", role: "seam" as const },
  { step: "04", title: "Content Preserved", desc: "Seam removed cleanly", role: "carved" as const },
];

export const GoogleGeminiEffect: React.FC<GoogleGeminiEffectProps> = ({
  active = false,
  completed = false,
  liveProgress = null,
  liveStatusDetail,
  originalSrc,
  carvedSrc,
  energySrc,
  dpTableSrc,
  dpAnnotatedSrc,
  seamOverlaySrc,
  className,
}) => {
  const [hoveredStep, setHoveredStep] = useState<string | null>(null);

  const clampedPct =
    completed && !active
      ? 100
      : active && liveProgress !== null
      ? Math.max(0, Math.min(100, Math.round(liveProgress)))
      : 0;

  const getStepPreview = (role: "energy" | "matrix" | "seam" | "carved") => {
    if (role === "matrix") {
      return {
        src: dpAnnotatedSrc || dpTableSrc || originalSrc,
        tag: dpAnnotatedSrc ? "DP Table — Cell Values" : "DP Matrix Preview",
        wide: true,
      };
    }
    if (role === "energy") {
      return {
        src: energySrc || originalSrc,
        tag: energySrc ? "Sobel Energy Map" : "Input Reference",
        wide: false,
      };
    }
    if (role === "seam") {
      return {
        src: seamOverlaySrc || originalSrc,
        tag: seamOverlaySrc ? "Optimal Seam (Red)" : "Original Input",
        wide: false,
      };
    }
    return {
      src: carvedSrc || originalSrc,
      tag: carvedSrc ? "Carved Result" : "Input Preview",
      wide: false,
    };
  };

  return (
    <div
      className={cn(
        "sg-tile relative overflow-visible p-6 transition-colors duration-200",
        active && "border-[var(--border-accent)]",
        className
      )}
    >
      <div className="relative z-10 mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-grid)] pb-4">
        <div>
          <p className="sg-label">Dynamic Programming Pipeline</p>
          <h3 className="sg-heading mt-1">
            {active
              ? liveStatusDetail || "Active Seam Carving — Computing Optimal Paths..."
              : completed
              ? "Execution Complete — Optimal Seams Removed"
              : "Dynamic Programming Execution Flow"}
          </h3>
        </div>
        <span
          className={cn(
            "border px-3 py-1 font-mono text-[11px] uppercase tracking-wider transition-colors",
            active
              ? "border-[var(--text-primary)] bg-[var(--text-primary)] font-semibold text-[var(--text-inverse)]"
              : "border-[var(--border-grid)] bg-[var(--bg-body)] text-[var(--text-muted)]"
          )}
        >
          {active ? `${clampedPct}% LIVE` : completed ? "100% DONE" : "O(W·H) per seam"}
        </span>
      </div>

      {/* True Live SSE Progress Bar */}
      <div className="mb-6 space-y-2">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
          <span>
            {active
              ? liveStatusDetail || "Streaming Seam Updates..."
              : completed
              ? "All Seams Processed — Hover Any Step Below to Inspect"
              : "Ready"}
          </span>
          <span>{clampedPct}%</span>
        </div>

        <div className="relative h-2 w-full overflow-hidden border border-[var(--border-grid)] bg-[var(--bg-elevated)]">
          <motion.div
            className="h-full origin-left bg-[var(--text-primary)] will-change-transform"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: clampedPct / 100 }}
            transition={{ duration: 0.16, ease: "linear" }}
          />
          {active && (
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-28 bg-gradient-to-r from-transparent via-[var(--bg-body)]/55 to-transparent will-change-transform"
              animate={{ x: ["-100%", "600%"] }}
              transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
            />
          )}
        </div>
      </div>

      {/* Pipeline Stage Grid with Exact Review-Paper Hover & Tap Previews */}
      <div className="relative z-10 grid grid-cols-2 border-t border-l border-[var(--border-grid)] md:grid-cols-4">
        {PIPELINE_STEPS.map((item, idx) => {
          const isHovered = hoveredStep === item.step;
          const preview = getStepPreview(item.role);

          return (
            <div
              key={item.step}
              onMouseEnter={() => setHoveredStep(item.step)}
              onMouseLeave={() => setHoveredStep(null)}
              onClick={() =>
                setHoveredStep((prev) => (prev === item.step ? null : item.step))
              }
              className={cn(
                "relative cursor-pointer border-r border-b border-[var(--border-grid)] p-4 transition-colors duration-200",
                isHovered
                  ? "bg-[var(--bg-elevated)]"
                  : completed
                  ? "bg-[var(--bg-body)]"
                  : "bg-[var(--card-bg)]"
              )}
            >
              <AnimatePresence>
                {isHovered && preview.src && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.9 }}
                    animate={{ opacity: 1, y: -8, scale: 1, rotate: idx % 2 === 0 ? -1.5 : 1.5 }}
                    exit={{ opacity: 0, y: 8, scale: 0.92 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className={cn(
                      "pointer-events-none absolute bottom-full left-1/2 z-30 mb-1 -translate-x-1/2 overflow-hidden rounded-[6px] border border-[var(--text-primary)]/60 bg-[var(--bg-body)] p-1.5 shadow-lg will-change-transform",
                      preview.wide ? "w-80" : "w-56"
                    )}
                  >
                    <div className="w-full overflow-hidden rounded-[4px] bg-[#0d0d1a]">
                      <img
                        src={preview.src}
                        alt={preview.tag}
                        decoding="async"
                        className="h-32 w-full object-contain"
                      />
                    </div>
                    <p className="mt-1 text-center font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                      {preview.tag}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {item.step}
                </span>
                <span className="font-mono text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
                  {completed ? "Hover here ↑" : "Hover"}
                </span>
              </div>
              <p className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">
                {item.title}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                {item.desc}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
