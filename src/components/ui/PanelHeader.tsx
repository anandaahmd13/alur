import type { ReactNode } from "react";

interface Props {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}

/** Shared header for the right-hand panels (Diff / Tasks / Knowledge / Mailbox). */
export function PanelHeader({ title, subtitle, children }: Props) {
  return (
    <div className="flex items-center gap-2 border-b border-border-subtle bg-surface-raised/70 px-4 py-3.5 backdrop-blur-xl">
      <div className="min-w-0 flex-1">
        <div className="text-base font-semibold tracking-tight text-fg">
          {title}
        </div>
        {subtitle && (
          <div className="truncate text-micro text-muted">{subtitle}</div>
        )}
      </div>
      {children}
    </div>
  );
}
