import React, { useState } from "react";
import { motion } from "framer-motion";
import { cn } from "../../lib/utils";

interface ImagesBadgeProps {
  images: (string | { src: string; label?: string })[];
  text?: string;
  onDownloadZip?: () => void;
  className?: string;
  folderSize?: { width: number; height: number };
  teaserImageSize?: { width: number; height: number };
  hoverImageSize?: { width: number; height: number };
  hoverTranslateY?: number;
  hoverSpread?: number;
  hoverRotation?: number;
}

export const ImagesBadge: React.FC<ImagesBadgeProps> = ({
  images,
  text = "Download ZIP Bundle",
  onDownloadZip,
  className,
  folderSize = { width: 42, height: 30 },
  teaserImageSize = { width: 28, height: 20 },
  hoverImageSize = { width: 64, height: 44 },
  hoverTranslateY = -42,
  hoverSpread = 26,
  hoverRotation = 15,
}) => {
  const [hovered, setHovered] = useState(false);

  const normalizedImages = images.slice(0, 3).map((item, idx) =>
    typeof item === "string"
      ? { src: item, label: `Preview ${idx + 1}` }
      : { src: item.src, label: item.label || `Preview ${idx + 1}` }
  );

  const tabWidth = folderSize.width * 0.42;
  const tabHeight = Math.max(5, Math.round(folderSize.height * 0.18));

  return (
    <button
      type="button"
      onClick={onDownloadZip}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        "group relative inline-flex cursor-pointer items-center gap-3.5 border border-[var(--border-grid)] bg-[var(--bg-body)] px-4 py-2 transition-colors hover:border-[var(--text-primary)] hover:bg-[var(--bg-elevated)]",
        className
      )}
    >
      {/* Aceternity Folder + Fanning Teaser Images */}
      <div
        className="relative flex items-end justify-center"
        style={{
          width: folderSize.width,
          height: folderSize.height + tabHeight,
          perspective: "600px",
        }}
      >
        {/* Folder Back Plate */}
        <div
          className="relative rounded-b-[4px] rounded-tr-[4px] border border-[var(--text-primary)]/40 bg-[var(--border-grid)] shadow-xs"
          style={{
            width: folderSize.width,
            height: folderSize.height,
          }}
        >
          {/* Folder Top Tab */}
          <div
            className="absolute left-0 rounded-t-[3px] border-x border-t border-[var(--text-primary)]/40 bg-[var(--border-grid)]"
            style={{
              top: -tabHeight,
              width: tabWidth,
              height: tabHeight,
            }}
          />
        </div>

        {/* Fanned Preview Images */}
        {normalizedImages.map((img, idx) => {
          const total = normalizedImages.length;
          const centerOffset = idx - (total - 1) / 2;
          const restY = -Math.round(folderSize.height * 0.35) - idx * 2;
          const restRotate = centerOffset * 6;

          return (
            <motion.div
              key={`${img.label}-${idx}`}
              initial={false}
              animate={{
                width: hovered ? hoverImageSize.width : teaserImageSize.width,
                height: hovered ? hoverImageSize.height : teaserImageSize.height,
                x: hovered ? centerOffset * hoverSpread : centerOffset * 4,
                y: hovered ? hoverTranslateY - Math.abs(centerOffset) * 3 : restY,
                rotate: hovered ? centerOffset * hoverRotation : restRotate,
              }}
              transition={{
                type: "spring",
                stiffness: 260,
                damping: 20,
                mass: 0.85,
              }}
              style={{ zIndex: 10 + idx }}
              className="pointer-events-none absolute bottom-1 overflow-hidden rounded-[4px] border border-[var(--text-primary)]/50 bg-[var(--bg-body)] shadow-md"
            >
              <img
                src={img.src}
                alt={img.label}
                className="h-full w-full object-cover"
              />
            </motion.div>
          );
        })}

        {/* Folder Front Flap */}
        <motion.div
          animate={{
            rotateX: hovered ? -38 : 0,
            skewX: hovered ? -6 : 0,
          }}
          transition={{ type: "spring", stiffness: 280, damping: 22 }}
          style={{
            width: folderSize.width,
            height: Math.round(folderSize.height * 0.78),
            transformOrigin: "bottom center",
            zIndex: 30,
          }}
          className="pointer-events-none absolute bottom-0 rounded-[4px] border border-[var(--text-primary)]/70 bg-[var(--text-primary)]"
        />
      </div>

      <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
        {text}
      </span>
    </button>
  );
};
