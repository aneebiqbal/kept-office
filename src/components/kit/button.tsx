"use client";

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  iconRight?: ReactNode;
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANT: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-primary-fg border border-primary shadow-card hover:bg-primary/90 active:bg-primary/80",
  secondary:
    "bg-surface text-fg border border-line shadow-card hover:bg-surface-2 hover:border-line-strong active:bg-surface-3",
  ghost:
    "bg-transparent text-fg-muted border border-transparent hover:bg-surface-2 hover:text-fg active:bg-surface-3",
  danger:
    "bg-danger text-danger-fg border border-danger shadow-card hover:bg-danger/90 active:bg-danger/80",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[13px] gap-1.5",
  md: "h-9 px-3.5 text-sm gap-2",
  lg: "h-10 px-4 text-sm gap-2",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "secondary",
      size = "md",
      icon,
      iconRight,
      loading,
      fullWidth,
      disabled,
      children,
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        type="button"
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(
          "inline-flex select-none items-center justify-center whitespace-nowrap rounded-md font-medium outline-none transition-[background-color,border-color,color,transform] duration-150",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
          "active:scale-[0.98]",
          "disabled:cursor-not-allowed disabled:opacity-45",
          SIZE[size],
          VARIANT[variant],
          fullWidth && "w-full",
          className,
        )}
        {...props}
      >
        {loading ? (
          <Loader2 className="shrink-0 animate-spin" size={size === "sm" ? 14 : 16} aria-hidden="true" />
        ) : (
          icon
        )}
        {children != null && <span>{children}</span>}
        {iconRight}
      </button>
    );
  },
);
Button.displayName = "Button";

interface IconButtonProps extends Omit<ButtonProps, "icon" | "children"> {
  /** Required: icon-only buttons need an accessible name. */
  label: string;
  icon: ReactNode;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ className, size = "md", label, icon, ...props }, ref) => {
    return (
      <Button
        ref={ref}
        aria-label={label}
        title={label}
        size={size}
        className={cn(size === "sm" ? "w-8 px-0" : "w-9 px-0", className)}
        icon={icon}
        {...props}
      />
    );
  },
);
IconButton.displayName = "IconButton";
