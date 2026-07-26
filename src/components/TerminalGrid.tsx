import { useAppStore } from "../stores/appStore";
import { TerminalPane } from "./TerminalPane";

export function TerminalGrid() {
  const workspaces = useAppStore((s) => s.workspaces);
  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const selectedWorkspaceId = useAppStore((s) => s.selectedWorkspaceId);
  const selectWorkspace = useAppStore((s) => s.selectWorkspace);
  const gridCols = useAppStore((s) => s.gridCols);

  const panes = workspaces.filter(
    (w) => w.projectId === activeProjectId && !w.archived,
  );

  if (!activeProjectId) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-1.5">
        <p className="text-sm font-medium text-fg-secondary">No project open</p>
        <p className="text-xs text-faint">Open a git repository to begin.</p>
      </div>
    );
  }

  if (panes.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-1.5">
        <p className="text-sm font-medium text-fg-secondary">
          No workspaces yet
        </p>
        <p className="max-w-xs text-center text-xs leading-relaxed text-faint">
          Create one from the sidebar — each gets its own git worktree and
          branch.
        </p>
      </div>
    );
  }

  return (
    <div
      className="grid min-h-0 flex-1 gap-2.5 p-2.5"
      style={{
        gridTemplateColumns: `repeat(${Math.min(gridCols, panes.length)}, minmax(0, 1fr))`,
        gridAutoRows: "minmax(0, 1fr)",
      }}
    >
      {panes.map((w) => (
        <TerminalPane
          key={w.id}
          workspace={w}
          active={selectedWorkspaceId === w.id}
          onFocus={() => selectWorkspace(w.id)}
        />
      ))}
    </div>
  );
}
