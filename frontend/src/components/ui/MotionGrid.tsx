import React, { createContext, useContext, useEffect, useState } from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import { cn } from "../../lib/utils";

export type Frame = [number, number][];
export type Frames = Frame[];

interface MotionGridContextValue {
  gridSize: [number, number];
  activeSet: Set<string>;
}

const MotionGridContext = createContext<MotionGridContextValue | null>(null);

interface MotionGridProps {
  gridSize: [number, number];
  frames: Frames;
  duration?: number;
  animate?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const MotionGrid: React.FC<MotionGridProps> = ({
  gridSize,
  frames,
  duration = 160,
  animate = true,
  className,
  children,
}) => {
  const [frameIndex, setFrameIndex] = useState(0);

  useEffect(() => {
    if (!animate || frames.length <= 1) return;
    const timer = setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % frames.length);
    }, duration);
    return () => clearInterval(timer);
  }, [animate, frames.length, duration]);

  const currentFrame = frames[frameIndex] ?? [];
  const activeSet = new Set(currentFrame.map(([r, c]) => `${r}-${c}`));

  return (
    <MotionGridContext.Provider value={{ gridSize, activeSet }}>
      <div
        className={cn("grid w-fit", className)}
        style={{
          gridTemplateColumns: `repeat(${gridSize[1]}, minmax(0, 1fr))`,
        }}
      >
        {children}
      </div>
    </MotionGridContext.Provider>
  );
};

interface MotionGridCellsProps {
  className?: string;
  activeProps?: HTMLMotionProps<"div">;
  inactiveProps?: HTMLMotionProps<"div">;
}

export const MotionGridCells: React.FC<MotionGridCellsProps> = ({
  className,
  activeProps,
  inactiveProps,
}) => {
  const ctx = useContext(MotionGridContext);
  if (!ctx) throw new Error("MotionGridCells must be used inside <MotionGrid />");

  const [rows, cols] = ctx.gridSize;
  const cells: React.ReactNode[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const isActive = ctx.activeSet.has(`${r}-${c}`);
      const motionOverrides = isActive ? activeProps : inactiveProps;

      cells.push(
        <motion.div
          key={`${r}-${c}`}
          data-active={isActive ? "true" : "false"}
          animate={{
            scale: isActive ? 1 : 0.78,
            opacity: isActive ? 1 : 0.28,
          }}
          transition={{ duration: 0.14, ease: "easeOut" }}
          className={cn(
            "aspect-square size-3 transition-colors data-[active=true]:bg-[var(--text-primary)] data-[active=false]:bg-[var(--border-grid)]",
            className
          )}
          {...motionOverrides}
        />
      );
    }
  }

  return <>{cells}</>;
};

/* Seam-carving DP ripple & vertical/horizontal path frames for 7x7 matrix */
const SEAM_CARVING_FRAMES: Frames = [
  [[0, 3], [1, 3], [2, 2], [3, 2], [4, 3], [5, 3], [6, 2]],
  [[0, 4], [1, 3], [2, 3], [3, 2], [4, 2], [5, 3], [6, 4]],
  [[0, 2], [1, 2], [2, 3], [3, 4], [4, 4], [5, 3], [6, 2]],
  [[3, 0], [3, 1], [2, 2], [2, 3], [3, 4], [3, 5], [2, 6]],
  [[4, 0], [3, 1], [3, 2], [4, 3], [4, 4], [3, 5], [3, 6]],
  [[2, 0], [2, 1], [3, 2], [3, 3], [2, 4], [2, 5], [3, 6]],
  [[3, 3]],
  [[2, 3], [3, 2], [3, 4], [4, 3]],
  [[1, 3], [2, 2], [2, 4], [3, 1], [3, 5], [4, 2], [4, 4], [5, 3]],
  [[0, 3], [1, 2], [1, 4], [2, 1], [2, 5], [3, 0], [3, 6], [4, 1], [4, 5], [5, 2], [5, 4], [6, 3]],
];

export const SeamCarvingMotionLoader: React.FC<{
  imageSrc?: string;
  statusText?: string;
  className?: string;
}> = ({ imageSrc, statusText = "Computing Optimal Seams...", className }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "relative flex h-[400px] w-full flex-col items-center justify-center overflow-hidden border border-[var(--border-grid)] bg-[var(--bg-media)] p-6",
        className
      )}
    >
      {imageSrc && (
        <img
          src={imageSrc}
          alt="Processing preview"
          className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-55 blur-md"
        />
      )}

      <div className="relative z-10 flex flex-col items-center gap-5 border border-[var(--border-grid)] bg-[var(--bg-body)]/95 px-8 py-7 shadow-lg">
        <MotionGrid
          gridSize={[7, 7]}
          frames={SEAM_CARVING_FRAMES}
          duration={150}
          className="gap-1.5"
        >
          <MotionGridCells className="size-3.5" />
        </MotionGrid>

        <div className="space-y-1 text-center">
          <p className="sg-body font-semibold text-[var(--text-primary)]">
            {statusText}
          </p>
          <p className="sg-label">
            DP Cost Table • Energy Minimization
          </p>
        </div>
      </div>
    </div>
  );
};
