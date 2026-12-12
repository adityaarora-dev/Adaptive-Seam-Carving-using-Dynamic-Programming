import React, { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";

interface ImageLoupeProps {
  src: string;
  alt: string;
  enabled: boolean;
  zoom?: number;
  lensSize?: number;
  className?: string;
}

export const ImageLoupe: React.FC<ImageLoupeProps> = ({
  src,
  alt,
  enabled,
  zoom = 3,
  lensSize = 64,
  className,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!enabled) setVisible(false);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [enabled]);

  const updateLensPosition = (clientX: number, clientY: number) => {
    const container = containerRef.current;
    const img = imgRef.current;
    const lens = lensRef.current;
    if (!container || !img || !lens || !img.naturalWidth || !img.naturalHeight) return;

    const rect = container.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;

    // Exact rendered bounds of an object-contain image inside container
    const cw = rect.width;
    const ch = rect.height;
    const imgAspect = img.naturalWidth / img.naturalHeight;
    const boxAspect = cw / ch;

    let rw = cw;
    let rh = ch;
    let ox = 0;
    let oy = 0;

    if (imgAspect > boxAspect) {
      rh = cw / imgAspect;
      oy = (ch - rh) / 2;
    } else {
      rw = ch * imgAspect;
      ox = (cw - rw) / 2;
    }

    const rx = mx - ox;
    const ry = my - oy;

    const bgX = -(rx * zoom - lensSize / 2);
    const bgY = -(ry * zoom - lensSize / 2);

    lens.style.transform = `translate3d(${mx - lensSize / 2}px, ${my - lensSize / 2}px, 0)`;
    lens.style.backgroundSize = `${rw * zoom}px ${rh * zoom}px`;
    lens.style.backgroundPosition = `${bgX}px ${bgY}px`;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enabled) return;
    if (!visible) setVisible(true);

    const { clientX, clientY } = e;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      updateLensPosition(clientX, clientY);
    });
  };

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setVisible(false)}
      className={cn(
        "relative inline-block overflow-hidden",
        enabled && "cursor-none touch-none",
        className
      )}
    >
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        decoding="async"
        className="block h-[400px] w-full select-none object-contain sm:h-[460px]"
        draggable={false}
      />

      {enabled && (
        <div
          ref={lensRef}
          aria-hidden="true"
          style={{
            width: lensSize,
            height: lensSize,
            left: 0,
            top: 0,
            backgroundImage: `url("${src}")`,
            backgroundRepeat: "no-repeat",
            backgroundColor: "transparent",
            boxShadow:
              "0 10px 30px rgba(0, 0, 0, 0.25), inset 0 0 0 1px rgba(255, 255, 255, 0.5), inset 0 12px 24px rgba(255, 255, 255, 0.14)",
            opacity: visible ? 1 : 0,
          }}
          className="pointer-events-none absolute z-30 rounded-full border border-white/45 transition-opacity duration-150 will-change-transform"
        />
      )}
    </div>
  );
};
