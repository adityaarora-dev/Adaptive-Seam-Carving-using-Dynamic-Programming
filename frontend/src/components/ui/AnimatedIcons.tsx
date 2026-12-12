import React, { createContext, useContext, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  ImagePlus,
  Layers,
  Moon,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Zap,
  type LucideProps,
} from "lucide-react";

interface AnimateIconContextValue {
  active: boolean;
}

const AnimateIconContext = createContext<AnimateIconContextValue | null>(null);

interface AnimateIconProps {
  children: React.ReactNode;
  animate?: boolean;
  animateOnHover?: boolean;
  animateOnTap?: boolean;
  className?: string;
}

export const AnimateIcon: React.FC<AnimateIconProps> = ({
  children,
  animate = false,
  animateOnHover = false,
  animateOnTap = false,
  className,
}) => {
  const [hovered, setHovered] = useState(false);
  const [tapped, setTapped] = useState(false);

  const isActive =
    animate || (animateOnHover && hovered) || (animateOnTap && tapped);

  return (
    <AnimateIconContext.Provider value={{ active: isActive }}>
      <span
        onMouseEnter={() => animateOnHover && setHovered(true)}
        onMouseLeave={() => animateOnHover && setHovered(false)}
        onMouseDown={() => animateOnTap && setTapped(true)}
        onMouseUp={() => animateOnTap && setTapped(false)}
        className={className ?? "inline-flex items-center justify-center"}
      >
        {children}
      </span>
    </AnimateIconContext.Provider>
  );
};

interface AnimatedIconProps extends LucideProps {
  animate?: boolean;
  animateOnHover?: boolean;
}

function createAnimatedIcon(
  Icon: React.ComponentType<LucideProps>,
  activeMotion: {
    rotate?: number | number[];
    scale?: number | number[];
    x?: number | number[];
    y?: number | number[];
  }
) {
  const Wrapped: React.FC<AnimatedIconProps> = ({
    animate = false,
    animateOnHover = false,
    className,
    ...props
  }) => {
    const parentCtx = useContext(AnimateIconContext);
    const [hovered, setHovered] = useState(false);
    const active = animate || parentCtx?.active || (animateOnHover && hovered);

    return (
      <motion.span
        onMouseEnter={() => animateOnHover && setHovered(true)}
        onMouseLeave={() => animateOnHover && setHovered(false)}
        animate={active ? activeMotion : { rotate: 0, scale: 1, x: 0, y: 0 }}
        transition={{ type: "spring", stiffness: 360, damping: 18 }}
        className="inline-flex items-center justify-center"
      >
        <Icon className={className} {...props} />
      </motion.span>
    );
  };

  return Wrapped;
}

export const AnimatedLayers = createAnimatedIcon(Layers, { scale: 1.12, y: -1.5 });
export const AnimatedZap = createAnimatedIcon(Zap, { scale: 1.16, rotate: -10 });
export const AnimatedDownload = createAnimatedIcon(Download, { y: 2.5 });
export const AnimatedImagePlus = createAnimatedIcon(ImagePlus, { scale: 1.1, rotate: -4 });
export const AnimatedSlidersHorizontal = createAnimatedIcon(SlidersHorizontal, { x: 2 });
export const AnimatedSparkles = createAnimatedIcon(Sparkles, { rotate: 18, scale: 1.15 });
export const AnimatedArrowUpRight = createAnimatedIcon(ArrowUpRight, { x: 2, y: -2 });
export const AnimatedChevronLeft = createAnimatedIcon(ChevronLeft, { x: -2.5 });
export const AnimatedChevronRight = createAnimatedIcon(ChevronRight, { x: 2.5 });
export const AnimatedSun = createAnimatedIcon(Sun, { rotate: 45, scale: 1.12 });
export const AnimatedMoon = createAnimatedIcon(Moon, { rotate: -20, scale: 1.12 });
