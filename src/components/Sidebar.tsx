import { useEffect, type ReactNode } from "react";
import { ask, open } from "@tauri-apps/plugin-dialog";
import { Button, Input, Select, StatusDot } from "./ui";
import { cn } from "../lib/cn";
import { useAppStore } from "../stores/appStore";

function Section({
  label,
  children,
  className,
}: {
  label?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("border-b border-border-subtle px-4 py-3.5", className)}>
      {label && (
        <div className="mb-2 text-micro font-semibold uppercase tracking-[0.09em] text-muted">
          {label}
        </div>
      )}
      {children}
    </div>
  );
}

function Pill({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        "rounded-full px-1.5 py-px text-micro font-medium",
        ok
          ? "bg-status-running/10 text-status-running"
          : "bg-surface-overlay text-muted",
      )}
    >
      {children}
    </span>
  );
}

export function Sidebar() {
  const projects = useAppStore((s) => s.projects);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const selectedWorkspaceId = useAppStore((s) => s.selectedWorkspaceId);
  const createName = useAppStore((s) => s.createName);
  const loading = useAppStore((s) => s.loading);
  const openProjectPath = useAppStore((s) => s.openProjectPath);
  const selectProject = useAppStore((s) => s.selectProject);
  const selectWorkspace = useAppStore((s) => s.selectWorkspace);
  const createWorkspace = useAppStore((s) => s.createWorkspace);
  const archiveWorkspace = useAppStore((s) => s.archiveWorkspace);
  const deleteWorkspace = useAppStore((s) => s.deleteWorkspace);
  const setCreateName = useAppStore((s) => s.setCreateName);
  const createRole = useAppStore((s) => s.createRole);
  const setCreateRole = useAppStore((s) => s.setCreateRole);
  const setGridCols = useAppStore((s) => s.setGridCols);
  const gridCols = useAppStore((s) => s.gridCols);
  const agents = useAppStore((s) => s.agents);
  const mcpStatus = useAppStore((s) => s.mcpStatus);
  const loadMcpStatus = useAppStore((s) => s.loadMcpStatus);
  const registerWorkspaceMcp = useAppStore((s) => s.registerWorkspaceMcp);
  const setRole = useAppStore((s) => s.setRole);

  useEffect(() => {
    void loadMcpStatus();
  }, [loadMcpStatus]);

  const projectWorkspaces = workspaces.filter(
    (w) => w.projectId === activeProjectId && !w.archived,
  );
  const activeProject = projects.find((p) => p.id === activeProjectId);

  const handleOpen = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "Open git repository",
    });
    if (typeof selected === "string") {
      await openProjectPath(selected);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    const confirmed = await ask(
      `Delete workspace "${name}"? This removes the git worktree and force-deletes its branch.`,
      {
        title: "Delete workspace",
        kind: "warning",
        okLabel: "Delete",
        cancelLabel: "Cancel",
      },
    );
    if (confirmed) {
      await deleteWorkspace(id);
    }
  };

  return (
    <aside className="flex w-72 shrink-0 flex-col border-r border-border-subtle bg-surface-raised/70 backdrop-blur-xl">
      <div className="flex items-center justify-between border-b border-border-subtle px-4 py-4">
        <div className="flex items-center gap-2">
          <span
            className="h-5 w-1 rounded-full bg-accent"
            aria-hidden="true"
          />
          <div>
            <div className="text-sm font-semibold tracking-tight text-fg">
              Alur
            </div>
            <div className="text-micro tracking-wide text-muted">
              multi-agent shell
            </div>
          </div>
        </div>
        <Button variant="primary" size="sm" onClick={() => void handleOpen()}>
          Open
        </Button>
      </div>

      <Section label="Project">
        {projects.length === 0 ? (
          <p className="text-xs text-muted">Open a git repo to start.</p>
        ) : (
          <Select
            raised
            className="w-full"
            value={activeProjectId ?? ""}
            onChange={(e) => void selectProject(e.target.value)}
            aria-label="Active project"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        )}
        {activeProject && (
          <p
            className="mt-1.5 truncate font-mono text-micro text-faint"
            title={activeProject.repoPath}
          >
            {activeProject.repoPath}
          </p>
        )}
      </Section>

      <Section label="Agents">
        <div className="space-y-1.5">
          {agents.map((a) => (
            <div
              key={a.agentType}
              className="flex items-center justify-between text-xs"
            >
              <span className="capitalize text-fg-secondary">
                {a.agentType}
              </span>
              <Pill ok={a.available}>{a.available ? "ready" : "missing"}</Pill>
            </div>
          ))}
        </div>
      </Section>

      <Section label="MCP">
        <div className="flex items-center justify-between text-xs">
          <span className="text-fg-secondary">alur server</span>
          <span
            className={cn(
              "rounded-full px-1.5 py-px text-micro font-medium",
              mcpStatus?.ready
                ? "bg-status-running/10 text-status-running"
                : "bg-status-exited/10 text-status-exited",
            )}
            title={mcpStatus?.message ?? mcpStatus?.entry ?? ""}
          >
            {mcpStatus?.ready ? "ready" : "build needed"}
          </span>
        </div>
        {selectedWorkspaceId && (
          <Button
            size="sm"
            text="caption"
            data-no-press
            className="mt-2 w-full"
            onClick={() => void registerWorkspaceMcp(selectedWorkspaceId)}
          >
            Re-register MCP for workspace
          </Button>
        )}
      </Section>

      <Section className="flex items-center justify-between">
        <span className="text-micro font-semibold uppercase tracking-[0.09em] text-muted">
          Grid
        </span>
        <div
          className="flex items-center gap-0.5 rounded-md bg-surface p-0.5 ring-1 ring-inset ring-border-subtle"
          role="group"
          aria-label="Terminal grid columns"
        >
          {([1, 2, 3] as const).map((n) => (
            <Button
              key={n}
              size="xs"
              text="xs"
              variant={gridCols === n ? "toggleOn" : "toggle"}
              className="w-6"
              aria-pressed={gridCols === n}
              aria-label={`${n} column${n > 1 ? "s" : ""}`}
              onClick={() => setGridCols(n)}
            >
              {n}
            </Button>
          ))}
        </div>
      </Section>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2.5">
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-micro font-semibold uppercase tracking-[0.09em] text-muted">
            Workspaces
          </span>
          {projectWorkspaces.length > 0 && (
            <span className="text-micro tabular-nums text-faint">
              {projectWorkspaces.length}
            </span>
          )}
        </div>
        {projectWorkspaces.length === 0 ? (
          <p className="px-1 text-xs leading-relaxed text-faint">
            No workspaces yet.
          </p>
        ) : (
          <ul className="space-y-0.5">
            {projectWorkspaces.map((w) => {
              const selected = selectedWorkspaceId === w.id;
              return (
                <li key={w.id}>
                  <div
                    className={cn(
                      "group relative flex w-full items-start gap-1 rounded-md text-xs",
                      selected
                        ? "bg-surface-overlay text-fg"
                        : "text-fg-secondary hover:bg-surface-overlay/60 hover:text-fg",
                    )}
                  >
                    {selected && (
                      <span
                        className="absolute bottom-1.5 left-0 top-1.5 w-0.5 rounded-full bg-accent-hover"
                        aria-hidden="true"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => selectWorkspace(w.id)}
                      data-no-press
                      className="flex min-w-0 flex-1 items-start gap-2.5 rounded-lg px-2.5 py-2.5 text-left outline-none focus-visible:ring-1 focus-visible:ring-focus-ring"
                      aria-current={selected ? "true" : undefined}
                    >
                      <StatusDot status={w.status} className="mt-1" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {w.name}
                        </span>
                        <span className="mt-0.5 block truncate text-micro text-muted">
                          {w.agentType} · {w.role ?? "builder"}
                        </span>
                      </span>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5 pr-1 pt-1.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
                      <Button
                        variant="ghost"
                        size="xs"
                        className="px-1 hover:text-status-exited"
                        aria-label={`Archive ${w.name}`}
                        title="Archive"
                        onClick={() => void archiveWorkspace(w.id)}
                      >
                        ⌄
                      </Button>
                      <Button
                        variant="danger"
                        size="xs"
                        className="px-1"
                        aria-label={`Delete ${w.name}`}
                        title="Delete"
                        onClick={() => void handleDelete(w.id, w.name)}
                      >
                        ×
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="space-y-1.5 border-t border-border-subtle p-2.5">
        {selectedWorkspaceId && (
          <Select
            raised
            text="caption"
            className="w-full"
            value={
              projectWorkspaces.find((w) => w.id === selectedWorkspaceId)
                ?.role ?? "builder"
            }
            onChange={(e) =>
              void setRole(
                selectedWorkspaceId,
                e.target.value as
                  | "builder"
                  | "reviewer"
                  | "scout"
                  | "coordinator",
              )
            }
            aria-label="Workspace role"
          >
            <option value="builder">Role: builder</option>
            <option value="reviewer">Role: reviewer</option>
            <option value="scout">Role: scout</option>
            <option value="coordinator">Role: coordinator</option>
          </Select>
        )}
        <form
          className="flex gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            void createWorkspace();
          }}
        >
          <Input
            raised
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            disabled={!activeProjectId || loading}
            placeholder="New workspace"
            className="min-w-0 flex-1"
            aria-label="New workspace name"
          />
          <Select
            raised
            text="micro"
            value={createRole}
            onChange={(e) =>
              setCreateRole(
                e.target.value as
                  | "builder"
                  | "reviewer"
                  | "scout"
                  | "coordinator",
              )
            }
            className="px-1"
            title="Role"
            aria-label="New workspace role"
          >
            <option value="builder">B</option>
            <option value="reviewer">R</option>
            <option value="scout">S</option>
            <option value="coordinator">C</option>
          </Select>
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={!activeProjectId || !createName.trim() || loading}
            aria-label="Create workspace"
          >
            +
          </Button>
        </form>
      </div>
    </aside>
  );
}
