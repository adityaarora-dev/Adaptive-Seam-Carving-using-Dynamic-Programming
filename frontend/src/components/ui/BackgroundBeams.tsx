import React, { useMemo } from "react";
import { motion } from "framer-motion";
import { cn } from "../../lib/utils";

const PATH_COUNT = 12;

export const BackgroundBeams: React.FC<{
  active?: boolean;
  isDark?: boolean;
  className?: string;
}> = React.memo(({ active = false, isDark = false, className }) => {
  const paths = useMemo(
    () =>
      Array.from({ length: PATH_COUNT }, (_, i) => {
        const dx = i * 18;
        const dy = i * -20;
        return `M${-380 + dx} ${-189 + dy}C${-380 + dx} ${-189 + dy} ${-312 + dx} ${216 + dy} ${152 + dx} ${343 + dy}C${616 + dx} ${470 + dy} ${684 + dx} ${875 + dy} ${684 + dx} ${875 + dy}`;
      }),
    []
  );

  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-0 z-0 flex h-full w-full items-center justify-center overflow-hidden [mask-image:radial-gradient(ellipse_at_center,white_58%,transparent_96%)]",
        className
      )}
    >
      <svg
        className={cn(
          "pointer-events-none absolute z-0 h-full w-full transition-opacity duration-700 will-change-transform",
          active ? "opacity-85" : isDark ? "opacity-65" : "opacity-50"
        )}
        viewBox="0 0 696 316"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {paths.map((path, index) => (
          <React.Fragment key={index}>
            <path
              d={path}
              stroke={isDark ? "#27272a" : "#525252"}
              strokeOpacity={isDark ? "0.35" : "0.14"}
              strokeWidth="0.4"
            />
            <motion.path
              d={path}
              stroke={isDark ? "url(#dark-obsidian-beam)" : "url(#thin-blue-noir-beam)"}
              strokeOpacity={active ? 0.75 : isDark ? 0.45 : 0.38}
              strokeWidth={active ? "1.05" : isDark ? "0.8" : "0.65"}
              strokeLinecap="round"
              initial={{ pathLength: 0.28, pathOffset: 0 }}
              animate={{ pathOffset: [0, 1] }}
              transition={{
                duration: active ? 4.5 + (index % 3) * 0.9 : 11 + (index % 4) * 1.5,
                repeat: Infinity,
                ease: "linear",
                delay: (index % 5) * 0.7,
              }}
            />
          </React.Fragment>
        ))}

        <defs>
          <linearGradient
            id="thin-blue-noir-beam"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <stop offset="0%" stopColor="#93c5fd" stopOpacity="0" />
            <stop offset="35%" stopColor="#60a5fa" stopOpacity="0.55" />
            <stop offset="70%" stopColor="#1e293b" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#1a1a1a" stopOpacity="0" />
          </linearGradient>

          <linearGradient
            id="dark-obsidian-beam"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <stop offset="0%" stopColor="#52525b" stopOpacity="0" />
            <stop offset="35%" stopColor="#a1a1aa" stopOpacity="0.7" />
            <stop offset="70%" stopColor="#e4e4e7" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#52525b" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
});

BackgroundBeams.displayName = "BackgroundBeams";
