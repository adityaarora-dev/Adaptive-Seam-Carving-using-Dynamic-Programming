import React, { createContext, useCallback, useContext, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "../../lib/utils";
import { AnimatedChevronLeft, AnimatedChevronRight } from "./AnimatedIcons";

interface CarouselContextValue {
  index: number;
  count: number;
  setIndex: (next: number) => void;
  next: () => void;
  prev: () => void;
  canNext: boolean;
  canPrev: boolean;
}

const CarouselContext = createContext<CarouselContextValue | null>(null);

export function useCarousel() {
  const ctx = useContext(CarouselContext);
  if (!ctx) throw new Error("useCarousel must be used inside <Carousel />");
  return ctx;
}

interface CarouselProps {
  children: React.ReactNode;
  count: number;
  activeIndex?: number;
  onSlideChange?: (index: number) => void;
  loop?: boolean;
  className?: string;
}

export const Carousel: React.FC<CarouselProps> = ({
  children,
  count,
  activeIndex,
  onSlideChange,
  loop = true,
  className,
}) => {
  const [internalIndex, setInternalIndex] = useState(0);
  const index = activeIndex ?? internalIndex;

  const setIndex = useCallback(
    (nextIdx: number) => {
      if (count <= 0) return;
      const clamped = loop
        ? ((nextIdx % count) + count) % count
        : Math.max(0, Math.min(nextIdx, count - 1));
      if (activeIndex === undefined) {
        setInternalIndex(clamped);
      }
      onSlideChange?.(clamped);
    },
    [activeIndex, count, loop, onSlideChange]
  );

  const canNext = loop || index < count - 1;
  const canPrev = loop || index > 0;

  const next = useCallback(() => {
    if (canNext) setIndex(index + 1);
  }, [canNext, index, setIndex]);

  const prev = useCallback(() => {
    if (canPrev) setIndex(index - 1);
  }, [canPrev, index, setIndex]);

  return (
    <CarouselContext.Provider
      value={{ index, count, setIndex, next, prev, canNext, canPrev }}
    >
      <div
        role="region"
        aria-roledescription="carousel"
        className={cn("relative w-full select-none", className)}
      >
        {children}
      </div>
    </CarouselContext.Provider>
  );
};

export const CarouselContent: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => {
  const { index, next, prev } = useCarousel();

  return (
    <div className={cn("overflow-hidden", className)}>
      <motion.div
        className="flex w-full cursor-grab will-change-transform active:cursor-grabbing"
        animate={{ x: `-${index * 100}%` }}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.14}
        onDragEnd={(_, info) => {
          if (info.offset.x < -45 || info.velocity.x < -250) {
            next();
          } else if (info.offset.x > 45 || info.velocity.x > 250) {
            prev();
          }
        }}
      >
        {children}
      </motion.div>
    </div>
  );
};

export const CarouselItem: React.FC<{
  children: React.ReactNode;
  itemIndex: number;
  className?: string;
}> = ({ children, itemIndex, className }) => {
  const { index } = useCarousel();
  const isActive = index === itemIndex;

  return (
    <motion.div
      role="group"
      aria-roledescription="slide"
      className={cn("w-full shrink-0 will-change-transform", className)}
      animate={{
        scale: isActive ? 1 : 0.96,
        opacity: isActive ? 1 : 0.45,
      }}
      transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
};

export const CarouselPrevious: React.FC<{ className?: string }> = ({
  className,
}) => {
  const { prev, canPrev } = useCarousel();

  return (
    <button
      type="button"
      onClick={prev}
      disabled={!canPrev}
      aria-label="Previous slide"
      className={cn(
        "flex h-9 w-9 items-center justify-center border border-[var(--border-grid)] bg-[var(--bg-body)] text-[var(--text-primary)] transition-colors hover:bg-[var(--text-primary)] hover:text-[var(--text-inverse)] disabled:cursor-not-allowed disabled:opacity-35",
        className
      )}
    >
      <AnimatedChevronLeft className="h-4 w-4" animateOnHover />
    </button>
  );
};

export const CarouselNext: React.FC<{ className?: string }> = ({
  className,
}) => {
  const { next, canNext } = useCarousel();

  return (
    <button
      type="button"
      onClick={next}
      disabled={!canNext}
      aria-label="Next slide"
      className={cn(
        "flex h-9 w-9 items-center justify-center border border-[var(--border-grid)] bg-[var(--bg-body)] text-[var(--text-primary)] transition-colors hover:bg-[var(--text-primary)] hover:text-[var(--text-inverse)] disabled:cursor-not-allowed disabled:opacity-35",
        className
      )}
    >
      <AnimatedChevronRight className="h-4 w-4" animateOnHover />
    </button>
  );
};

export const CarouselDots: React.FC<{
  labels?: string[];
  className?: string;
}> = ({ labels, className }) => {
  const { index, count, setIndex } = useCarousel();

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      {Array.from({ length: count }).map((_, i) => {
        const active = i === index;
        return (
          <button
            key={i}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={labels?.[i] ? `Go to ${labels[i]}` : `Slide ${i + 1}`}
            className={cn(
              "h-2 transition-all duration-300 ease-out",
              active
                ? "w-7 bg-[var(--text-primary)]"
                : "w-2 bg-[var(--border-grid)] hover:bg-[var(--text-muted)]"
            )}
          />
        );
      })}
    </div>
  );
};
