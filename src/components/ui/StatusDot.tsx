import { cn } from "../../lib/cn";
import type { WorkspaceStatus } from "../../lib/types";

const STATUS_BG: Record<WorkspaceStatus, string> = {
  running: "bg-status-running",
  error: "bg-status-error",
  exited: "bg-status-exited",
  idle: "bg-status-idle",
};

const STATUS_LABEL: Record<WorkspaceStatus, string> = {
  running: "running",
  error: "error",
  exited: "exited",
  idle: "idle",
};

interface Props {
  status: WorkspaceStatus;
  size?: "sm" | "md";
  /** Alignment is the caller's business — this only draws the dot. */
  className?: string;
  title?: string;
}

export function StatusDot({ status, size = "sm", className, title }: Props) {
  const label = title ?? STATUS_LABEL[status];
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "shrink-0 rounded-full",
        size === "sm" ? "h-1.5 w-1.5" : "h-2 w-2",
        STATUS_BG[status],
        className,
      )}
    />
  );
}

export function statusLabel(status: WorkspaceStatus): string {
  return STATUS_LABEL[status];
}
