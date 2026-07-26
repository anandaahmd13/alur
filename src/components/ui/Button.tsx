import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "success"
  | "toggle"
  | "toggleOn";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-accent text-white hover:bg-accent-hover disabled:opacity-40",
  secondary:
    "bg-surface-overlay text-fg-secondary hover:bg-surface-active hover:text-fg disabled:opacity-40",
  ghost: "text-muted hover:text-fg disabled:opacity-40",
  danger: "text-muted hover:text-status-error disabled:opacity-40",
  success: "bg-success text-white hover:bg-success-hover disabled:opacity-40",
  toggle: "text-muted hover:bg-surface-overlay hover:text-fg",
  toggleOn: "bg-fg text-surface",
};

// Padding only. Font size is a separate prop so a caller can shrink text
// without fighting an equal-specificity utility baked into the size recipe.
const SIZE = {
  xs: "px-2 py-1",
  sm: "px-2.5 py-1.5",
  md: "px-3 py-2.5 font-medium",
} as const;

const TEXT = {
  micro: "text-micro",
  caption: "text-caption",
  xs: "text-xs",
} as const;

const DEFAULT_TEXT: Record<keyof typeof SIZE, keyof typeof TEXT> = {
  xs: "micro",
  sm: "xs",
  md: "xs",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: keyof typeof SIZE;
  text?: keyof typeof TEXT;
}

export function Button({
  variant = "secondary",
  size = "sm",
  text,
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center rounded-lg outline-none",
        "focus-visible:ring-1 focus-visible:ring-focus-ring",
        SIZE[size],
        TEXT[text ?? DEFAULT_TEXT[size]],
        VARIANT[variant],
        className,
      )}
      {...props}
    />
  );
}
