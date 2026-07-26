import { useEffect } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useAppStore } from "../stores/appStore";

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

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-zinc-800 bg-zinc-900/80">
      <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-3">
        <div>
          <div className="text-sm font-semibold tracking-wide text-zinc-100">
            Alur
          </div>
          <div className="text-[11px] text-zinc-500">multi-agent shell</div>
        </div>
        <button
          onClick={() => void handleOpen()}
          className="rounded-md bg-sky-600 px-2 py-1 text-xs font-medium text-white hover:bg-sky-500"
        >
          Open
        </button>
      </div>

      <div className="border-b border-zinc-800 px-3 py-2">
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          Project
        </div>
        {projects.length === 0 ? (
          <p className="text-xs text-zinc-500">Open a git repo to start.</p>
        ) : (
          <select
            className="w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs"
            value={activeProjectId ?? ""}
            onChange={(e) => void selectProject(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        {activeProject && (
          <p className="mt-1 truncate text-[10px] text-zinc-600" title={activeProject.repoPath}>
            {activeProject.repoPath}
          </p>
        )}
      </div>

      <div className="border-b border-zinc-800 px-3 py-2">
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          Agents
        </div>
        <div className="space-y-1">
          {agents.map((a) => (
            <div
              key={a.agentType}
              className="flex items-center justify-between text-xs"
            >
              <span className="capitalize text-zinc-300">{a.agentType}</span>
              <span
                className={
                  a.available ? "text-emerald-400" : "text-zinc-600"
                }
              >
                {a.available ? "ready" : "missing"}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="border-b border-zinc-800 px-3 py-2">
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          MCP
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-zinc-300">alur server</span>
          <span
            className={
              mcpStatus?.ready ? "text-emerald-400" : "text-amber-400"
            }
            title={mcpStatus?.message ?? mcpStatus?.entry ?? ""}
          >
            {mcpStatus?.ready ? "ready" : "build needed"}
          </span>
        </div>
        {selectedWorkspaceId && (
          <button
            className="mt-1 w-full rounded bg-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-700"
            onClick={() => void registerWorkspaceMcp(selectedWorkspaceId)}
          >
            Re-register MCP for workspace
          </button>
        )}
      </div>

      <div className="flex items-center gap-1 border-b border-zinc-800 px-3 py-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          Grid
        </span>
        {([1, 2, 3] as const).map((n) => (
          <button
            key={n}
            onClick={() => setGridCols(n)}
            className={`ml-auto rounded px-2 py-0.5 text-xs first:ml-2 ${
              gridCols === n
                ? "bg-zinc-100 text-zinc-900"
                : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
            }`}
          >
            {n}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        <div className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          Workspaces
        </div>
        {projectWorkspaces.length === 0 ? (
          <p className="px-1 text-xs text-zinc-600">No workspaces yet.</p>
        ) : (
          <ul className="space-y-1">
            {projectWorkspaces.map((w) => (
              <li key={w.id}>
                <button
                  onClick={() => selectWorkspace(w.id)}
                  className={`group flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-xs ${
                    selectedWorkspaceId === w.id
                      ? "bg-zinc-800 text-zinc-100"
                      : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200"
                  }`}
                >
                  <span
                    className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                      w.status === "running"
                        ? "bg-emerald-400"
                        : w.status === "error"
                          ? "bg-red-400"
                          : "bg-zinc-600"
                    }`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{w.name}</span>
                    <span className="block truncate text-[10px] text-zinc-600">
                      {w.branch} · {w.agentType} · {w.role ?? "builder"}
                    </span>
                  </span>
                  <span className="hidden gap-1 group-hover:flex">
                    <span
                      role="button"
                      className="text-zinc-500 hover:text-amber-400"
                      onClick={(e) => {
                        e.stopPropagation();
                        void archiveWorkspace(w.id);
                      }}
                      title="Archive"
                    >
                      ⌄
                    </span>
                    <span
                      role="button"
                      className="text-zinc-500 hover:text-red-400"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Delete workspace "${w.name}"?`)) {
                          void deleteWorkspace(w.id);
                        }
                      }}
                      title="Delete"
                    >
                      ×
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-zinc-800 p-2 space-y-1">
        {selectedWorkspaceId && (
          <select
            className="w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px]"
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
          >
            <option value="builder">Role: builder</option>
            <option value="reviewer">Role: reviewer</option>
            <option value="scout">Role: scout</option>
            <option value="coordinator">Role: coordinator</option>
          </select>
        )}
        <form
          className="flex gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            void createWorkspace();
          }}
        >
          <input
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            disabled={!activeProjectId || loading}
            placeholder="New workspace"
            className="min-w-0 flex-1 rounded border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs outline-none focus:border-sky-600"
          />
          <select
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
            className="rounded border border-zinc-700 bg-zinc-950 px-1 text-[10px]"
            title="Role"
          >
            <option value="builder">B</option>
            <option value="reviewer">R</option>
            <option value="scout">S</option>
            <option value="coordinator">C</option>
          </select>
          <button
            type="submit"
            disabled={!activeProjectId || !createName.trim() || loading}
            className="rounded bg-zinc-100 px-2 py-1.5 text-xs font-medium text-zinc-900 disabled:opacity-40"
          >
            +
          </button>
        </form>
      </div>
    </aside>
  );
}
