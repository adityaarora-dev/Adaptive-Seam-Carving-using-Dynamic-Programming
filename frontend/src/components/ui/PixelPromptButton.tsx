import React from "react";
import { cn } from "../../lib/utils";

interface PixelPromptButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  loading?: boolean;
  className?: string;
}

export const PixelPromptButton: React.FC<PixelPromptButtonProps> = ({
  children,
  loading = false,
  className,
  disabled,
  ...props
}) => {
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        "group relative inline-flex cursor-pointer items-center justify-center gap-2.5 overflow-hidden border border-[var(--text-primary)] bg-[var(--text-primary)] px-6 py-3.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-inverse)] transition-all duration-200 hover:bg-[var(--accent-hover)] active:scale-[0.995] disabled:cursor-not-allowed disabled:opacity-45",
        className
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-700 group-hover:translate-x-full"
      />
      <span className="relative z-10 flex items-center gap-2">{children}</span>
    </button>
  );
};
