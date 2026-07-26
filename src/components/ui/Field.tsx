import type {
  InputHTMLAttributes,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { cn } from "../../lib/cn";

// Font size is a prop, never part of the base recipe: two font-size utilities
// on one element resolve by emission order, not by author intent.
const TEXT = {
  micro: "text-micro",
  caption: "text-caption",
  xs: "text-xs",
} as const;

const PAD = {
  compact: "px-2 py-1",
  normal: "px-2.5 py-2",
} as const;

export type FieldText = keyof typeof TEXT;

// design.md §10: translucent field over the surface, not an opaque box.
const base =
  "rounded-lg border border-border text-fg placeholder:text-faint outline-none " +
  "focus-visible:border-accent focus-visible:bg-accent/10 " +
  "focus-visible:ring-1 focus-visible:ring-focus-ring " +
  "disabled:opacity-40";

interface FieldStyle {
  /** Sits on a raised surface (sidebar footer, panel forms). */
  raised?: boolean;
  /** Tighter padding for inline chrome (pane headers). */
  compact?: boolean;
  text?: FieldText;
}

function fieldClass(
  { raised, compact, text = "xs" }: FieldStyle,
  className?: string,
) {
  return cn(
    base,
    raised ? "bg-fg/5" : "bg-surface/60",
    compact ? PAD.compact : PAD.normal,
    TEXT[text],
    className,
  );
}

export interface InputProps
  extends InputHTMLAttributes<HTMLInputElement>,
    FieldStyle {}

export function Input({
  className,
  raised,
  compact,
  text,
  ...props
}: InputProps) {
  return (
    <input
      className={fieldClass({ raised, compact, text }, className)}
      {...props}
    />
  );
}

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement>,
    FieldStyle {}

export function Textarea({
  className,
  raised,
  compact,
  text,
  ...props
}: TextareaProps) {
  return (
    <textarea
      className={fieldClass(
        { raised, compact, text },
        cn("resize-none", className),
      )}
      {...props}
    />
  );
}

export interface SelectProps
  extends SelectHTMLAttributes<HTMLSelectElement>,
    FieldStyle {}

export function Select({
  className,
  raised,
  compact,
  text,
  ...props
}: SelectProps) {
  return (
    <select
      className={fieldClass({ raised, compact, text }, className)}
      {...props}
    />
  );
}
